// The save file with several tabs open: nobody's progress is written over by a page that merely closes.
import test from 'node:test'; import assert from 'node:assert/strict';
const disk = new Map<string, string>(), g = globalThis as any; let writes = 0;
/** Each tab hears its own window, and storage events go to all the others, as in a browser. */
const tabs: Record<string, ((e: any) => void)[]>[] = []; let current = 0, deliver = true;
g.addEventListener = (n: string, f: any) => { (tabs[current][n] ??= []).push(f); };
g.localStorage = { getItem: (k: string) => disk.get(k) ?? null, setItem(k: string, v: string) { writes++; disk.set(k, v); if (deliver) tabs.forEach((t, i) => { if (i !== current) t.storage?.forEach(f => f({ key: k, newValue: v })); }); } };
tabs.push({}); const { Profile, parseSave } = await import('../client/profile.ts');
const open = () => { current = tabs.length; tabs.push({}); const p = new Profile(), at = current; return { p, as(f: () => void) { current = at; f(); }, close() { current = at; tabs[at].pagehide.forEach(f => f({})); tabs[at] = {}; } }; };
const saved = () => parseSave(JSON.parse(disk.get('crabstreet.save')!)), start = () => { disk.clear(); tabs.length = 0; deliver = true; const t = open(); t.as(() => { t.p.earn(50); t.p.flush(); }); t.close(); };

test('closing a tab that changed nothing writes nothing', () => {
  for (const heard of [true, false]) { start(); deliver = heard; const a = open(), b = open(); b.as(() => { b.p.earn(500); b.p.data.tour.push('krd1'); b.p.flush(); }); const n = writes; a.close(); assert.equal(writes, n); assert.equal(saved().cred, 700); assert.deepEqual(saved().tour, ['krd1']); }
});
test('two tabs that both earned keep both', () => {
  for (const heard of [true, false]) {
    start(); deliver = heard; const a = open(), b = open(); a.as(() => { a.p.earn(10); a.p.grant('ball', 'neon'); a.p.data.totals.played++; a.p.settings.music = .1; a.p.settings.mutedTracks.push('krd'); a.p.see('matches'); }); b.as(() => { b.p.earn(500); b.p.grant('hat', 'beanie'); b.p.data.totals.played += 2; b.p.settings.sfx = .2; b.p.see('matches'); b.p.data.quick.court = 'mill'; b.p.flush(); }); a.close();
    const s = saved(); assert.equal(s.cred, 710); assert.deepEqual([...s.owned].sort(), ['ball:neon', 'hat:beanie']); assert.equal(s.totals.played, 3); assert.deepEqual([s.settings.music, s.settings.sfx, s.settings.mutedTracks, s.quick.court, s.seen.matches], [.1, .2, ['krd'], 'mill', 2]);
  }
});
test('an open tab follows the other one, in place', () => {
  start(); const a = open(), b = open(), set = a.p.settings; let told = 0; a.p.onSync(() => { told++; }); b.as(() => { b.p.earn(5); b.p.settings.master = .3; b.p.flush(); }); assert.equal(a.p.data.cred, 205); assert.equal(a.p.settings, set, 'screens hold on to this object'); assert.equal(set.master, .3); assert.equal(told, 1);
  const n = writes; a.as(() => a.p.flush()); assert.equal(writes, n, 'hearing about it is not a change'); a.as(() => { a.p.reset(); a.p.flush(); }); assert.equal(saved().cred, 150, 'a reset is not merged away'); assert.equal(b.p.data.cred, 150);
});
test('spending the same Cred twice cannot go below nothing, and a full disk is survived', () => {
  start(); deliver = false; const a = open(), b = open(); for (const t of [a, b]) t.as(() => { t.p.data.cred -= 150; t.p.flush(); }); assert.equal(saved().cred, 0); const was = g.localStorage.setItem; g.localStorage.setItem = () => { throw new Error('full'); }; a.as(() => { a.p.earn(9); a.p.flush(); }); g.localStorage.setItem = was; a.close(); assert.equal(saved().cred, 9, 'tried again later');
});
