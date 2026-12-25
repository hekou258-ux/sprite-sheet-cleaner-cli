/**
 * Export a Godot 4 SpriteFrames `.tres` resource string referencing a uniform sprite sheet PNG.
 */
export function buildGodotSpriteFramesTres({
  texturePath = 'res://spritesheet.png',
  animationName = 'walk',
  fps = 10,
  loop = true,
  cellW,
  cellH,
  frames,
}) {
  if (!cellW || !cellH || !frames?.length) {
    throw new Error('cellW, cellH, and non-empty frames are required for Godot .tres export');
  }
  const loadSteps = frames.length + 2;
  const lines = [
    `[gd_resource type="SpriteFrames" load_steps=${loadSteps} format=3]`,
    '',
    `[ext_resource type="Texture2D" path="${texturePath}" id="1_sheet"]`,
    '',
  ];

  frames.forEach((f, idx) => {
    const x = f.x ?? 0;
    const y = f.y ?? 0;
    const w = f.w ?? cellW;
    const h = f.h ?? cellH;
    lines.push(`[sub_resource type="AtlasTexture" id="AtlasTexture_${idx}"]`);
    lines.push('atlas = ExtResource("1_sheet")');
    lines.push(`region = Rect2(${x}, ${y}, ${w}, ${h})`);
    lines.push('');
  });

  lines.push('[resource]');
  lines.push('animations = [{');
  lines.push('"frames": [');
  frames.forEach((_, idx) => {
    const comma = idx < frames.length - 1 ? ',' : '';
    lines.push(`{"duration": 1.0, "texture": SubResource("AtlasTexture_${idx}")}${comma}`);
  });
  lines.push('],');
  lines.push(`"loop": ${loop ? 'true' : 'false'},`);
  lines.push(`"name": &"${animationName}",`);
  lines.push(`"speed": ${Number(fps).toFixed(1)}`);
  lines.push('}]');
  lines.push('');
  return lines.join('\n');
}

/**
 * Export a TexturePacker JSON Hash atlas compatible with Phaser 3, PixiJS, and Godot plugins.
 */
export function buildTexturePackerJson({
  imageName = 'spritesheet.png',
  sheetW,
  sheetH,
  frames,
  pivot = { x: 0.5, y: 1.0 },
}) {
  const frameMap = {};
  for (const f of frames) {
    frameMap[f.name] = {
      frame: { x: f.x, y: f.y, w: f.w, h: f.h },
      rotated: false,
      trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: f.w, h: f.h },
      sourceSize: { w: f.w, h: f.h },
      pivot,
    };
  }
  return {
    frames: frameMap,
    meta: {
      app: 'sprite-sheet-cleaner-cli (https://spritesheetcutter.com/)',
      version: '1.0',
      image: imageName,
      format: 'RGBA8888',
      size: { w: sheetW, h: sheetH },
      scale: '1',
    },
  };
}

/**
 * Export Unity Sprite Editor (Multiple mode) grid slicing summary JSON.
 */
export function buildUnitySliceSummary({ cellW, cellH, cols, rows, padding = 0, frames }) {
  return {
    spriteMode: 'Multiple',
    sliceType: 'GridByCellSize',
    pixelSize: { x: cellW, y: cellH },
    pivot: 'BottomCenter',
    pivotNormalized: { x: 0.5, y: 0.0 },
    padding: { x: padding, y: padding },
    columns: cols,
    rows,
    sprites: frames.map((f) => ({
      name: f.name.replace(/\.png$/i, ''),
      rect: { x: f.x, y: f.y, width: f.w, height: f.h },
    })),
  };
}
