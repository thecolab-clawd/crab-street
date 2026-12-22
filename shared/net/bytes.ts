// Growable binary writer and bounds-checked reader. The reader throws RangeError on anything short; callers treat that as a bad frame.
export class Writer {
  private b = new Uint8Array(2048); private d = new DataView(this.b.buffer); n = 0;
  private room(k: number) {
    if (this.n + k <= this.b.length) return;
    const b = new Uint8Array(Math.max(this.b.length * 2, this.n + k)); b.set(this.b); this.b = b; this.d = new DataView(b.buffer);
  }
  reset() { this.n = 0; return this; }
  u8(v: number) { this.room(1); this.b[this.n++] = v; }
  i8(v: number) { this.u8(v & 255); }
  u16(v: number) { this.room(2); this.d.setUint16(this.n, v, true); this.n += 2; }
  i16(v: number) { this.u16(Math.max(-32768, Math.min(32767, Math.round(v))) & 65535); }
  u32(v: number) { this.room(4); this.d.setUint32(this.n, v >>> 0, true); this.n += 4; }
  f32(v: number) { this.room(4); this.d.setFloat32(this.n, v, true); this.n += 4; }
  f64(v: number) { this.room(8); this.d.setFloat64(this.n, v, true); this.n += 8; }
  /** Unsigned varint, safe to 2^53 (so no 32-bit operators). */
  vu(v: number) { while (v > 127) { this.u8((v % 128) | 128); v = Math.floor(v / 128); } this.u8(v); }
  /** Integers cost 1-8 bytes; anything else falls back to float32. A field that stops being an integer later still survives the wire. */
  num(v: number) {
    if (Number.isInteger(v) && Math.abs(v) < 2 ** 50) this.vu(v >= 0 ? v * 4 : -v * 4 + 2);
    else { this.u8(1); this.f32(v); }
  }
  bytes(a: Uint8Array) { this.room(a.length); this.b.set(a, this.n); this.n += a.length; }
  /** A copy, safe to queue on a socket. */
  done(): Uint8Array { return this.b.slice(0, this.n); }
}
export class Reader {
  private d: DataView; n = 0;
  constructor(private b: Uint8Array) { this.d = new DataView(b.buffer, b.byteOffset, b.byteLength); }
  get left() { return this.b.length - this.n; }
  u8() { if (this.n >= this.b.length) throw new RangeError('short frame'); return this.b[this.n++]; }
  i8() { return (this.u8() << 24) >> 24; }
  u16() { const v = this.d.getUint16(this.n, true); this.n += 2; return v; }
  i16() { const v = this.d.getInt16(this.n, true); this.n += 2; return v; }
  u32() { const v = this.d.getUint32(this.n, true); this.n += 4; return v; }
  f32() { const v = this.d.getFloat32(this.n, true); this.n += 4; return v; }
  f64() { const v = this.d.getFloat64(this.n, true); this.n += 8; return v; }
  vu() { let v = 0, m = 1; for (let i = 0; i < 8; i++) { const c = this.u8(); v += (c & 127) * m; if (c < 128) return v; m *= 128; } throw new RangeError('long varint'); }
  num() { const v = this.vu(); if (v === 1) return this.f32(); return v % 4 === 2 ? -Math.floor(v / 4) : v / 4; }
}
