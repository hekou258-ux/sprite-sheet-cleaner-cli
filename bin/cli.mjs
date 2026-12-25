#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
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

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '-o' || token === '-h') {
      const key = token.slice(1);
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) {
        args[key] = true;
      } else {
        args[key] = next;
        i++;
      }
    } else if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) {
        args[key] = true;
      } else {
        args[key] = next;
        i++;
      }
    } else {
      args._.push(token);
    }
  }
  return args;
}

function usage() {
  console.log(`sprite-sheet-cleaner-cli — Zero-dependency 2D sprite sheet cleanup & engine export

Usage:
  sprite-sheet-cleaner strip-checkerboard <input.png> -o <output.png> [--tolerance 18] [--force]
  sprite-sheet-cleaner align-sheet <input.png> -o <output.png> [--cols N] [--padding 2] [--merge-gap 0] [--strip-bg] [--meta out.json]
  sprite-sheet-cleaner godot-tres <input.png> -o <output.tres> [--texture res://sheet.png] [--name walk] [--fps 10] [--cols N] [--padding 2] [--unity-meta unity.json]
  sprite-sheet-cleaner atlas-json <input.png> -o <output.json> [--image sheet.png] [--cols N] [--padding 2]

Need a visual browser editor with live animation preview & GIF/WebP export?
  https://spritesheetcutter.com/
`);
}

function resolveOut(args, fallback) {
  return args.o || args.out || args.output || fallback;
}

function getAligned(image, args) {
  const cols = args.cols ? Number(args.cols) : undefined;
  const padding = args.padding !== undefined ? Number(args.padding) : 2;
  const mergeGap = args['merge-gap'] !== undefined ? Number(args['merge-gap']) : 0;
  const boxes = detectSpriteComponents(image, { mergeGap });
  return alignSheetBottomCenter(image, { boxes, cols, padding });
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const [cmd, inputPath] = args._;
  if (!cmd || args.help || args.h || !inputPath) {
    usage();
    process.exit(cmd ? 0 : 1);
  }

  const raw = fs.readFileSync(inputPath);
  const image = decodePng(raw);

  if (cmd === 'strip-checkerboard') {
    const outPath = resolveOut(args, inputPath.replace(/\.png$/i, '.clean.png'));
    const res = stripCheckerboardEdgeIn(image, {
      tolerance: args.tolerance !== undefined ? Number(args.tolerance) : 18,
      force: Boolean(args.force),
    });
    fs.writeFileSync(outPath, encodePng(res.image));
    console.log(JSON.stringify({ outPath, detected: res.detection.detected, removedPixels: res.removedPixels }));
    return;
  }

  if (cmd === 'align-sheet') {
    const working = args['strip-bg'] ? stripCheckerboardEdgeIn(image).image : image;
    const aligned = getAligned(working, args);
    const outPath = resolveOut(args, inputPath.replace(/\.png$/i, '.aligned.png'));
    fs.writeFileSync(outPath, encodePng(aligned.image));
    if (args.meta) {
      fs.writeFileSync(args.meta, JSON.stringify({ meta: aligned.meta, frames: aligned.frames }, null, 2));
    }
    console.log(JSON.stringify({ outPath, ...aligned.meta }));
    return;
  }

  if (cmd === 'godot-tres') {
    const working = args['strip-bg'] ? stripCheckerboardEdgeIn(image).image : image;
    const aligned = getAligned(working, args);
    const outPath = resolveOut(args, inputPath.replace(/\.png$/i, '.tres'));
    const tres = buildGodotSpriteFramesTres({
      texturePath: args.texture || `res://${path.basename(inputPath)}`,
      animationName: args.name || 'walk',
      fps: args.fps !== undefined ? Number(args.fps) : 10,
      loop: args.loop !== 'false',
      cellW: aligned.meta.cellW,
      cellH: aligned.meta.cellH,
      frames: aligned.frames,
    });
    fs.writeFileSync(outPath, tres);
    if (args['unity-meta']) {
      fs.writeFileSync(
        args['unity-meta'],
        JSON.stringify(buildUnitySliceSummary({ ...aligned.meta, frames: aligned.frames }), null, 2),
      );
    }
    console.log(JSON.stringify({ outPath, frames: aligned.frames.length, cellW: aligned.meta.cellW, cellH: aligned.meta.cellH }));
    return;
  }

  if (cmd === 'atlas-json') {
    const working = args['strip-bg'] ? stripCheckerboardEdgeIn(image).image : image;
    const aligned = getAligned(working, args);
    const outPath = resolveOut(args, inputPath.replace(/\.png$/i, '.json'));
    const atlas = buildTexturePackerJson({
      imageName: args.image || path.basename(inputPath),
      sheetW: aligned.image.width,
      sheetH: aligned.image.height,
      frames: aligned.frames,
    });
    fs.writeFileSync(outPath, JSON.stringify(atlas, null, 2));
    console.log(JSON.stringify({ outPath, frames: aligned.frames.length }));
    return;
  }

  console.error(`Unknown command: ${cmd}`);
  usage();
  process.exit(1);
}

main();
