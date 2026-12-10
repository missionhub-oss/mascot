import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../', import.meta.url));
const pets = join(repo, 'characters/missionhub-chan/pets');
const [sourceDir = join(repo, '.pet-build'), outputDir = join(pets, 'endfield')] =
  process.argv.slice(2).map((path) => resolve(path));
const ffmpeg = process.env.FFMPEG ?? 'ffmpeg';
const ffprobe = process.env.FFPROBE ?? 'ffprobe';
const cell = 256;
const columns = 5;
const rows = 4;
const baseline = 250;
const maxSpriteSize = 246;
const frameBytes = cell * cell * 4;

function run(program, args, input) {
  return execFileSync(program, args, { input, maxBuffer: 32 * 1024 * 1024 });
}

function convert(args, input) {
  return run(ffmpeg, ['-hide_banner', '-v', 'error', '-nostdin', '-y', ...args], input);
}

function probe(path) {
  const result = run(ffprobe, ['-v', 'error', '-select_streams', 'v:0', '-show_streams', '-of', 'json', path]);
  const [stream] = JSON.parse(result).streams;
  assert.ok(stream, `No video stream in ${path}`);
  return stream;
}

function decode(path, allFrames = false) {
  return convert([
    '-i', path, ...(allFrames ? [] : ['-frames:v', '1']),
    '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1',
  ]);
}

function rawInput(width, height, fps = 25) {
  return ['-f', 'rawvideo', '-pixel_format', 'rgba', '-video_size', `${width}x${height}`,
    '-framerate', String(fps), '-i', 'pipe:0'];
}

function matteGreen(rgba) {
  const alpha = new Uint8Array(rgba.length / 4);
  for (let i = 0; i < alpha.length; i++) {
    const offset = i * 4;
    const limit = Math.max(rgba[offset], rgba[offset + 2]);
    const excess = rgba[offset + 1] - limit;
    const t = Math.max(0, Math.min(1, (224 - excess) / (224 - 14)));
    alpha[i] = Math.round(255 * t * t * (3 - 2 * t));
    rgba[offset + 1] = Math.min(rgba[offset + 1], limit);
  }
  return alpha;
}

function removeSpecks(alpha, width, height) {
  const seen = new Uint8Array(alpha.length);
  const component = new Int32Array(alpha.length);
  for (let start = 0; start < alpha.length; start++) {
    if (!alpha[start] || seen[start]) continue;
    let size = 1;
    let solid = 0;
    component[0] = start;
    seen[start] = 1;
    for (let i = 0; i < size; i++) {
      const pixel = component[i];
      solid += alpha[pixel] >= 96 ? 1 : 0;
      const x = pixel % width;
      const y = Math.floor(pixel / width);
      for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) {
          const neighbor = ny * width + nx;
          if (!alpha[neighbor] || seen[neighbor]) continue;
          seen[neighbor] = 1;
          component[size++] = neighbor;
        }
      }
    }
    if (size >= 12 && solid >= 4) continue;
    for (let i = 0; i < size; i++) alpha[component[i]] = 0;
  }
}

function widestGap(occupied, start, end, center) {
  let bestWidth = 0;
  let bestCut;
  for (let x = start; x <= end;) {
    if (occupied[x]) {
      x++;
      continue;
    }
    const first = x;
    while (x <= end && !occupied[x]) x++;
    const gapWidth = x - first;
    const cut = first + Math.floor(gapWidth / 2);
    if (gapWidth < bestWidth) continue;
    if (gapWidth === bestWidth && Math.abs(cut - center) >= Math.abs(bestCut - center)) continue;
    bestWidth = gapWidth;
    bestCut = cut;
  }
  return bestWidth >= 2 ? bestCut : undefined;
}

function traceGap(alpha, width, height, start, end, center) {
  // Find a mostly vertical path between silhouettes whose x ranges overlap.
  const span = end - start + 1;
  let previous = new Float64Array(span);
  let current = new Float64Array(span);
  const parent = new Int8Array(span * height);
  for (let y = 0; y < height; y++) {
    const offset = y * width;
    for (let i = 0; i < span; i++) {
      const x = start + i;
      let best = previous[i];
      let step = 0;
      if (i > 0 && previous[i - 1] + 1 < best) {
        best = previous[i - 1] + 1;
        step = -1;
      }
      if (i < span - 1 && previous[i + 1] + 1 < best) {
        best = previous[i + 1] + 1;
        step = 1;
      }
      current[i] = Infinity;
      if (alpha[offset + x - 1] || alpha[offset + x]) continue;
      let nearby = 0;
      for (let dx = -4; dx <= 3; dx++) nearby += alpha[offset + x + dx];
      current[i] = best + nearby + Math.abs(x - center) / span;
      if (y > 0) parent[y * span + i] = step;
    }
    [current, previous] = [previous, current];
  }
  let best = 0;
  for (let i = 1; i < span; i++) {
    if (previous[i] < previous[best]) best = i;
  }
  assert.ok(Number.isFinite(previous[best]), `No clear cut near x=${Math.round(center)}`);
  const cut = new Int32Array(height);
  for (let y = height - 1; y >= 0; y--) {
    cut[y] = start + best;
    best += parent[y * span + best];
  }
  return cut;
}

function segmentRow(path) {
  const { width, height } = probe(path);
  const rgba = decode(path);
  assert.equal(rgba.length, width * height * 4, `Unexpected RGBA size for ${path}`);
  const alpha = matteGreen(rgba);
  removeSpecks(alpha, width, height);
  const occupied = new Uint8Array(width);
  for (let i = 0; i < alpha.length; i++) {
    if (alpha[i]) occupied[i % width] = 1;
  }
  const cuts = [new Int32Array(height)];
  const pitch = width / columns;
  for (let col = 1; col < columns; col++) {
    const center = pitch * col;
    const start = Math.ceil(center - pitch / 3);
    const end = Math.floor(center + pitch / 3);
    const gap = widestGap(occupied, start, end, center);
    cuts.push(gap === undefined
      ? traceGap(alpha, width, height, start, end, center)
      : new Int32Array(height).fill(gap));
  }
  cuts.push(new Int32Array(height).fill(width));

  return cuts.slice(0, -1).map((left, col) => {
    const right = cuts[col + 1];
    const pose = Buffer.alloc(rgba.length);
    for (let y = 0; y < height; y++) {
      for (let x = left[y]; x < right[y]; x++) {
        const pixel = y * width + x;
        if (!alpha[pixel]) continue;
        const offset = pixel * 4;
        rgba.copy(pose, offset, offset, offset + 3);
        pose[offset + 3] = alpha[pixel];
      }
    }
    return crop(pose, width, measure(pose, width, height).bounds);
  });
}

function measure(rgba, width, height) {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  let opaqueBottom = -1;
  let green = 0;
  let mass = 0;
  let weightedX = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const a = rgba[i + 3];
      if (!a) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = y;
      if (a === 255) opaqueBottom = y;
      if (a > 20 && rgba[i + 1] - Math.max(rgba[i], rgba[i + 2]) > 40) green++;
      mass += a;
      weightedX += x * a;
    }
  }
  assert.ok(mass, 'Empty sprite');
  return { bounds: { left, top, right, bottom }, opaqueBottom, green, centerX: weightedX / mass };
}

function crop(rgba, sourceWidth, { left, right, top, bottom }) {
  const width = right - left + 1;
  const height = bottom - top + 1;
  const pixels = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    const start = ((top + y) * sourceWidth + left) * 4;
    rgba.copy(pixels, y * width * 4, start, start + width * 4);
  }
  return { pixels, width, height };
}

function placeSprite(pose, scale) {
  const frameScale = Math.min(scale, maxSpriteSize / pose.width, maxSpriteSize / pose.height);
  const width = Math.round(pose.width * frameScale);
  const height = Math.round(pose.height * frameScale);
  const resized = convert([
    ...rawInput(pose.width, pose.height),
    '-vf', `format=gbrap16le,premultiply=inplace=1,scale=${width}:${height}:flags=area,unpremultiply=inplace=1,format=rgba`,
    '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1',
  ], pose.pixels);
  for (let i = 0; i < resized.length; i += 4) {
    resized[i + 1] = Math.min(resized[i + 1], Math.max(resized[i], resized[i + 2]));
  }
  const { bounds, centerX, opaqueBottom } = measure(resized, width, height);
  assert.ok(opaqueBottom >= 0, 'Sprite has no opaque pixels after scaling');
  const sprite = crop(resized, width, bounds);
  const centered = Math.round((cell - 1) / 2 - (centerX - bounds.left));
  const x = Math.max(4, Math.min(253 - sprite.width, centered));
  const y = baseline - (opaqueBottom - bounds.top);
  assert.ok(y >= 0 && y + sprite.height < cell, 'Scaled sprite exceeds vertical padding');
  const pixels = Buffer.alloc(frameBytes);
  for (let row = 0; row < sprite.height; row++) {
    const start = row * sprite.width * 4;
    sprite.pixels.copy(pixels, ((y + row) * cell + x) * 4, start, start + sprite.width * 4);
  }
  return pixels;
}

function encodePng(path, pixels, width, height) {
  convert([...rawInput(width, height), '-frames:v', '1', '-update', '1', '-pix_fmt', 'rgba', path], pixels);
}

function roundedDelays(durations) {
  // Round cumulative time to GIF centiseconds to preserve the cycle length.
  let elapsed = 0;
  return durations.map((duration) => {
    const start = Math.round(elapsed / 10);
    elapsed += duration;
    return Math.round(elapsed / 10) - start;
  });
}

function encodeGif(path, animation, frames) {
  const pixels = Buffer.concat(animation.frames.map((id) => frames.get(id)));
  const delays = roundedDelays(animation.frame_durations_ms);
  let elapsed = 0;
  const timestamps = delays.map((delay) => {
    const start = elapsed;
    elapsed += delay;
    return start;
  });
  const pts = timestamps.reduceRight((next, time, i) => `if(eq(N,${i}),${time},${next})`, 'PTS');
  convert([
    ...rawInput(cell, cell, 100), '-filter_complex_threads', '1', '-filter_complex',
    `[0:v]settb=1/100,setpts='${pts}',split[frames][colors];` +
      '[colors]palettegen=reserve_transparent=1[palette];' +
      '[frames][palette]paletteuse=alpha_threshold=128',
    '-fps_mode', 'passthrough', '-enc_time_base', '1:100', '-gifflags', '-offsetting-transdiff',
    '-loop', '0', '-final_delay', String(delays.at(-1)), path,
  ], pixels);

  assert.equal(readFileSync(path).toString('ascii', 0, 6), 'GIF89a', path);
  const { width, height } = probe(path);
  assert.ok(width === cell && height === cell, `Unexpected dimensions for ${path}`);
  const result = run(ffprobe, [
    '-v', 'error', '-select_streams', 'v:0', '-show_packets', '-show_entries', 'packet=duration',
    '-of', 'json', path,
  ]);
  assert.deepEqual(JSON.parse(result).packets.map(({ duration }) => duration), delays, `GIF timing for ${path}`);
  const decoded = decode(path, true);
  assert.equal(decoded.length, pixels.length, `GIF frame count for ${path}`);
  for (let i = 3; i < pixels.length; i += 4) {
    if ((decoded[i] >= 128) !== (pixels[i] >= 128)) {
      throw new Error(`GIF transparency at pixel ${(i - 3) / 4} in ${path}`);
    }
  }
  console.log(`${path} 256x256 ${delays.map((delay) => delay * 10).join('/')} ms`);
}

function composite(pixels, background) {
  const result = Buffer.alloc(pixels.length, 255);
  for (let i = 0; i < pixels.length; i += 4) {
    const alpha = pixels[i + 3] / 255;
    for (let channel = 0; channel < 3; channel++) {
      result[i + channel] = Math.round(pixels[i + channel] * alpha + background[channel] * (1 - alpha));
    }
  }
  return result;
}

function main() {
  assert.notEqual(outputDir, resolve(pets), 'The output directory cannot overwrite the classic suite');
  const encoders = convert(['-encoders']).toString();
  assert.match(encoders, /\blibwebp\b/, 'Set FFMPEG to an executable with the libwebp encoder');
  const classic = JSON.parse(readFileSync(join(pets, 'pet.json'), 'utf8'));
  const idle = decode(join(pets, classic.frames.find(({ id }) => id === 'idle').path));
  const { top, bottom } = measure(idle, cell, cell).bounds;
  const poses = Array.from({ length: rows }, (_, row) => segmentRow(join(sourceDir, `row${row + 1}.jpg`))).flat();
  const scale = (bottom - top + 1) / poses[0].height;
  const atlasWidth = columns * cell;
  const atlasHeight = rows * cell;
  const atlas = Buffer.alloc(atlasWidth * atlasHeight * 4);
  const frames = new Map();

  for (const { id, index, col, row, path } of classic.frames) {
    const pixels = placeSprite(poses[index], scale);
    const output = join(outputDir, path);
    mkdirSync(dirname(output), { recursive: true });
    encodePng(output, pixels, cell, cell);
    const stream = probe(output);
    assert.ok(stream.width === cell && stream.height === cell && stream.pix_fmt === 'rgba', output);
    const reloaded = decode(output);
    assert.deepEqual(reloaded, pixels, `PNG round-trip for ${id}`);
    const { bounds, green, opaqueBottom } = measure(reloaded, cell, cell);
    assert.ok(bounds.left >= 4 && bounds.right <= 252 && bounds.top > 0 && bounds.bottom < cell - 1, output);
    assert.ok(bounds.right - bounds.left + 1 <= maxSpriteSize && bounds.bottom - bounds.top + 1 <= maxSpriteSize, output);
    assert.equal(opaqueBottom, baseline, `Baseline for ${id}`);
    assert.equal(green, 0, `Green fringe for ${id}`);
    console.log(`${path} 256x256 RGBA bounds=${Object.values(bounds).join(',')} opaqueBottom=${opaqueBottom} green=${green}`);
    frames.set(id, pixels);
    for (let y = 0; y < cell; y++) {
      const dest = ((row * cell + y) * atlasWidth + col * cell) * 4;
      pixels.copy(atlas, dest, y * cell * 4, (y + 1) * cell * 4);
    }
  }

  const atlasPath = join(outputDir, classic.atlas.path);
  mkdirSync(dirname(atlasPath), { recursive: true });
  convert([
    ...rawInput(atlasWidth, atlasHeight), '-frames:v', '1',
    '-c:v', 'libwebp', '-lossless', '1', '-quality', '92', atlasPath,
  ], atlas);
  const stream = probe(atlasPath);
  assert.ok(stream.width === atlasWidth && stream.height === atlasHeight, atlasPath);
  const decoded = decode(atlasPath);
  assert.equal(decoded.length, atlas.length, 'WebP RGBA size');
  for (let i = 0; i < atlas.length; i += 4) {
    assert.equal(decoded[i + 3], atlas[i + 3], `WebP alpha at ${i / 4}`);
    if (atlas[i + 3]) assert.equal(decoded.readUInt32BE(i), atlas.readUInt32BE(i), `WebP pixel at ${i / 4}`);
  }
  console.log(`${atlasPath} ${atlasWidth}x${atlasHeight} RGBA`);

  for (const animation of Object.values(classic.animations)) {
    const path = join(outputDir, animation.gif);
    mkdirSync(dirname(path), { recursive: true });
    encodeGif(path, animation, frames);
  }

  encodePng(join(sourceDir, 'atlas-qa-dark.png'), composite(decoded, [24, 26, 31]), atlasWidth, atlasHeight);
  encodePng(join(sourceDir, 'atlas-qa-light.png'), composite(decoded, [244, 245, 248]), atlasWidth, atlasHeight);
}

main();
