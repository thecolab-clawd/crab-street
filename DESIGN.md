# CRAB STREET: design

3v3 street football in the browser. Play solo with a whole team, two on one screen, or six humans online with one body each. Dave the butler keeps goal at both ends, so every goal is officially Dave's fault.

**The bar:** it should feel great in the first ten seconds and look like a game someone would pay for. Feel beats features. Legible beats busy.

## The match
- 15 x 8.5 m half-size caged court with rounded corners, walls live, ball never goes out. No offside, no fouls.
- 3 outfielders a side plus an AI keeper each. Bots fill empty outfield slots.
- First to 5 (default), timed, golden goal, Panna Rules (a nutmeg is also a point), and training.
- **Heat:** tricks, megs, wall passes, volleys and tackles fill a team meter. Repeating the same trick pays less. A tackle cuts the victim's combo. Full meter = any teammate on the ball can FULL SEND: a short wind-up that can be tackled, then a shot that nearly always goes in.
- **Pickups** spawn on the court (can be turned off).
- Good defending must be possible: jockey, standing tackle, slide, shove off the ball. Skill moves beat a mistimed tackle, and a well-timed tackle beats a skill move.

## Modes, all on the same simulation
- **Solo, whole team:** one human runs their whole side against bots, FIFA-style: one active player at a time, clear marker plus a hint of who is next, manual switch, auto-switch to the receiver of a pass, sensible auto-switch in defence. Quick Play and The Tour. (Option: lock to one player.)
- **Same screen:** two or more controllers on one machine, ONE shared camera, never split screen. Default 1v1 with each human running a whole team; also co-op on the same team against bots. Side-select screen where each pad slides left / centre / right, press to join, mixed PlayStation and Xbox pads with their own prompts, keyboard plus one pad works. Each human has a distinct marker colour. A pad dropping out pauses the match and asks to reconnect.
- **Online:** up to six humans, each locked to one body for the whole match, bots fill the rest.
- **Online Duel (1v1, whole team each):** two humans on two devices, each a scope 'team' controller with the same switching as Solo. Same server, room, prediction and lobby code as 3v3, just different ControllerDefs: room format 'duel' (2 seats) versus 'crew' (6 seats). Separate quick-match queues; private links work for both. On a disconnect the bots hold the team for a short reconnect window, then the other player may claim the win or play on. Rematch. The client predicts switching locally.
- **Training.**
- **Facecam (extra, client/rtc):** opt-in webcam and voice between players in a room, peer to peer, off by default. The game never depends on it.

## Tone
Dry New Zealand humour, affectionate. Swagger without meanness. No real people, players, clubs, brands or logos. No EA/FIFA words ("Gamebreaker" included). Te reo Maori place names are fine; do not use tikanga, ta moko, taonga patterns or haka as decoration.

## Look
Stylised PBR: chunky, sculpted, slightly oversized heads, hands and shoes; clean silhouettes; real cloth, rubber and skin response; strong key light with coloured bounce. Not photoreal, not flat low-poly, not blobby. Think high-end animated film toys playing football on a gorgeous set.
- **The Rooftop (krd):** blue hour, wet-look concrete, hot pink and cyan neon, warm windows, city and harbour skyline. Alt: rain.
- **The Wharf (bluff):** low golden sun, long shadows, silver timber, containers, fishing boats, moving sea, gulls. Alt: clear night with floodlights and stars.
- **The Mill (mill):** warm tungsten shafts through dust, red brick, polished boards, giant looms and wool cones, tea station. Alt: blackout with emergency light and glowing yarn.

## Interface identity
Wheat-pasted gig posters on a K Road wall. Torn paper edges, one-colour halftone, misregistered ink, big condensed type set tight, tape, stencils, marker scrawl. Paper, ink, and two loud spot inks (hi-vis orange-red and cyan-ish teal). Never generic: no glassmorphism, no purple gradients, no rounded-card dashboards, no emoji. Quick, snappy motion.

## Architecture
- `shared/sim` is a pure, deterministic, fixed 60 Hz simulation: `step(state, config, human, bots) -> events`. No DOM, no Date, no Math.random (use state.rng). State is plain numbers.
- Devices, human controllers (slots) and footballers (bodies) are three separate things: see `ControllerDef` in types.ts. `step` takes human inputs by slot and bot inputs by body and routes them itself, because switching happens inside the simulation.
- Bots live outside `step`: `think(state, config, i, brain) -> PlayerInput`. Only the server (or a local session) runs bots; clients replay their last input.
- Online: server is authoritative and sends snapshots containing full state and the last input of all bodies. The client puts itself on the snapshot, re-runs `step` over its unacknowledged inputs, and hides corrections by easing out the visual error.
- The runtime (`client/game`) plays any `MatchSession` and feeds `MatchState` + `SimEvent`s to views (characters, ball, court, fx, audio, HUD). Views never change state.
- Coordinates, tick rate and sizes: `shared/constants.ts`. Contracts: `shared/types.ts`.

## Budgets
- Desktop high: 60 fps at 1080p on a mid laptop GPU; under 350 draw calls and 900k triangles a frame. Low: playable on a mid-range phone, under 150 draw calls and 200k triangles, no post beyond tone mapping/FXAA.
- First load under 6 MB compressed. No external requests at runtime: everything is served by our own server. One exception: facecam asks a public STUN server for the player's own address, only after that player and another have both opted in; `RTC_STUN=none` turns it off (docs/facecam.md).
- Everything is made in code or is openly licensed for redistribution and listed in CREDITS.md.

## Working rules
- Shared tree: several people work here at once. Edit only the paths you own; if you need a contract change, make it additive in shared/types.ts and say so in your report. Commit often with `git add <your paths>` and `git commit -m ... -- <your paths>`; never `git add -A`, stash, reset, checkout or rebase.
- Never write machine paths, hostnames, IPs, tunnel URLs, tokens or chat content into any file. This repo is public.
- Launch Chrome only through `tools/chrome.mjs` (it queues; close it promptly). Screenshots go in `shots/` (ignored).
- Dev servers: pick a random high port, bind 127.0.0.1, stop it when done. Build test bundles to `.tmp/<yourname>/`, not `dist/`.
- Keep modules under about 600 lines; comment the why, not the what.

## Module entry points and owners
| Owner | Paths | Exports (signatures fixed) |
|---|---|---|
| SIM | `shared/sim/`, `shared/setup.ts`, `test/sim*.ts` | `createMatch(config): MatchState`, `step(state, config, human: (PlayerInput \| undefined)[] by slot, bots: (PlayerInput \| undefined)[] by body): SimEvent[]` (mutates state; an undefined entry repeats that body's last input), `createBrain(config, i): Brain`, `think(state, config, i, brain): PlayerInput`, `cloneState(s, into?)`, `lerpState(a, b, t, out)`, `emptyInput()`; `makeConfig(opts: Partial<MatchConfig> & {...}): MatchConfig`; `setControllers(state, config, defs)` (someone joins, leaves or swaps mid-match); `createLocalSession(config, localSlots): MatchSession` |
| CHARS | `client/chars/`, `tools/bake*`, `shared/content/roster.ts`, `shared/content/cosmetics.ts` | `loadCharacters(onProgress?): Promise<void>`, `createCharacter(look, kit, {quality}): CharacterView`, `PLAYS: string[]` (names for `play`), `ROSTER`, `COSMETICS`, `defaultLook()`, `randomLook(rng)`, `validateLook(x: unknown): Appearance` |
| STAGE | `client/render/`, `client/courts/` | `createStage(canvas, settings): Stage` (`scene`, `camera`, `renderer`, `setCourt(view, look)`, `applySettings(s)`, `resize()`, `render(dt)`, `quality`, `flash(color, amount)`, `setFocus(dist)`), `createCourt(id, time, stage): Promise<CourtView>`, `createBall(id, stage): BallView` |
| AUDIO | `client/audio/` | `audio.unlock()`, `.applySettings(s)`, `.menuMusic()`, `.matchMusic(courtId)`, `.stopMusic()`, `.setIntensity(0..1)`, `.onEvent(e, s, config, listener)`, `.update(dt, s, excitement)`, `.ui(name)`, `.jingle(name)`, `TRACKS` (id, title, blurb, bpm), `.preview(trackId)` |
| UI | `client/ui/`, `client/input/`, `client/profile.ts`, `public/index.html`, `public/style.css`, fonts | `createUI(app: AppApi)`, `createInput(getSettings): InputManager` (see its file), `profile` |
| NET | `server/`, `shared/net/`, `client/net/`, `test/net*.ts` | `encodeSnapshot/decodeSnapshot`, `createOnline(url): OnlineClient` with lobby events and `session: MatchSession` |
| RTC | `client/rtc/`, `server/signal.ts`, `shared/net/signal.ts` | `createFacecam(...)`: opt-in camera and voice, per-peer consent, mute and hide; server only relays validated signalling |
| GAME | `client/game/`, `client/main.ts` | `createRunner(stage, deps)`: plays a MatchSession with cameras, HUD hooks, replays, celebrations, effects |
