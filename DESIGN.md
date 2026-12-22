# CRAB STREET: design and architecture

3v3 street football in the browser. Play solo with a whole team, two on one screen, or six people online with one player each. Dave the butler keeps goal at both ends, so every goal is officially Dave's fault.

**The aim:** it should feel great in the first ten seconds and look like a game someone would pay for. Feel beats features. Legible beats busy.

# Design

## The match
- A caged court, 15 x 8.5 m from centre to walls, with rounded corners. The walls are live and the ball never goes out. No offside, no fouls.
- Three outfielders a side plus a computer keeper each. Bots fill empty outfield places.
- First to 5 (default), timed, golden goal, Panna Rules (a nutmeg is also a point), and training.
- **Heat:** tricks, nutmegs, wall passes, volleys and tackles fill a team meter. Repeating the same trick pays less. A tackle cuts the victim's combo. With a full meter any team-mate on the ball can FULL SEND: a short wind-up that can be tackled, then a shot that nearly always goes in.
- **Pickups** spawn on the court. They can be turned off.
- Good defending is possible: jockey, standing tackle, slide, shove off the ball. A skill move beats a mistimed tackle, and a well-timed tackle beats a skill move.

## Modes, all on the same simulation
- **Solo, whole team:** one person runs their whole side against bots, one active player at a time: a clear marker plus a hint of who is next, manual switching, automatic switching to the receiver of a pass, and careful automatic switching in defence. Quick Play and The Tour. It can also be locked to one player.
- **Same screen:** two or more controllers on one machine and one shared camera, never a split screen. By default each person runs a whole team; co-op against bots works too. On the side-select screen each device slides left, centre or right. Mixed PlayStation and Xbox pads each show their own prompts, and a keyboard plus one pad, or two people on one keyboard, also work. Each person has a distinct marker colour. A pad that drops out pauses the match and asks for it back.
- **Online Crew:** up to six people, each with one player for the whole match. Bots fill the rest.
- **Online Duel:** two people on two devices, a whole team each, with the same switching as Solo. It shares its server, rooms, prediction and lobby with Crew and differs only in who controls what: two seats instead of six. If someone drops out, bots hold their team for a short while, then the other player may claim the win or play on. A claimed win counts as one whatever the score.
- **Finding a game:** quick match, with separate queues for Crew and Duel, or a private room by code or link. A quick duel waits for a person and goes back to waiting if the opponent leaves before kick-off. The host of a private room can remove people and lock the door.
- **Training:** drills, then a free kickabout.
- **Facecam (extra):** opt-in webcam and voice between people in a room, peer to peer, off by default. The game never depends on it. See [docs/facecam.md](docs/facecam.md).

## Controls
- Every device has its own bindings and its own prompts, and everything can be rebound.
- A button means what the moment needs (pass or shove, shoot or tackle), decided when it is pressed and kept until it is let go.
- During a match only the bound pause key, Escape and Start open the menu. No key that plays ever does.

## Tone
Dry New Zealand humour, affectionate. Swagger without meanness. The people, crews, clubs and brands are all invented. Te reo Maori place names appear as place names; cultural patterns and practices are not used as decoration.

## Look
Stylised and physically based: clean silhouettes; real cloth, rubber and skin response; strong key light with coloured bounce. The people are footballers: athletic adults with natural proportions, about seven and a half heads tall, never toys or caricatures. Not photoreal, not flat low-poly. Think a premium sports game on a gorgeous set.
- **The Rooftop (`krd`):** blue hour, wet-look concrete, hot pink and cyan neon, warm windows, city and harbour skyline. Alternative: rain.
- **The Wharf (`bluff`):** low golden sun, long shadows, silver timber, containers, fishing boats, moving sea, gulls. Alternative: clear night with floodlights and stars.
- **The Mill (`mill`):** warm tungsten shafts through dust, red brick, polished boards, giant looms and wool cones, tea station. Alternative: blackout with emergency light and glowing yarn.

## Interface
Wheat-pasted gig posters on a wall: torn paper edges, one-colour halftone, misregistered ink, big condensed type set tight, tape, stencils, marker scrawl. Paper, ink, and two loud spot inks, a hi-vis orange-red and a teal. Quick, snappy motion, with a setting for less of it.

# Architecture

## Principles
- `shared/sim` is a pure, deterministic simulation at a fixed 60 Hz: `step(state, config, human, bots) -> events`. No DOM, no clock, no `Math.random` (it uses `state.rng`). State is plain numbers.
- Devices, human controllers (slots) and footballers (bodies) are three separate things: see `ControllerDef` in `shared/types.ts`. `step` takes human inputs by slot and bot inputs by body and routes them itself, because switching happens inside the simulation.
- Bots live outside `step`: `think(state, config, i, brain) -> PlayerInput`. Only the server, or a local session, runs bots; clients replay their last input.
- Online, the server is authoritative. It sends snapshots with the full state and the last input of every body. The client puts itself on the snapshot, runs `step` again over the inputs not yet acknowledged, and hides corrections by easing out the visual error.
- The runtime (`client/game`) plays any `MatchSession` and feeds `MatchState` and `SimEvent`s to the views (characters, ball, court, effects, audio, HUD). Views never change state.
- Coordinates, tick rate and sizes are in `shared/constants.ts`, contracts between modules in `shared/types.ts`.

## Module map
| Module | Paths | What it offers |
|---|---|---|
| Simulation | `shared/sim/`, `shared/setup.ts` | `createMatch(config): MatchState`, `step(state, config, human: (PlayerInput \| undefined)[] by slot, bots: (PlayerInput \| undefined)[] by body): SimEvent[]` (changes state; an undefined entry repeats that body's last input), `createBrain(config, i): Brain`, `think(state, config, i, brain): PlayerInput`, `cloneState(s, into?)`, `lerpState(a, b, t, out)`, `emptyInput()`; `makeConfig(opts): MatchConfig`; `setControllers(state, config, defs)` when someone joins, leaves or swaps mid-match; `createLocalSession(config, localSlots): MatchSession` |
| Characters | `client/chars/`, `tools/bake*`, `shared/content/roster.ts`, `shared/content/cosmetics.ts` | `loadCharacters(onProgress?): Promise<void>`, `createCharacter(look, kit, {quality}): CharacterView`, `PLAYS` (names for `play`), `ROSTER`, `COSMETICS`, `defaultLook()`, `randomLook(rng)`, `validateLook(x: unknown): Appearance` |
| Stage and courts | `client/render/`, `client/courts/` | `createStage(canvas, settings): Stage` (`scene`, `camera`, `renderer`, `setCourt(view, look)`, `applySettings(s)`, `resize()`, `render(dt)`, `quality`, `flash(color, amount)`, `setFocus(dist)`), `createCourt(id, time, stage): Promise<CourtView>`, `createBall(id, stage): BallView` |
| Audio | `client/audio/` | `audio.unlock()`, `.applySettings(s)`, `.menuMusic()`, `.matchMusic(courtId)`, `.stopMusic()`, `.setIntensity(0..1)`, `.onEvent(e, s, config, listener)`, `.update(dt, s, excitement)`, `.ui(name)`, `.jingle(name)`, `.preview(trackId)`, `TRACKS` (id, title, blurb, bpm) |
| Interface | `client/ui/`, `public/index.html`, `public/style.css` | `createUI(app: AppApi): UiHandle`; both sides of that seam are in `client/ui/api.ts` |
| Input | `client/input/` | `createInput(getSettings): InputManager`: pads, two keyboard layouts and touch in, one tick of intent out |
| Save file | `client/profile.ts` | `profile`: settings, looks, progress. Kept in the browser, and merged when several tabs are open |
| Online | `server/`, `shared/net/`, `client/net/` | `encodeSnapshot`/`decodeSnapshot`, `createOnline(url): OnlineClient` with lobby events and `session: MatchSession` |
| Facecam | `client/rtc/`, `server/signal.ts`, `shared/net/signal.ts` | `createFacecam(...)`: opt-in camera and voice, consent per person, mute and hide. The server only relays checked signalling |
| Runtime | `client/game/`, `client/main.ts` | `createRunner(stage, court, deps)`: plays a `MatchSession` with cameras, HUD hooks, replays, celebrations and effects |
| Tests and tools | `test/`, `tools/` | `npm test`; `tools/flow.mjs` plays the real game in a browser; `tools/netbots.mjs` fills rooms with scripted players |

## Budgets
- Desktop high: 60 fps at 1080p on a mid laptop GPU; under 350 draw calls and 900k triangles a frame. Low: playable on a mid-range phone, under 150 draw calls and 200k triangles, no post-processing beyond tone mapping and FXAA.
- First load under 6 MB compressed. No external requests at runtime: everything is served by the game's own server. One exception: facecam asks a public STUN server for the player's own address, only after that player and another have both opted in; `RTC_STUN=none` turns it off ([docs/facecam.md](docs/facecam.md)).
- Everything is made in code or is openly licensed for redistribution and listed in [CREDITS.md](CREDITS.md).
