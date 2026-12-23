// Characters, the creator and the locker.
import type { Screen } from '../shell.ts';
import type { Appearance, CosmeticItem, CosmeticSlot } from '../../../shared/types.ts';
import { CRAB, SCRIB, rng, torn } from '../art.ts';
import { big, button, fig, foc, g, h, html, option, scrawl, sheet, slider, statBars, tape } from '../kit.ts';
import { tabs } from '../shell.ts';
import { head, purse, sameActive, type Ctx } from '../ctx.ts';
import { fighterOf, rosterFighter } from '../match.ts';
import { profile, unowned, type Active, type SavedLook } from '../../profile.ts';
import { ROSTER } from '../../../shared/content/roster.ts';
import { BODIES, CLOTH_COLORS, COSMETICS, EYE_COLORS, HAIR_COLORS, HEAD_SHAPES, PATTERNS, SKIN_TONES, cosmetic, cosmeticsFor, defaultLook, randomLook } from '../../../shared/content/cosmetics.ts';
import { SUPERS } from '../../../shared/content/powerups.ts';
import { makeName } from '../content/names.ts';
import { crewById } from '../content/teams.ts';
import { head3d, POSTER, shot3d, type Crop } from '../heads.ts';

const RARE = ['Common', 'Uncommon', 'Rare', 'Ridiculous'];
/** Everybody turns out in the player's crew colours; the shirt off their own back only shows where there is no crew. */
const crewKit = () => crewById(profile.data.quick.home).kit;
const initial = (n: string) => n.split(' ').map(w => w[0]).slice(0, 2).join('');

export function people(c: Ctx, onPick?: (a: Active) => void): Screen {
  const list: Active[] = [...ROSTER.map(r => ({ kind: 'roster' as const, id: r.id })), ...([0, 1, 2] as const).map(slot => ({ kind: 'custom' as const, slot }))]; let at = Math.max(0, list.findIndex(a => sameActive(a, profile.data.active))), sure = false;
  const key = (i: number) => 'p' + i, tint = (i: number) => ['#15a89f', '#ff7a4a', '#e8b93c', '#d9cbb0'][(i * 3 + (i / 3 | 0)) % 4];
  const choose = () => {
    const a = list[at]; if (a.kind === 'custom' && !profile.data.looks[a.slot]) return c.go.creator(a.slot);
    if (a.kind === 'roster' && !profile.owns('char', a.id)) { const r = ROSTER.find(x => x.id === a.id)!; if (profile.data.cred < r.price) { c.shell.sfx('error'); return c.shell.toast(`${r.price - profile.data.cred} more Cred. Go and play.`); } if (!sure) { sure = true; return c.shell.refresh(); } profile.buy('char', a.id); c.shell.sfx('coin'); sure = false; c.app.previewCelebration('who', r.celebration); }
    if (onPick) return onPick(a); profile.data.active = a; profile.save(); c.shell.refresh();
  };
  return {
    id: 'people', wall: 'paper', focus0: key(at), seed: 81, enter() { c.shell.focusKey = key(at); },
    prompts() { const a = list[at], own = a.kind === 'custom' || profile.owns('char', a.id), full = a.kind === 'custom' && !!profile.data.looks[a.slot]; return [['ok', a.kind === 'custom' && !full ? 'Create' : !own ? (sure ? 'Yes, sign them' : 'Sign') : 'Pick'], ['alt', 'Celebrate', () => c.app.previewCelebration('who', fighterOf(a).celebration)], ...(full ? [['alt2', 'Edit', () => c.go.creator(a.slot)] as any] : []), ['back', 'Back', () => c.shell.goBack()]]; },
    onMenu(e) { const a = list[at]; if (e.k === 'alt' && !e.repeat) { c.app.previewCelebration('who', fighterOf(a).celebration); return true; } if (e.k === 'alt2' && a.kind === 'custom' && profile.data.looks[a.slot]) { c.go.creator(a.slot); return true; } return false; },
    back: () => { const k = crewKit(); return h('div.pb', null, h('div.pcol', { style: `background-color:${k.secondary === '#1d1f24' ? 'var(--cool)' : k.secondary};clip-path:${torn(77, 'lr', 1.2)}` }, h('div.sun', { style: '--c:var(--fib)' }), h('div.dots', { style: 'inset:auto 0 0 0;height:45%' }))); },
    view() {
      const a = list[at], empty = a.kind === 'custom' && !profile.data.looks[a.slot], f = empty ? null : fighterOf(a), r = a.kind === 'roster' ? ROSTER.find(x => x.id === a.id)! : null, own = !r || profile.owns('char', r.id);
      return h('div.people', null, head('Characters', '', purse()),
        h('div.pgrid', { 'data-scroll': 'pg' }, list.map((x, i) => { const pf = x.kind === 'roster' ? ROSTER.find(q => q.id === x.id)! : null, l = x.kind === 'custom' ? profile.data.looks[x.slot] : null, o = !pf || profile.owns('char', pf.id), look = pf?.look ?? l?.look;
          return foc(h('div.pt' + (o ? '' : '.lock') + (sameActive(x, profile.data.active) ? '.me' : ''), { style: look ? `--a:${tint(i)};--b:var(--ink)` : '--a:#cfc4ad;--b:var(--ink)' }, look ? head3d(look, crewKit(), !o) : h('i.plus', null, '+'), h('b', null, pf ? pf.nick : l ? l.name : 'New'), h('span', null, pf ? (o ? '' : String(pf.price)) : l ? 'Yours' : 'Make one')), { k: key(i), ok: () => { if (at !== i) { at = i; sure = false; c.shell.refresh(key(i)); } else choose(); }, onfocus: () => { if (at !== i) { at = i; sure = false; c.shell.refresh(key(i)); } } }); })),
        f ? fig({ key: 'who', look: f.look, kit: crewKit(), pose: 'menu', yaw: -.15, dim: !own }, '', 'position:absolute;left:47rem;bottom:5rem;width:34rem;height:53rem') : h('div.blank', { html: CRAB() }),
        sheet('pinfo.s-white', 'tbl', null, f ? [big(f.name.split(' ')[0]), h('div.pn', null, h('b', null, f.name), r ? scrawl(r.nick) : null), h('p', null, r ? `${r.bio} ${r.from}.` : 'Made by you. Whose fault that is, is clear.'), statBars(f.stats as any), h('p.sm', null, h('b', null, 'Full Send: '), SUPERS.find(s => s.id === f.superId)?.name ?? ''), own ? null : h('div.price.sten', null, sure ? `Spend ${r!.price}? Press again` : `${r!.price} Cred`)] : [big('Empty'), h('p', null, 'A blank body. Give it a haircut it will regret.')]));
    },
  };
}

type Field = { key: keyof Appearance; name: string; slot?: CosmeticSlot; colors?: [keyof Appearance, string, string[]][]; };
const GROUPS: { id: string; name: string; f: Field[] }[] = [
  { id: 'body', name: 'Body', f: [{ key: 'body', name: 'Build' }, { key: 'height', name: 'Height' }, { key: 'head', name: 'Head', colors: [['skin', 'Skin', SKIN_TONES]] }, { key: 'number', name: 'Number' }] },
  { id: 'face', name: 'Face', f: [{ key: 'eyes', name: 'Eyes', slot: 'eyes', colors: [['eyeColor', 'Eye colour', EYE_COLORS]] }, { key: 'brows', name: 'Brows', slot: 'brows' }, { key: 'nose', name: 'Nose', slot: 'nose' }, { key: 'mouth', name: 'Mouth', slot: 'mouth' }, { key: 'beard', name: 'Beard', slot: 'beard' }] },
  { id: 'hair', name: 'Hair', f: [{ key: 'hair', name: 'Hair', slot: 'hair', colors: [['hairColor', 'Colour', HAIR_COLORS], ['hairTip', 'Tips', HAIR_COLORS]] }, { key: 'hat', name: 'Hat', slot: 'hat' }, { key: 'glasses', name: 'Glasses', slot: 'glasses' }, { key: 'mask', name: 'Mask', slot: 'mask' }] },
  { id: 'clothes', name: 'Shirt', f: [{ key: 'useKit', name: 'Crew kit' }, { key: 'top', name: 'Own shirt', slot: 'top', colors: [['topColor', 'Colour', CLOTH_COLORS], ['topColor2', 'Second', CLOTH_COLORS]] }, { key: 'topPattern', name: 'Pattern' }, { key: 'bottom', name: 'Shorts', slot: 'bottom', colors: [['bottomColor', 'Colour', CLOTH_COLORS]] }, { key: 'socks', name: 'Socks', slot: 'socks', colors: [['sockColor', 'Colour', CLOTH_COLORS]] }] },
  { id: 'extras', name: 'Boots', f: [{ key: 'shoes', name: 'Boots', slot: 'shoes', colors: [['shoeColor', 'Colour', CLOTH_COLORS], ['shoeColor2', 'Second', CLOTH_COLORS]] }, { key: 'wrist', name: 'Wrist', slot: 'wrist' }, { key: 'neck', name: 'Neck', slot: 'neck' }, { key: 'tattoo', name: 'Ink', slot: 'tattoo' }] },
  { id: 'moves', name: 'Moves', f: [] },
];
/** What each tab is about: metres of body to fit in the frame, and the height the frame centres on. */
const ZOOM: Record<string, [number, number]> = { body: [2.12, .98], face: [.58, 1.6], hair: [.66, 1.64], clothes: [1.56, 1.13], extras: [1.02, .42], moves: [2.12, .98] };
const framed = (tab: string, tall: number) => { const [see, mid] = ZOOM[tab] ?? ZOOM.body, H = 62 / see * 1.98; return `position:absolute;right:4rem;width:44rem;height:${H.toFixed(1)}rem;bottom:calc(50vh - ${(mid * tall / 1.98 * H).toFixed(1)}rem)`; };
export function creator(c: Ctx, slot: 0 | 1 | 2): Screen {
  const old = profile.data.looks[slot]; const s: SavedLook = old ? structuredClone(old) : { name: makeName((Math.random() * 99) | 0, (Math.random() * 99) | 0), look: defaultLook(), superId: 'comet', celebration: 'fistpump' };
  let grp = GROUPS[0], yaw = 0, spin = false, leaving = false, dirty = !old; const L = s.look as any;
  const set = (k: string, v: unknown) => { L[k] = v; dirty = true; c.shell.refresh(); };
  const save = () => { const need = unowned(profile.data, s.look), cost = need.reduce((n, i) => n + i.price, 0); if (cost) { if (profile.data.cred < cost) { c.shell.sfx('error'); return c.shell.toast(`Needs ${cost} Cred for ${need.map(n => n.name).join(', ')}.`); } for (const i of need) profile.buy(i.slot, i.id); c.shell.sfx('coin'); } profile.data.looks[slot] = structuredClone(s); profile.data.active = { kind: 'custom', slot }; profile.save(); dirty = false; c.shell.toast(`${s.name} saved.`, '#15a89f'); c.shell.pop(); };
  const roll = () => { let i = 0; do s.look = Object.assign(L, randomLook(Math.random)); while (i++ < 30 && unowned(profile.data, s.look).length); const free = L; for (const it of unowned(profile.data, free)) free[it.slot] = (defaultLook() as any)[it.slot]; dirty = true; c.shell.refresh(); };
  const row = (f: Field): HTMLElement => {
    const k = 'c-' + f.key; if (f.key === 'height') return slider(k, 'Height', s.look.height, .9, 1.1, .01, v => { s.look.height = v; dirty = true; c.shell.refresh(); }, v => Math.round(v * 180) + ' cm');
    if (f.key === 'number') return slider(k, 'Number', s.look.number, 0, 99, 1, v => { s.look.number = v; dirty = true; c.shell.refresh(); }, v => String(v));
    if (f.key === 'body') return option(k, 'Build', BODIES.map(b => ({ id: b, name: b })), s.look.body, v => set('body', v)); if (f.key === 'head') return option(k, 'Head', HEAD_SHAPES.map((n, i) => ({ id: i, name: n })), s.look.head, v => set('head', v));
    if (f.key === 'topPattern') return option(k, 'Pattern', PATTERNS.map(p => ({ id: p, name: p })), s.look.topPattern, v => set('topPattern', v)); if (f.key === 'useKit') return option(k, 'In a match', [{ id: true, name: 'Crew shirt' }, { id: false, name: 'Own shirt' }], s.look.useKit, v => set('useKit', v));
    const items = cosmeticsFor(f.slot!); return option(k, f.name, items.map(i => ({ id: i.id, name: i.name, note: profile.owns(i.slot, i.id) ? i.blurb : `${i.price} Cred when you save` })), L[f.key], v => set(f.key, v));
  };
  const swatches = (key: string, label: string, cols: string[]) => { const cur = L[key] as string, custom = !cols.includes(cur), i = cols.indexOf(cur);
    const e = h('div.opt.swr', null, h('div.ol', null, label), h('div.sws', null, cols.map(x => h('i' + (x === cur ? '.cur' : ''), { style: `background:${x}`, onclick: (ev: Event) => { ev.stopPropagation(); set(key, x); } })), h('i.cus' + (custom ? '.cur' : ''), { style: custom ? `background:${cur}` : '', onclick: (ev: Event) => { ev.stopPropagation(); mix(key, label); } }, '+')));
    return foc(e, { k: 'c-' + key, lr: d => set(key, cols[(Math.max(0, i) + d + cols.length) % cols.length]), ok: () => mix(key, label) }); };
  const mix = (key: string, label: string) => c.shell.push(mixer(c, label, L[key], s.look, grp.id, v => { L[key] = v; dirty = true; }));
  const t = () => tabs(c.shell, GROUPS, grp.id, id => { grp = GROUPS.find(x => x.id === id)!; c.shell.refresh(c.shell.focusKey.startsWith('tab-') ? 'tab-' + id : grp.f[0] ? 'c-' + grp.f[0].key : 'c-sup'); });
  return {
    id: 'creator', wall: 'teal', focus0: 'c-body', seed: 91, onTab: d => t().go(d),
    onBack() { if (dirty && !leaving) { leaving = true; c.shell.toast('Not saved. Back again to bin it.'); return; } c.shell.pop(); },
    onMenu(e) { if (e.k !== 'back') leaving = false; if (e.k === 'alt') { if (!e.repeat) roll(); return true; } if (e.k === 'alt2') { spin = !spin; return true; } if (e.k === 'start') { save(); return true; } return false; },
    tick(dt) { if (spin) { yaw = (yaw + dt * 1.6) % (Math.PI * 2); c.shell.refigure('me', yaw); } },
    prompts: () => [['navLR', 'Change'], ['alt', 'Surprise me', roll], ['alt2', 'Spin', () => { spin = !spin; }], ['start', 'Save', save], ['back', 'Back', () => c.shell.goBack()]],
    back: () => h('div.pb', null, h('div.dots', { style: 'inset:auto 0 0 0;height:70%' }), h('div.crwb', { style: `--n:${s.name.split(' ').pop()!.length}` }, big(s.name.split(' ').pop()!, 'crw worn mis'))),
    view: () => h('div.creator', null, sheet('cp', 'rb', null, h('div.chead', null, big('Creator', 'worn'), purse()), t().el,
      h('div.rows', { 'data-scroll': 'cr-' + grp.id }, grp.f.flatMap(f => [row(f), ...(f.colors ?? []).filter(x => L[f.key] !== 'none' || x[0] === 'skin').map(x => swatches(x[0] as string, x[1], x[2]))]),
        grp.id === 'moves' ? [option('c-sup', 'Full Send', SUPERS.filter(x => profile.owns('super', x.id)).map(x => ({ id: x.id, name: x.name })), s.superId, v => { s.superId = v; dirty = true; c.shell.refresh(); }), option('c-cel', 'Celebrates', cosmeticsFor('celebration').filter(x => profile.owns('celebration', x.id)).map(x => ({ id: x.id, name: x.name })), s.celebration, v => { s.celebration = v; dirty = true; c.shell.refresh(); c.app.previewCelebration('me', v); })] : null),
      h('div.cfoot', null, foc(h('div.reel', null, h('b', null, s.name), h('i.ar.r')), { k: 'name', ok: () => { s.name = makeName((Math.random() * 99) | 0, (Math.random() * 99) | 0); dirty = true; c.shell.refresh(); } }), button('save', 'Save', save))),
      // The camera goes to whatever the tab is about, and nothing is ever laid over the body.
      fig({ key: 'me', look: s.look, kit: s.look.useKit && grp.id !== 'extras' ? crewKit() : null, pose: 'menu', yaw }, '', framed(grp.id, s.look.height))),
  };
}
const toHsl = (hex: string): [number, number, number] => { const [r, g2, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), mx = Math.max(r, g2, b), mn = Math.min(r, g2, b), l = (mx + mn) / 2, d = mx - mn; if (!d) return [0, 0, l]; const s = d / (1 - Math.abs(2 * l - 1)), hh = mx === r ? ((g2 - b) / d + 6) % 6 : mx === g2 ? (b - r) / d + 2 : (r - g2) / d + 4; return [hh * 60, s, l]; };
const toHex = (H: number, S: number, L: number) => { const f = (n: number) => { const k = (n + H / 30) % 12, a = S * Math.min(L, 1 - L); return Math.round(255 * (L - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); };
/** Custom colour by three sliders: works the same on a pad, a mouse and a thumb. */
function mixer(c: Ctx, label: string, start: string, look: Appearance, tab: string, set: (v: string) => void): Screen {
  let [H, S, L] = toHsl(start); let chip: HTMLElement; const upd = () => { const v = toHex(H, S, L); chip.style.background = v; set(v); c.shell.refigure('me', 0, look); };
  return { id: 'mixer', wall: 'teal', focus0: 'h', seed: 95, back: () => h('div.pb', null, h('div.dots', { style: 'inset:auto 0 0 0;height:70%' })), onBack() { set(start); c.shell.pop(); }, prompts: () => [['navLR', 'Mix'], ['ok', 'Keep'], ['back', 'Undo', () => c.shell.goBack()]], onMenu(e) { if (e.k === 'ok') { c.shell.sfx('select'); c.shell.pop(); return true; } return false; },
    view: () => { chip = h('div.chip', { style: `background:${toHex(H, S, L)}` }); return h('div.creator', null, sheet('cp', 'rb', null, big('Mix it', 'worn'), h('p', null, label), chip, slider('h', 'Hue', H, 0, 359, 3, v => { H = v; upd(); }, v => String(Math.round(v))), slider('s', 'Punch', S, 0, 1, .02, v => { S = v; upd(); }), slider('l', 'Light', L, .04, .96, .02, v => { L = v; upd(); }), button('keep', 'Keep it', () => c.shell.pop())), fig({ key: 'me', look, kit: null, pose: 'menu', yaw: 0 }, '', framed(tab, look.height))); } };
}

type LTab = 'ball' | 'super' | 'celebration' | 'clothes';
const LT: { id: LTab; name: string }[] = [{ id: 'ball', name: 'Balls' }, { id: 'super', name: 'Full Sends' }, { id: 'celebration', name: 'Celebrations' }, { id: 'clothes', name: 'Kit bag' }];
const WEAR: CosmeticSlot[] = ['hat', 'top', 'shoes', 'hair', 'glasses', 'mask', 'bottom', 'socks', 'wrist', 'neck', 'beard', 'tattoo'];
/** Where on the body each thing is worn, so the tile is a picture of the thing. */
const WORN: Partial<Record<CosmeticSlot, Crop>> = { top: 'chest', neck: 'chest', tattoo: 'chest', wrist: 'wrist', bottom: 'legs', socks: 'legs', shoes: 'feet' };
const BALLART: Record<string, [string, string, string]> = { classic: ['#f3efe4', '#1d1f24', 'pent'], concrete: ['#b9b4a8', '#77736a', 'spot'], neon: ['#1d1f24', '#c8f23c', 'pent'], paua: ['#1a6f8c', '#7be0c3', 'swirl'], wool: ['#d8433a', '#f2b8a8', 'yarn'], gold: ['#d9a520', '#fff0a8', 'pent'], kiwifruit: ['#8a6a35', '#b8955a', 'spot'], disco: ['#c9d3da', '#5f7180', 'grid'], magma: ['#2a1a16', '#ff5a1f', 'swirl'], retro: ['#a0642f', '#5c3414', 'lace'], glitch: ['#27c4b5', '#ff2e9a', 'grid'], jaffa: ['#ff6a1f', '#b8360c', 'spot'] };
/** Two-ink prints of each ball. */
export function ballArt(id: string) {
  const [a, b, k] = BALLART[id] ?? BALLART.classic, r = rng(id.length * 7 + id.charCodeAt(0)); let p = '';
  if (k === 'pent') p = [[50, 50], [50, 8], [90, 38], [75, 86], [25, 86], [10, 38]].map(([x, y], i) => `<path transform="translate(${x} ${y}) scale(${i ? .85 : 1})" d="M0-16L15-5 9 13H-9L-15-5z" fill="${b}"/>`).join('') + `<path d="M50 34V20M65 45l14-6M59 63l9 13M41 63l-9 13M35 45l-14-6" stroke="${b}" stroke-width="3"/>`;
  else if (k === 'spot') for (let i = 0; i < 60; i++) p += `<circle cx="${r() * 100}" cy="${r() * 100}" r="${1 + r() * 3.2}" fill="${b}" opacity="${.5 + r() * .5}"/>`;
  else if (k === 'swirl') for (let i = 0; i < 9; i++) p += `<path d="M-5 ${i * 12 + r() * 6}C25 ${i * 12 - 14} 60 ${i * 12 + 22} 105 ${i * 12 + r() * 12 - 8}" stroke="${b}" stroke-width="${2 + r() * 5}" fill="none"/>`;
  else if (k === 'yarn') { for (let i = -3; i < 9; i++) p += `<path d="M${i * 12} 0Q50 ${20 + i * 9} ${i * 12 + 30} 100M0 ${i * 13}Q60 ${i * 13 + 20} 100 ${i * 10}" stroke="${b}" stroke-width="2.600" fill="none"/>`; }
  else if (k === 'grid') for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) { if (r() > .45) p += `<rect x="${i * 10}" y="${j * 10}" width="9" height="9" fill="${b}" opacity="${.3 + r() * .7}"/>`; }
  else p = `<path d="M0 30Q50 46 100 30M0 70Q50 54 100 70M50 38v24M40 42h20M40 50h20M40 58h20" stroke="${b}" stroke-width="3.400" fill="none"/>`;
  const u = 'b' + id; return `<svg viewBox="0 0 100 100" class="ballart"><clipPath id="${u}"><circle cx="50" cy="50" r="46"/></clipPath><circle cx="50" cy="50" r="48.500" fill="#14110f"/><circle cx="50" cy="50" r="46" fill="${a}"/><g clip-path="url(#${u})">${p}<path d="M96 20A60 60 0 0120 96 50 50 0 0096 20z" fill="#14110f" opacity=".28"/></g></svg>`;
}
const PATHS: Record<string, string> = { straight: 'M8 50H88', curl: 'M8 78C38 0 72 8 90 48', corkscrew: 'M8 50c8-30 20-30 24 0s16 30 20 0 14-26 18 0 12 14 20 0', dip: 'M8 72C36-6 62 4 90 76', zigzag: 'M8 50l16-26 18 50 16-46 14 34 18-14', split: 'M8 50h26l54-30M34 50h54M34 50l54 30' };
export const superArt = (id: string) => { const s = SUPERS.find(x => x.id === id) ?? SUPERS[0]; return `<svg viewBox="0 0 100 100" class="superart"><path d="${PATHS[s.path]}" fill="none" stroke="${s.color2}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" transform="translate(3 4)"/><path d="${PATHS[s.path]}" fill="none" stroke="${s.color}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>`; };

/** Off with whatever would hide the thing on sale. */
const BARE: Partial<Appearance> = { hat: 'none', mask: 'none', glasses: 'none' };
/** The crew's shirt hides your own clothes, so it comes off for those; a hat is tried on over what you play in. */
const wornKit = (slot: string) => slot === 'top' || slot === 'bottom' || slot === 'socks' ? null : crewKit();
export function locker(c: Ctx, tab0 = 'ball'): Screen {
  let tab = (LT.find(t => t.id === tab0) ?? LT[0]).id, wear: CosmeticSlot = 'hat', cur: CosmeticItem | null = null, sure = '';
  const items = () => (tab === 'clothes' ? cosmeticsFor(wear).filter(i => i.id !== 'none') : COSMETICS.filter(i => i.slot === tab)), key = (i: CosmeticItem) => i.slot + ':' + i.id;
  const slotOf = () => (profile.data.active.kind === 'custom' ? profile.data.looks[profile.data.active.slot] : null);
  const inUse = (i: CosmeticItem) => (i.slot === 'ball' ? profile.data.ball === i.id : i.slot === 'super' ? slotOf()?.superId === i.id : i.slot === 'celebration' ? slotOf()?.celebration === i.id : !!slotOf() && (slotOf()!.look as any)[i.slot] === i.id);
  const act = (i: CosmeticItem) => {
    if (!profile.owns(i.slot, i.id)) { if (profile.data.cred < i.price) { c.shell.sfx('error'); return c.shell.toast(`${i.price - profile.data.cred} Cred short. Go and play.`); } if (sure !== key(i)) { sure = key(i); return c.shell.refresh(); } profile.buy(i.slot, i.id); c.shell.sfx('unlock'); sure = ''; c.shell.toast(`${i.name}. Yours.`, '#15a89f'); }
    const l = slotOf(); if (i.slot === 'ball') profile.data.ball = i.id; else if (!l) c.shell.toast('Only players you made can wear that. Pick or make one first.'); else if (i.slot === 'super') l.superId = i.id; else if (i.slot === 'celebration') l.celebration = i.id; else (l.look as any)[i.slot] = i.id; profile.save(); c.shell.refresh();
  };
  const t = () => tabs(c.shell, LT, tab, id => { tab = id; cur = null; sure = ''; c.shell.refresh(c.shell.focusKey.startsWith('tab-') ? 'tab-' + id : key(items()[0])); });
  return {
    id: 'locker', wall: 'paper', seed: 101, onTab: d => t().go(d), enter() { cur = null; c.shell.focusKey = key(items().find(inUse) ?? items()[0]); },
    prompts: () => { const i = cur ?? items()[0]; return [['ok', !profile.owns(i.slot, i.id) ? (sure === key(i) ? 'Yes, buy it' : 'Buy') : inUse(i) ? 'In use' : 'Use it'], ...(tab === 'celebration' ? [['alt', 'Watch', () => c.app.previewCelebration('me', i.id)] as any] : []), ['back', 'Back', () => c.shell.goBack()]]; },
    onMenu(e) { if (e.k === 'alt' && tab === 'celebration' && cur) { c.app.previewCelebration('me', cur.id); return true; } return false; },
    back: () => h('div.pb', null, h('div.lcol', { style: `clip-path:${torn(88, 'l', 1.3)}` }, h('div.sun', { style: '--c:var(--fib)' }), h('div.dots', { style: 'inset:auto 0 0 0;height:50%' }))),
    view() {
      const list = items(); cur = cur && list.includes(cur) ? cur : list.find(i => key(i) === c.shell.focusKey) ?? list[0]; const i = cur, own = profile.owns(i.slot, i.id), f = fighterOf(profile.data.active), look = tab === 'clothes' && f.look.species === 'human' ? { ...f.look, [i.slot]: i.id } as Appearance : f.look;
      return h('div.locker', null, head('Locker', '', purse()), t().el, tab === 'clothes' ? h('div.chips', null, WEAR.map(w => foc(h('div.chipb' + (w === wear ? '.cur' : ''), null, w), { k: 'w-' + w, ok: () => { wear = w; cur = null; c.shell.refresh('w-' + w); } }))) : null,
        h('div.lgrid' + (tab === 'clothes' ? '.sm' : ''), { 'data-scroll': 'lg' + tab + wear }, list.map(x => foc(h('div.it.r' + x.rarity + (profile.owns(x.slot, x.id) ? '.own' : '') + (inUse(x) ? '.use' : ''), null, x.slot === 'ball' ? html(ballArt(x.id), 'art') : x.slot === 'super' ? html(superArt(x.id), 'art') : h('div.art.pic', null, x.slot === 'celebration' ? shot3d(f.look, crewKit(), { crop: 'all', play: x.id, ...POSTER[x.id] }, true) : f.look.species === 'human' ? shot3d({ ...f.look, ...BARE, [x.slot]: x.id } as Appearance, wornKit(x.slot), { crop: WORN[x.slot] ?? 'head' }) : null), h('b', null, x.name), h('span', null, inUse(x) ? 'In use' : profile.owns(x.slot, x.id) ? 'Yours' : `${x.price}`)), { k: key(x), ok: () => act(x), onfocus: () => { if (cur !== x) { cur = x; if (sure !== key(x)) sure = ''; c.shell.refresh(key(x)); if (x.slot === 'celebration') c.app.previewCelebration('me', x.id); } } }))),
        tab === 'ball' || tab === 'super' ? h('div.show', { html: tab === 'ball' ? ballArt(i.id) : superArt(i.id) }) : fig({ key: 'me', look, kit: tab === 'clothes' ? wornKit(i.slot) : crewKit(), pose: 'menu', yaw: -.15 }, '', 'position:absolute;right:9rem;bottom:9rem;width:30rem;height:46rem'),
        sheet('linfo.s-ink', 'tl', null, big(i.name), h('p', null, i.blurb ?? 'Does what it says.'), h('div.price.sten', null, own ? (inUse(i) ? 'In use' : 'Yours') : sure === key(i) ? 'Press again to buy' : `${i.price} Cred`, h('small', null, RARE[i.rarity]))));
    },
  };
}
export { rosterFighter, initial, g, tape, SCRIB, cosmetic };
