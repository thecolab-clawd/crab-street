// Characters: loading, creation and the content lists that go with them.
import { Character } from './character.ts';
import { loadPack } from './pack.ts';
import type { Appearance, CharacterView, Kit, Quality } from '../../shared/types.ts';
import { ROSTER } from '../../shared/content/roster.ts';
export { ROSTER };
export { COSMETICS, defaultLook, randomLook, validateLook } from '../../shared/content/cosmetics.ts';
export { PLAYS, CELEBRATIONS } from './plays.ts';

let loading: Promise<void> | null = null;
/** Fetch the sculpts. Must finish before createCharacter; safe to call twice, and to retry after a failure. */
export function loadCharacters(onProgress?: (f: number) => void): Promise<void> { return (loading ??= loadPack('./chars/pack.bin', onProgress).catch(e => { loading = null; throw e; })).then(() => onProgress?.(1)); }

/** Without an explicit celebration, a roster face uses their own; anyone else pumps a fist (Dave bows). */
const signature = (l: Appearance) => (l.species === 'dave' ? 'bow' : ROSTER.find(r => r.look.species === l.species && r.look.head === l.head && r.look.skin === l.skin && r.look.hair === l.hair)?.celebration ?? 'fistpump');
export function createCharacter(look: Appearance, kit: Kit | null, opts: { quality: Quality; celebration?: string }): CharacterView { return new Character(look, kit, opts.quality, opts.celebration ?? signature(look)); }
