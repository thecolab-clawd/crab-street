# Baking people

`node tools/bake.mjs` builds `public/chars/pack.bin`: one human body, everything it can wear or grow, Clawd, and one spectator. It needs nothing outside this repository.

```
node tools/bake.mjs                  everything (a few minutes)
node tools/bake.mjs top hair-afro    only parts whose names start like this, then repack
node tools/bake.mjs -                repack from the cache
PACK_OUT=.tmp/chars/pack.bin node tools/bake.mjs ...     write somewhere else while trying things
node tools/charview/shoot.mjs <sheet> [args]             look at the result; sheets are listed in tools/charview/sheets*.mjs
node tools/charview/lint.mjs --clips=jog,shoot,header    measure feet, contacts and joints in motion
```

`PACK_OUT` and `BAKE_DIR` (the cache, normally `.tmp/chars/parts/`) let two people work side by side. Budgets for a dressed person: 45k / 14k / 5k triangles for the three levels, pack under 6 MB compressed. `assemble.ts` holds a look that piles everything on to the same numbers by taking plainer versions of its least looked-at parts.

## The body

`base/human.bin.gz` holds the MakeHuman base mesh, adult morph targets, bone weights and joint markers, all CC0 1.0 (see `CREDITS.md`). It was written by `import.mjs`:

```
node tools/bake/import.mjs <checkout of makehuman>/makehuman/data
```

The script stops if a file does not itself say it is CC0. It uses our own readers; MakeHuman's program code is AGPL and none of it is here. Keep it that way.

| File | What it does |
|---|---|
| `person.ts` | reads the base, applies recipes of targets, maps source bones to ours |
| `builds.ts` | the five builds for each sex, and the 16 faces. Change people here |
| `part_human.ts` | the shared mesh, expressions, morphs, levels of detail |
| `groom.ts`, `part_hair.ts` | hair and beards: shells, ribbons and tubes |
| `tailor.ts` | measurements of the body, patterns for shirts and legwear, weights |
| `part_kit.ts`, `part_tails.ts` | the clothes |
| `refit.ts`, `part_shoes.ts`, `part_gear*.ts` | shoes and headgear, made on simple lasts (`body.ts`, `head.ts`) and moved to the real body |
| `part_crowd.ts` | fifteen spectators, assembled by the game itself from the pack just written, cut down to two levels and sixteen bones; baked last (`node tools/bake.mjs crowd` after changing a body or a garment they wear) |
| `garment.ts`, `sheet.ts`, `sim.ts` | cloth tools: cutting, draping, thickness, bands, patches, cords, buttons |

Everything is modelled once, on the reference body: athletic, male, 1.81 m, in the source's own pose with the arms about 50 degrees down and the feet apart. Other builds are morphs. At run time `client/chars/assemble.ts` carries each vertex of a garment along with the eight nearest skin vertices, so a garment fitted to the reference fits all ten bodies. Hats, glasses and hair follow only the head.

## Measurements of the reference body

Metres. x is to the person's left, y up, z forward. The body is symmetrical, so use `abs(x)`.

| Place | x, y, z |
|---|---|
| Crown | 0, 1.812 |
| Eye (radius 0.0159) | 0.0318, 1.6946, 0.1336 |
| Nose tip, lips, chin | y 1.651, 1.617, 1.567 |
| Collar line, front and back | y 1.45, 1.514; half width 0.082 |
| Shoulder, elbow, wrist joints | 0.212, 1.442, 0.019; 0.388, 1.242, 0.018; 0.527, 1.109, 0.217 |
| Upper arm, forearm | 0.266, 0.277 long |
| Waist, hip joint, crotch | y 1.03; 0.111, 0.974; y 0.895 |
| Knee, ankle, toe joints | 0.150, 0.534, 0.028; 0.203, 0.075, 0.013; 0.209, 0.022, 0.155 |
| Present kit | jersey hem 0.93, shorts waist 0.985 to hem 0.632, knee sock top 0.466 |

`tailor.ts` turns these into coordinates that follow the limbs: `armA(x, y)` is metres down the arm from the shoulder, `armU` across it, `legC(y)` the middle of a leg, `foreS` (in `part_gear2.ts`) the share of the forearm from elbow to wrist. `flesh`, `bust` and `legsOnly` are signed distances to the body, to the body without head and forearms, and to the legs.

## How a garment gets fitted

1. **Pattern.** A shape is described as a distance field round the body (`shirt`, `legwear`, or `skintight` for things with no slack). `skin()` turns it into a sheet and `cut()` trims it at the edges, each of which is a function that is zero on the line: `hem`, `sleeve`, `neck`, `waist`, `end`.
2. **Drape.** `drape()` in `sim.ts` lets the sheet fall on the body. `Ease` says how much longer (`along`) and wider (`round`) the cloth is than the pattern, and how stiff (`bend`). More ease means more folds.
3. **Finish.** `press()` flattens the last few centimetres at every edge, then `bit()` gives the sheet thickness and materials. A garment is one sheet from edge to edge: collars, cuffs, hems, stripes and zips are `lines` cut into it, never strips laid on top, because two layers that nearly touch cross when they are simplified or an arm moves. `patch`, `cord` and `button` still sew small things on.
4. **Weights.** `borrow()` averages the skin weights nearby and `steady()` evens them out over the whole cloth. A shirt hangs from ribs and pelvis below the armpit, goes with the skin over the shoulder, and rests on the lap in front so a lifted thigh takes the hem with it.
5. **Hiding skin.** `hides: { reach, edge, also }` drops skin the garment covers. `edge` keeps a rim near openings; `also` names skin that is certainly covered. Skin under the seat is never shipped at all (`hiddenTrunk` in `part_human.ts`).

What still crosses in motion is settled by depth, not shape: `VERT_UNDER` in `client/chars/material.ts` pushes covered skin back a little. To put a layer under another, return 1 as the second value of its `tint` (see `under` in `part_kit.ts`).

## Adding one

```ts
top('polo', { ...BOX, off: 0.01, hem: 0.93, neck: { w: 0.08, f: 1.46, b: 1.514 }, sleeve: { end: 0.18, r: [0, 0.08, 0.2, 0.074] } },
  { along: 1.02, round: 1.03 }, { neck: 0.02, cuff: 0.02 });
```

1. Add the part as `top-`, `bottom-`, `sock-`, `shoe-`, `hat-`, `neck-`, `wrist-`, `glasses-` or `mask-` plus its catalogue id, in a file that `part_all.ts` imports.
2. Add the id to `shared/content/cosmetics.ts` if it is new. Never remove an id: old saves use them.
3. If it has no model of its own yet, name a stand-in in `FALL` in `client/chars/wear.ts`. Everything in the catalogue has one now, except the shaved-line cut, which is the buzz fade with a line drawn by the shader.
4. Give it a cloth in the `fab` table in `client/chars/material.ts`.
5. Bake it and look at it on `mele`, `zeke`, `sol` and `shane`, standing, in `film sprint:30-39+3` and in `jockey:20-44+8`.

## Coordinates on the surface

There are no UV sheets for clothes. `rest` keeps where each vertex was on the pattern before it was draped, and the shader draws on that:

- weave, ribs and stitching use `clothUV`: round the limb and along it, in metres
- jersey patterns, crest and numbers use the pattern position itself (`patterned`, `printed`): x across, y up, front and back told apart by the sign of z
- `paint` is x distance to an edge (0 to 1 is 62 mm), y distance to a seam (31 mm), z layer. A part without seams must return `[1, 0]` from `tint`, or it is drawn as one long seam

Skin uses the position on the reference body too, so brows, lips, beard shadow and tattoos stay put on every face. The hairline and beard zones are written twice, in `client/chars/skin.ts` and in `groom.ts` and `part_hair.ts`. Change both.
