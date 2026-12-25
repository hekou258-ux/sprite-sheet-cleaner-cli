# sprite-sheet-cleaner-cli

Zero-dependency Node.js (20+) CLI and library for cleaning AI-generated or uneven 2D sprite sheets and exporting engine-ready animation metadata:

- **Edge-in flood-fill checkerboard removal** — strips baked grey/white fake transparency checkerboards connected to the image perimeter while preserving interior white details (eyes, teeth, specular highlights).
- **Connected-component auto-splitter & Bottom-Center foot-baseline aligner** — detects irregular sprite islands, packs them into a uniform grid, and locks every frame's lowest opaque pixel onto one shared baseline to eliminate walk-cycle foot sliding.
- **Engine exporters** — outputs Godot 4 `SpriteFrames .tres`, TexturePacker JSON Hash (Phaser 3 / PixiJS), and Unity Sprite Editor (Multiple mode) slice summaries.
- **Pure JS, zero npm dependencies** — includes a built-in 8-bit RGB/RGBA PNG decoder/encoder powered only by `node:zlib`.

## Prefer a visual browser editor with live animation preview?

If you'd rather inspect bounding boxes visually, tweak checkerboard tolerance live, preview frame pacing, or export bidirectional GIF/WebP loops without installing Node, try the free browser tool **[Sprite Sheet Cutter](https://spritesheetcutter.com/)** (local Canvas/IndexedDB processing, zero uploads for slicing/cleanup/export):

- [How to remove a baked fake checkerboard from a sprite sheet](https://spritesheetcutter.com/how-to-remove-checkerboard-from-sprite-sheet)
- [How to fix sprite foot sliding in Godot, Unity & Phaser](https://spritesheetcutter.com/how-to-fix-sprite-foot-sliding)
- [Compare browser sprite sheet tools](https://spritesheetcutter.com/compare)

## CLI Usage

Requires Node.js 20+. No `npm install` needed.

```bash
# 1. Strip a baked grey/white checkerboard without eating interior white eyes
node bin/cli.mjs strip-checkerboard sheet.png -o sheet-clean.png --tolerance 18

# 2. Split irregular sprite islands and repack onto a Bottom-Center uniform grid
node bin/cli.mjs align-sheet sheet-clean.png -o sheet-aligned.png --cols 4 --padding 2 --meta sheet-meta.json

# 3. Export a Godot 4 SpriteFrames .tres resource (plus optional Unity slice JSON)
node bin/cli.mjs godot-tres sheet-aligned.png -o walk.tres --texture res://sheet-aligned.png --name walk --fps 10 --unity-meta unity.json

# 4. Export TexturePacker JSON Hash for Phaser 3 / PixiJS
node bin/cli.mjs atlas-json sheet-aligned.png -o sheet.json --image sheet-aligned.png
```

## Library Usage

```js
import fs from 'node:fs';
import {
  decodePng,
  encodePng,
  stripCheckerboardEdgeIn,
  alignSheetBottomCenter,
  buildGodotSpriteFramesTres,
} from './src/index.mjs';

const img = decodePng(fs.readFileSync('sheet.png'));
const { image: clean } = stripCheckerboardEdgeIn(img);
const aligned = alignSheetBottomCenter(clean, { cols: 4, padding: 2 });
fs.writeFileSync('sheet-aligned.png', encodePng(aligned.image));
fs.writeFileSync('walk.tres', buildGodotSpriteFramesTres({
  texturePath: 'res://sheet-aligned.png',
  animationName: 'walk',
  fps: 10,
  cellW: aligned.meta.cellW,
  cellH: aligned.meta.cellH,
  frames: aligned.frames,
}));
```

## How Edge-In Flood Fill Works

Global color-keying removes *every* pixel matching light grey or white — which punches holes in character eyes, shields, or spell highlights. Edge-in flood fill instead:

1. Samples the 4 image borders for alternating neutral (low-chroma, high-luminance) tone clusters.
2. Seeds a 4-way flood fill strictly from border pixels matching those background clusters.
3. Clears only perimeter-connected background regions, leaving enclosed sprite whites untouched.

## Tests

```bash
npm test
```

## License

MIT
