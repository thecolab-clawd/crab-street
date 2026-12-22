// My own camera and microphone. Nothing is opened except by turnOn(), and turnOff() stops the track, which is what puts the camera light out.
export type Kind = 'cam' | 'mic';
export type MediaError = 'insecure' | 'unsupported' | 'denied' | 'missing' | 'busy' | 'unplugged' | 'failed';

const WANT: Record<Kind, MediaStreamConstraints> = {
  cam: { video: { width: { ideal: 240 }, height: { ideal: 180 }, frameRate: { ideal: 15, max: 30 }, facingMode: 'user' } },
  mic: { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: { ideal: 1 } } },
};
export const mediaProblem = (): MediaError | null => (!globalThis.isSecureContext ? 'insecure' : !navigator.mediaDevices?.getUserMedia ? 'unsupported' : null);
function why(e: unknown): MediaError {
  switch ((e as Error)?.name) {
    case 'NotAllowedError': case 'SecurityError': return 'denied';
    case 'NotFoundError': case 'OverconstrainedError': return 'missing';
    case 'NotReadableError': case 'AbortError': return 'busy';
  }
  return 'failed';
}

export class Media {
  readonly track: Record<Kind, MediaStreamTrack | null> = { cam: null, mic: null };
  readonly busy: Record<Kind, boolean> = { cam: false, mic: false };
  private turn: Record<Kind, number> = { cam: 0, mic: 0 };
  private meter: { ctx: AudioContext; node: AnalyserNode; buf: Float32Array<ArrayBuffer> } | null = null;
  /** `lost` fires when a device goes away by itself. */
  constructor(private changed: () => void, private lost: (k: Kind) => void) {}

  /** Resolves with what went wrong, or null: on, or switched off again while the browser was still asking. */
  async turnOn(k: Kind): Promise<MediaError | null> {
    if (this.track[k] || this.busy[k]) return null; const no = mediaProblem(); if (no) return no;
    const mine = ++this.turn[k]; this.busy[k] = true; this.changed();
    try {
      let s: MediaStream;
      try { s = await navigator.mediaDevices.getUserMedia(WANT[k]); }
      catch (e) { if ((e as Error)?.name !== 'OverconstrainedError' || mine !== this.turn[k]) throw e; s = await navigator.mediaDevices.getUserMedia(k === 'cam' ? { video: true } : { audio: true }); }
      const t = s.getTracks()[0]; if (mine !== this.turn[k] || !t) { s.getTracks().forEach(x => x.stop()); return null; } // the answer came after "off"
      this.track[k] = t; t.contentHint = k === 'cam' ? 'motion' : 'speech'; t.onended = () => { if (this.track[k] === t) { this.turnOff(k); this.lost(k); } };
      if (k === 'mic') this.listen(s); return null;
    } catch (e) { return mine === this.turn[k] ? why(e) : null; }
    finally { if (mine === this.turn[k]) this.busy[k] = false; this.changed(); }
  }
  turnOff(k: Kind) {
    this.turn[k]++; this.busy[k] = false; const t = this.track[k]; this.track[k] = null;
    if (t) { t.onended = null; t.stop(); } if (k === 'mic') this.deaf(); if (t) this.changed();
  }
  /** My voice, 0..1, for the speaking ring. */
  level(): number {
    const m = this.meter; if (!m) return 0; m.node.getFloatTimeDomainData(m.buf); let s = 0; for (const v of m.buf) s += v * v; return Math.sqrt(s / m.buf.length);
  }
  // The meter is only decoration, so failing to make one is not an error. It is not connected to the speakers.
  private listen(s: MediaStream) { try { const ctx = new AudioContext(), node = ctx.createAnalyser(); node.fftSize = 512; ctx.createMediaStreamSource(s).connect(node); void ctx.resume().catch(() => {}); this.meter = { ctx, node, buf: new Float32Array(512) }; } catch { this.meter = null; } }
  private deaf() { const m = this.meter; this.meter = null; if (m) void m.ctx.close().catch(() => {}); }
}
