/**
 * Determine whether a pixel is a neutral grey/white tone typical of baked checkerboards.
 */
export function isNeutralCheckerTone(r, g, b, { minLuminance = 155, maxChroma = 22 } = {}) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const chroma = max - min;
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  return luma >= minLuminance && chroma <= maxChroma;
}

/**
 * Sample the image perimeter to detect whether a baked grey/white checkerboard pattern exists.
 * Returns { detected, clusters, borderRatio }.
 */
export function detectCheckerboard(image, opts = {}) {
  const { width, height, data } = image;
  const options = {
    minLuminance: opts.minLuminance ?? 155,
    maxChroma: opts.maxChroma ?? 22,
    clusterStep: opts.clusterStep ?? 12,
    minLumaSpread: opts.minLumaSpread ?? 16,
  };

  let total = 0;
  let neutralCount = 0;
  const buckets = new Map();

  const sample = (x, y) => {
    const i = (y * width + x) * 4;
    if (data[i + 3] < 16) return;
    total++;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    if (!isNeutralCheckerTone(r, g, b, options)) return;
    neutralCount++;
    const luma = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    const key = Math.floor(luma / options.clusterStep) * options.clusterStep;
    buckets.set(key, (buckets.get(key) ?? 0) + 1);
  };

  for (let x = 0; x < width; x++) {
    sample(x, 0);
    if (height > 1) sample(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    sample(0, y);
    if (width > 1) sample(width - 1, y);
  }

  const significant = [...buckets.entries()]
    .filter(([, count]) => count >= Math.max(2, Math.floor(total * 0.08)))
    .map(([luma]) => luma)
    .sort((a, b) => a - b);

  const lumaSpread = significant.length >= 2 ? significant[significant.length - 1] - significant[0] : 0;
  const borderRatio = total > 0 ? neutralCount / total : 0;
  return {
    detected: borderRatio >= 0.4 && lumaSpread >= options.minLumaSpread,
    clusters: significant,
    borderRatio: Number(borderRatio.toFixed(3)),
  };
}

/**
 * Strip a baked neutral grey/white checkerboard background using edge-in flood fill.
 * Because filling starts strictly from the image perimeter and only traverses neutral
 * background tones, enclosed white sprite features (eyes, teeth, specular highlights) stay intact.
 */
export function stripCheckerboardEdgeIn(image, opts = {}) {
  const { width, height, data } = image;
  const out = new Uint8ClampedArray(data);
  const visited = new Uint8Array(width * height);
  const minLuminance = opts.minLuminance ?? 155;
  const maxChroma = opts.maxChroma ?? 22;
  const tolerance = opts.tolerance ?? 18;
  const minLumaSpread = opts.minLumaSpread ?? 16;

  // Build seed palette from border neutral pixels.
  const borderLumas = [];
  const checkBorder = (x, y) => {
    const i = (y * width + x) * 4;
    if (out[i + 3] < 16) return;
    const r = out[i];
    const g = out[i + 1];
    const b = out[i + 2];
    if (isNeutralCheckerTone(r, g, b, { minLuminance, maxChroma })) {
      borderLumas.push(0.299 * r + 0.587 * g + 0.114 * b);
    }
  };
  for (let x = 0; x < width; x++) {
    checkBorder(x, 0);
    if (height > 1) checkBorder(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    checkBorder(0, y);
    if (width > 1) checkBorder(width - 1, y);
  }

  const detection = detectCheckerboard(image, { minLuminance, maxChroma, minLumaSpread });
  if (!opts.force && !detection.detected) {
    return { image: { width, height, data: out }, removedPixels: 0, detection };
  }

  const matchBg = (idx) => {
    const a = out[idx + 3];
    if (a < 16) return true;
    const r = out[idx];
    const g = out[idx + 1];
    const b = out[idx + 2];
    if (!isNeutralCheckerTone(r, g, b, { minLuminance, maxChroma })) return false;
    if (detection.clusters.length === 0) return true;
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    return detection.clusters.some((c) => Math.abs(luma - (c + 6)) <= tolerance + 6);
  };

  const stack = [];
  const pushIfBg = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const p = y * width + x;
    if (visited[p]) return;
    const i = p * 4;
    if (!matchBg(i)) return;
    visited[p] = 1;
    stack.push(p);
  };

  for (let x = 0; x < width; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    pushIfBg(0, y);
    pushIfBg(width - 1, y);
  }

  let removedPixels = 0;
  while (stack.length > 0) {
    const p = stack.pop();
    const x = p % width;
    const y = (p - x) / width;
    const i = p * 4;
    if (out[i + 3] > 0) {
      out[i] = 0;
      out[i + 1] = 0;
      out[i + 2] = 0;
      out[i + 3] = 0;
      removedPixels++;
    }
    pushIfBg(x - 1, y);
    pushIfBg(x + 1, y);
    pushIfBg(x, y - 1);
    pushIfBg(x, y + 1);
  }

  return { image: { width, height, data: out }, removedPixels, detection };
}
