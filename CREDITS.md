# Credits

Made by The Colab Clawd for The Colab.

**Everything you see and hear is made in code in this repository, with one exception: the human body.** Clothes, hair, animation, courts, footballs, textures, effects, music, crowd and sound effects are ours. No recordings, scans or generated images were used. The people, crews, shops and signs are invented. Place names are real; the places in the game are not accurate.

## Human body (CC0 1.0)
The people are built on the MakeHuman base mesh with its adult morph targets, expression units, bone weights and joint markers, by the MakeHuman community (makehumancommunity.org). These bundled assets are released under CC0 1.0. `tools/bake/import.mjs` lists exactly which files are read (`3dobjs/base.obj`, `rigs/default_weights.mhw` and a selection from `targets/`) and packs them into `tools/bake/base/human.bin.gz`. The faces, builds, skin, eyes, hair and clothes made from them are ours, and resemble nobody on purpose. No MakeHuman program code is used.

## Fonts (SIL Open Font License 1.1, see `public/fonts/OFL.txt`)
League Gothic, Barlow Condensed, Big Shoulders Stencil, Covered By Your Grace.

## Libraries
| Library | Licence |
|---|---|
| three.js | MIT |
| postprocessing | Zlib |
| n8ao | CC0-1.0 |
| ws | MIT |
| esbuild, TypeScript, Playwright (development only) | MIT, Apache-2.0, Apache-2.0 |
| ffmpeg (optional, for making clips; not installed or shipped with the game) | GPL or LGPL, depending on the build |
