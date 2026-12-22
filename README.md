# CRAB STREET

3v3 street football in the browser. Cages, tricks, walls that are always in play, and Dave the butler in goal at both ends, so every goal is officially Dave's fault.

An original game. Not affiliated with, or based on assets from, any other football game.

## Ways to play

| Mode | Who controls what |
|---|---|
| **Solo** | You run the whole team against bots, switching player as you go. Or lock to one player. Four difficulties. |
| **Same screen** | Two people, two controllers, one shared camera. 1v1 with a team each, or together against the bots. Any mix of PlayStation pads, Xbox pads and keyboard. |
| **Online Crew (3v3)** | Up to six people, one player each. Bots fill the gaps. |
| **Online Duel (1v1)** | Two people, a whole team each. |
| **The Tour** | A solo career over three courts with bosses and rewards. |
| **Training** | Drills, then a free kickabout. |

Online has quick match, plus private rooms by four-letter code or link. Whoever starts a private room can lock it and remove people. The keepers are always the computer.

Facecam is an optional extra for online rooms: webcam and voice between players, off until you turn it on and each person accepts. It connects players directly, so they can see each other's IP address. Details in [docs/facecam.md](docs/facecam.md).

## Run it

Needs Node.js 20.11 or newer.

```sh
npm ci
npm run build
npm start        # http://127.0.0.1:8080
```

There are no keys, accounts or databases. To let other people in, put it behind HTTPS with a reverse proxy or tunnel: see [docs/hosting.md](docs/hosting.md).

## Controls

| | Xbox | PlayStation | Keyboard |
|---|---|---|---|
| Move | Left stick | Left stick | WASD |
| Pass / shove | A | Cross | J |
| Shoot (hold for power) / tackle | X | Square | K |
| Lob / slide | B | Circle | L |
| FULL SEND when the meter is full | Y | Triangle | I |
| Switch player (call for it, if you play as one) | LB | L1 | Q |
| Use power-up | RB | R1 | U |
| Sprint | RT | R2 | Left Shift |
| Close control / jockey | LT | L2 | Space |
| Skill moves | Flick right stick | Flick right stick | O + direction |
| Step-over | R3 | R3 | V |
| Emotes | D-pad | D-pad | 1 to 4 |
| Pause | Menu | Options | Esc (Backspace on the second layout) |

Everything can be rebound. A second keyboard layout uses the arrows and the right-hand keys. Phones get a touch layout in landscape.

**Skill moves** depend on the flick direction relative to where you face, and on whether you hold sprint or close control:

| Flick | On its own | Sprinting | Close control |
|---|---|---|---|
| Forward | Panna | Rainbow Flick | Sombrero |
| Back | Drag Back | Roulette | Hocus Pocus |
| Side | Ball Roll | Elastico | La Croqueta |
| None | Step-over | Heel Chop | Around the World |

Start a shot and press pass for a fake.

## How it is built

- `shared/sim`: the match, as a pure 60 Hz simulation with no randomness of its own. Every mode uses it.
- `server`: static files, rooms and the authoritative matches. `client/net` predicts locally and eases in corrections.
- `client/render`, `client/courts`, `client/chars`, `client/audio`, `client/ui`, `client/game`: three.js renderer, courts, characters, synthesised sound, menus, and the runtime that ties them together.
- `tools/bake`: builds the characters (a CC0 human base mesh, our own clothes and hair) into `public/chars/pack.bin`. `node tools/bake.mjs` rebuilds it.

[DESIGN.md](DESIGN.md) has the design, the architecture and the module map.

```sh
npm run typecheck
npm test
```

The browser tools need Chrome or Chromium; set `CHROME` to its path if it is not found. `node tools/flow.mjs` plays the game from the menus and checks what happens: `solo`, `keyboard`, `duel` and more.

`node tools/clip.mjs` films a clip. It also needs ffmpeg, which is not installed with the rest because of its size: use your own (on the path, or in `FFMPEG`), or run `npm install --no-save ffmpeg-static`.

## Licence

Code and content are under the [MIT licence](LICENSE). Fonts and libraries keep their own: see [CREDITS.md](CREDITS.md).
