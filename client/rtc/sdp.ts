// Cuts an offer or answer down to what facecam uses: opus, VP8 and its retransmissions. A browser's full list is 5 to 8 KB, which is more than the
// game socket accepts in one frame. Offering less is always legal; the other side can only answer with what it was offered.
const KEEP = /^(?:opus\/48000|VP8\/90000)/i;
export function slimSdp(sdp: string): string {
  const parts = sdp.split(/\r?\n(?=m=)/), head = parts.shift() ?? '';
  const out = parts.map(p => {
    const lines = p.split(/\r?\n/).filter(Boolean), keep = new Set<string>(), pt = (l: string) => /^a=(?:rtpmap|fmtp|rtcp-fb):(\d+)/.exec(l)?.[1];
    for (const l of lines) { const m = /^a=rtpmap:(\d+) (.+)$/.exec(l); if (m && KEEP.test(m[2])) keep.add(m[1]); }
    for (const l of lines) { const m = /^a=fmtp:(\d+) apt=(\d+)/.exec(l); if (m && keep.has(m[2])) keep.add(m[1]); }
    if (!keep.size) return lines.join('\r\n'); // nothing we know: leave it alone and let the browsers sort it out
    return lines.filter(l => { const n = pt(l); return n === undefined ? !l.startsWith('a=candidate') && l !== 'a=end-of-candidates' : keep.has(n); }).map((l, i) => {
      if (i === 0) { const f = l.split(' '); return [...f.slice(0, 3), ...f.slice(3).filter(x => keep.has(x))].join(' '); }
      return /^a=fmtp:\d+ .*useinbandfec=1/.test(l) && !l.includes('usedtx') ? l + ';usedtx=1' : l; // silence costs next to nothing
    }).join('\r\n');
  });
  return [head.replace(/\r?\n/g, '\r\n'), ...out].join('\r\n').replace(/(?:\r\n)*$/, '\r\n');
}
