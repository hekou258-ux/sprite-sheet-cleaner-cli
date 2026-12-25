/**
 * Detect connected sprite islands on a transparent RGBA image using 4-way flood fill.
 * Returns bounding boxes sorted top-to-bottom by row band, then left-to-right.
 */
export function detectSpriteComponents(image, opts = {}) {
  const { width, height, data } = image;
  const alphaThreshold = opts.alphaThreshold ?? 16;
  const minArea = opts.minArea ?? 16;
  const mergeGap = opts.mergeGap ?? 0;

  const visited = new Uint8Array(width * height);
  const rawBoxes = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const start = y * width + x;
      if (visited[start] || data[start * 4 + 3] < alphaThreshold) continue;

      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let area = 0;
      const stack = [start];
      visited[start] = 1;

      while (stack.length > 0) {
        const p = stack.pop();
        const px = p % width;
        const py = (p - px) / width;
        area++;
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;

        const neighbors = [
          [px - 1, py],
          [px + 1, py],
          [px, py - 1],
          [px, py + 1],
        ];
        for (const [nx, ny] of neighbors) {
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const np = ny * width + nx;
          if (visited[np] || data[np * 4 + 3] < alphaThreshold) continue;
          visited[np] = 1;
          stack.push(np);
        }
      }

      if (area >= minArea) {
        rawBoxes.push({ x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1, area });
      }
    }
  }

  let boxes = rawBoxes;
  if (mergeGap > 0) {
    boxes = mergeNearbyBoxes(rawBoxes, mergeGap);
  }

  // Group into row bands by vertical overlap / median height, then sort left-to-right.
  boxes.sort((a, b) => a.y - b.y || a.x - b.x);
  const rows = [];
  for (const box of boxes) {
    const centerY = box.y + box.h / 2;
    const row = rows.find((r) => centerY >= r.minY && centerY <= r.maxY);
    if (row) {
      row.items.push(box);
      row.minY = Math.min(row.minY, box.y);
      row.maxY = Math.max(row.maxY, box.y + box.h);
    } else {
      rows.push({ minY: box.y, maxY: box.y + box.h, items: [box] });
    }
  }
  const ordered = [];
  for (const row of rows) {
    row.items.sort((a, b) => a.x - b.x);
    ordered.push(...row.items);
  }
  return ordered.map((b, index) => ({ index, ...b }));
}

function mergeNearbyBoxes(boxes, gap) {
  const list = boxes.map((b) => ({ ...b }));
  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        const overlapX = a.x - gap <= b.x + b.w && b.x - gap <= a.x + a.w;
        const overlapY = a.y - gap <= b.y + b.h && b.y - gap <= a.y + a.h;
        if (overlapX && overlapY) {
          const minX = Math.min(a.x, b.x);
          const minY = Math.min(a.y, b.y);
          const maxX = Math.max(a.x + a.w, b.x + b.w);
          const maxY = Math.max(a.y + a.h, b.y + b.h);
          list[i] = { x: minX, y: minY, w: maxX - minX, h: maxY - minY, area: a.area + b.area };
          list.splice(j, 1);
          merged = true;
          break;
        }
      }
      if (merged) break;
    }
  }
  return list;
}

/**
 * Repack irregular sprite frames into a uniform grid anchored to Bottom-Center.
 * Every frame's lowest opaque pixel lands on the exact same cell baseline to prevent foot sliding.
 */
export function alignSheetBottomCenter(image, opts = {}) {
  const padding = opts.padding ?? 2;
  const boxes = opts.boxes ?? detectSpriteComponents(image, opts);
  if (boxes.length === 0) {
    throw new Error('No sprite components detected');
  }

  const maxW = Math.max(...boxes.map((b) => b.w));
  const maxH = Math.max(...boxes.map((b) => b.h));
  const cellW = opts.cellW ?? maxW + padding * 2;
  const cellH = opts.cellH ?? maxH + padding * 2;
  const cols = opts.cols ?? boxes.length;
  const rows = Math.ceil(boxes.length / cols);
  const outW = cols * cellW;
  const outH = rows * cellH;
  const outData = new Uint8ClampedArray(outW * outH * 4);
  const frames = [];

  boxes.forEach((box, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const cellX = col * cellW;
    const cellY = row * cellH;
    // Bottom-Center alignment: center horizontally, lock bottom edge to cell bottom - padding.
    const dstX0 = cellX + Math.floor((cellW - box.w) / 2);
    const dstY0 = cellY + cellH - padding - box.h;

    for (let sy = 0; sy < box.h; sy++) {
      const srcRow = ((box.y + sy) * image.width + box.x) * 4;
      const dstRow = ((dstY0 + sy) * outW + dstX0) * 4;
      outData.set(image.data.subarray(srcRow, srcRow + box.w * 4), dstRow);
    }

    frames.push({
      name: `frame_${String(idx).padStart(3, '0')}.png`,
      index: idx,
      col,
      row,
      x: cellX,
      y: cellY,
      w: cellW,
      h: cellH,
      trimmed: { x: dstX0 - cellX, y: dstY0 - cellY, w: box.w, h: box.h },
      footBaselineY: cellY + cellH - padding - 1,
    });
  });

  return {
    image: { width: outW, height: outH, data: outData },
    meta: { cellW, cellH, cols, rows, padding, frameCount: frames.length, anchor: 'bottom-center' },
    frames,
  };
}
