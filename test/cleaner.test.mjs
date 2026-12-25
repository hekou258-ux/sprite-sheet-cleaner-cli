import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decodePng,
  encodePng,
  stripCheckerboardEdgeIn,
  detectSpriteComponents,
  alignSheetBottomCenter,
  buildGodotSpriteFramesTres,
  buildTexturePackerJson,
  buildUnitySliceSummary,
} from '../src/index.mjs';

function makeImage(w, h) {
  return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
}

function setPx(img, x, y, r, g, b, a = 255) {
  const i = (y * img.width + x) * 4;
  img.data[i] = r;
  img.data[i + 1] = g;
  img.data[i + 2] = b;
  img.data[i + 3] = a;
}

function getAlpha(img, x, y) {
  return img.data[(y * img.width + x) * 4 + 3];
}

test('PNG encode/decode round-trip preserves RGBA pixels', () => {
  const img = makeImage(8, 8);
  setPx(img, 0, 0, 255, 0, 0, 255);
  setPx(img, 3, 4, 12, 180, 240, 128);
  setPx(img, 7, 7, 255, 255, 255, 0);

  const buf = encodePng(img);
  const decoded = decodePng(buf);
  assert.equal(decoded.width, 8);
  assert.equal(decoded.height, 8);
  assert.deepEqual([...decoded.data], [...img.data]);
});

test('edge-in flood fill removes baked checkerboard while keeping interior white eyes', () => {
  const w = 32;
  const h = 32;
  const img = makeImage(w, h);
  // Paint 4x4 fake checkerboard (#FFFFFF / #C8C8C8)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dark = ((x >> 2) + (y >> 2)) % 2 === 1;
      const v = dark ? 200 : 255;
      setPx(img, x, y, v, v, v, 255);
    }
  }
  // Draw an enclosed dark-outlined sprite with pure white eyes inside
  for (let y = 8; y <= 23; y++) {
    for (let x = 8; x <= 23; x++) {
      const onOutline = x === 8 || x === 23 || y === 8 || y === 23;
      if (onOutline) setPx(img, x, y, 25, 30, 50, 255);
      else setPx(img, x, y, 40, 120, 210, 255);
    }
  }
  // Pure white eye pixels inside the sprite
  setPx(img, 12, 13, 255, 255, 255, 255);
  setPx(img, 13, 13, 255, 255, 255, 255);

  const res = stripCheckerboardEdgeIn(img);
  assert.equal(res.detection.detected, true);
  assert.ok(res.removedPixels > 600);
  // Perimeter checkerboard pixels are now transparent
  assert.equal(getAlpha(res.image, 0, 0), 0);
  assert.equal(getAlpha(res.image, 5, 1), 0);
  // Interior white eye pixels stay completely opaque
  assert.equal(getAlpha(res.image, 12, 13), 255);
  assert.equal(getAlpha(res.image, 13, 13), 255);
});

test('connected-component split + bottom-center alignment eliminates vertical foot jitter', () => {
  const img = makeImage(64, 32);
  // Sprite 1: taller (10x16), feet at y=22
  for (let y = 7; y <= 22; y++) {
    for (let x = 4; x <= 13; x++) setPx(img, x, y, 200, 60, 60, 255);
  }
  // Sprite 2: shorter (8x12), shifted up, feet at y=16
  for (let y = 5; y <= 16; y++) {
    for (let x = 30; x <= 37; x++) setPx(img, x, y, 60, 200, 60, 255);
  }

  const boxes = detectSpriteComponents(img);
  assert.equal(boxes.length, 2);
  const aligned = alignSheetBottomCenter(img, { boxes, padding: 2 });
  assert.equal(aligned.meta.cellW, 14);
  assert.equal(aligned.meta.cellH, 20);
  // Both frames share the exact same foot baseline Y inside the output sheet
  assert.equal(aligned.frames[0].footBaselineY, aligned.frames[1].footBaselineY);
  const footY = aligned.frames[0].footBaselineY;
  assert.equal(getAlpha(aligned.image, Math.floor(aligned.meta.cellW / 2), footY), 255);
  assert.equal(getAlpha(aligned.image, aligned.meta.cellW + Math.floor(aligned.meta.cellW / 2), footY), 255);
});

test('exporters generate valid Godot 4 .tres, TexturePacker JSON, and Unity metadata', () => {
  const frames = [
    { name: 'frame_000.png', x: 0, y: 0, w: 32, h: 32 },
    { name: 'frame_001.png', x: 32, y: 0, w: 32, h: 32 },
  ];
  const tres = buildGodotSpriteFramesTres({
    texturePath: 'res://hero.png',
    animationName: 'run',
    fps: 12,
    cellW: 32,
    cellH: 32,
    frames,
  });
  assert.match(tres, /\[gd_resource type="SpriteFrames" load_steps=4 format=3\]/);
  assert.match(tres, /region = Rect2\(32, 0, 32, 32\)/);
  assert.match(tres, /"name": &"run"/);

  const tp = buildTexturePackerJson({ imageName: 'hero.png', sheetW: 64, sheetH: 32, frames });
  assert.equal(tp.frames['frame_000.png'].pivot.x, 0.5);
  assert.equal(tp.frames['frame_000.png'].pivot.y, 1.0);
  assert.equal(tp.meta.size.w, 64);

  const unity = buildUnitySliceSummary({ cellW: 32, cellH: 32, cols: 2, rows: 1, padding: 2, frames });
  assert.equal(unity.pivot, 'BottomCenter');
  assert.equal(unity.sprites.length, 2);
});
