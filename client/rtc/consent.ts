// Who has agreed to what. Pure logic: no media, no DOM. Two people are connected only while each has said yes to the other, in this room, this visit.
export interface Person { id: number; slot: number; name: string; color: string; team: 0 | 1; }
export interface FacecamRoom {
  key: string;                 // changes when it is a different visit: room code plus my id in it
  me: number;
  open: boolean;               // strangers can drop in (quick match): every person has to be accepted one by one
  up: boolean;                 // the game socket is connected and we are seated
  people: Person[];            // everyone in the room, me included
}
export interface Theirs { ok: boolean; cam: boolean; mic: boolean; }
const NO: Theirs = { ok: false, cam: false, mic: false };

export class Consent {
  room: FacecamRoom | null = null;
  agreed = false;              // I read the notice and said yes, for this room
  declined = false;            // I said no: stop offering
  resting = false;             // everything off: my answers are kept but nobody is told yes until I start again
  private strict = false;      // no blanket yes in this room (any more)
  private yes = new Set<number>(); private bad = new Set<number>(); private known = new Set<number>(); private theirs = new Map<number, Theirs>();

  /** Returns true when this is a different room from before (or none): the caller must switch everything off. */
  setRoom(r: FacecamRoom | null): boolean {
    const moved = this.room?.key !== r?.key;
    if (moved) { this.agreed = this.declined = this.resting = this.strict = false; this.yes.clear(); this.bad.clear(); this.known.clear(); this.theirs.clear(); }
    this.room = r; if (!r) return moved; if (r.open) this.strict = true; if (!r.up) this.theirs.clear();
    const here = new Set(r.people.map(p => p.id)); here.delete(r.me);
    for (const m of [this.yes, this.known, this.theirs] as { keys(): Iterable<number>; delete(k: number): boolean }[]) for (const i of [...m.keys()]) if (!here.has(i)) m.delete(i);
    for (const i of here) this.known.add(i); // whoever turns up after my yes has to be accepted: four letters can be guessed, and a camera must not go to whoever guesses them
    return moved;
  }
  /** Yes to the notice. In a private room that covers everyone here now; among strangers it covers nobody yet. */
  agree() { if (!this.room) return; const first = !this.agreed; this.agreed = true; this.declined = this.resting = false; if (first && !this.strict) for (const i of this.known) if (!this.bad.has(i)) this.yes.add(i); }
  accept(id: number) { if (this.agreed && this.known.has(id) && !this.bad.has(id)) { this.yes.add(id); this.resting = false; } }
  withdraw(id: number) { this.yes.delete(id); }
  /** Someone blocked could leave and walk back in as a new person, so from here on this room gets no blanket yes. */
  block(id: number) { this.bad.add(id); this.yes.delete(id); this.strict = true; }
  heard(id: number, t: Theirs) { if (this.known.has(id)) this.theirs.set(id, t); }

  get blanket() { return !this.strict; }
  accepted(id: number) { return this.agreed && !this.resting && this.yes.has(id); }
  blocked(id: number) { return this.bad.has(id); }
  their(id: number): Theirs { return this.bad.has(id) ? NO : this.theirs.get(id) ?? NO; }
  mutual(id: number) { return !!this.room?.up && this.accepted(id) && this.their(id).ok; }
  /** They said yes and are waiting for me. */
  asking(id: number) { return this.their(id).ok && !this.accepted(id); }
  get ok(): number[] { return [...this.yes].filter(i => this.accepted(i)); }
  get others(): Person[] { return this.room?.people.filter(p => p.id !== this.room!.me) ?? []; }
}
