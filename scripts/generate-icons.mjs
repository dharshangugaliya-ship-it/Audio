import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUTPUT_DIR = path.resolve(process.cwd(), 'electron', 'assets');

// CRC32 table for valid PNG chunks.
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i += 1) {
  let c = i;
  for (let k = 0; k < 8; k += 1) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePngRgba(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0; // filter: None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function roundedRectSdf(px, py, cx, cy, halfW, halfH, radius) {
  const dx = Math.abs(px - cx) - (halfW - radius);
  const dy = Math.abs(py - cy) - (halfH - radius);
  const outside = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  const inside = Math.min(Math.max(dx, dy), 0);
  return outside + inside - radius;
}

function capsuleSdf(px, py, x, y1, y2, radius) {
  const clampedY = Math.min(Math.max(py, y1), y2);
  return Math.hypot(px - x, py - clampedY) - radius;
}

function blendPixel(rgba, index, r, g, b, alpha) {
  const a = Math.max(0, Math.min(1, alpha));
  if (a <= 0) return;
  const dstA = rgba[index + 3] / 255;
  const outA = a + dstA * (1 - a);
  if (outA <= 0) return;
  rgba[index] = Math.round((r * a + rgba[index] * dstA * (1 - a)) / outA);
  rgba[index + 1] = Math.round((g * a + rgba[index + 1] * dstA * (1 - a)) / outA);
  rgba[index + 2] = Math.round((b * a + rgba[index + 2] * dstA * (1 - a)) / outA);
  rgba[index + 3] = Math.round(outA * 255);
}

/**
 * Renders AUDIO's 5-bar waveform BrandMark on a soft-black rounded square.
 * Coordinates mirror src/components/BrandMark.tsx (viewBox 0 0 18 18).
 */
function renderAudioIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const scale = size / 18;
  const aa = Math.max(0.75, scale * 0.08);
  const margin = size * 0.06;
  const half = size / 2 - margin;
  const cornerRadius = size * 0.22;

  // Background #171614, subtle border #393632, accent waveform #B89B80
  const bars = [
    { x: 2.5, y1: 9, y2: 9 },
    { x: 5.75, y1: 6, y2: 12 },
    { x: 9, y1: 3.4, y2: 14.6 },
    { x: 12.25, y1: 6.5, y2: 11.5 },
    { x: 15.5, y1: 9, y2: 9 },
  ];
  const barRadius = (1.5 / 2) * scale * 0.92;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const px = x + 0.5;
      const py = y + 0.5;
      const idx = (y * size + x) * 4;

      const bgDist = roundedRectSdf(px, py, size / 2, size / 2, half, half, cornerRadius);
      const bgAlpha = Math.max(0, Math.min(1, 0.5 - bgDist / aa));
      if (bgAlpha > 0) {
        blendPixel(rgba, idx, 0x17, 0x16, 0x14, bgAlpha);
        // Subtle inner rim highlight
        const rimThickness = Math.max(1, size * 0.02);
        const rimAlpha =
          bgDist > -rimThickness && bgDist < 0
            ? Math.max(0, Math.min(1, 1 - Math.abs(bgDist + rimThickness * 0.5) / (rimThickness * 0.6))) * 0.55
            : 0;
        if (rimAlpha > 0) {
          blendPixel(rgba, idx, 0x56, 0x50, 0x47, rimAlpha * bgAlpha);
        }
      }

      // Draw waveform bars centered with slight padding inside the badge.
      const padScale = 0.72;
      const mapCoord = (v) => size / 2 + (v - 9) * scale * padScale;
      const effectiveRadius = barRadius * padScale;

      let minBarDist = Infinity;
      for (const bar of bars) {
        const d = capsuleSdf(
          px,
          py,
          mapCoord(bar.x),
          mapCoord(bar.y1),
          mapCoord(bar.y2),
          effectiveRadius
        );
        if (d < minBarDist) minBarDist = d;
      }

      const barAlpha = Math.max(0, Math.min(1, 0.5 - minBarDist / aa));
      if (barAlpha > 0) {
        blendPixel(rgba, idx, 0xc8, 0xb0, 0x97, barAlpha);
      }
    }
  }

  return encodePngRgba(size, size, rgba);
}

/**
 * Packages PNG frames into a standard multi-size Windows .ico container.
 */
function buildIcoFromPngFrames(frames) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // icon type
  header.writeUInt16LE(frames.length, 4);

  const dirEntries = [];
  let offset = 6 + frames.length * 16;

  for (const frame of frames) {
    const entry = Buffer.alloc(16);
    entry[0] = frame.size >= 256 ? 0 : frame.size;
    entry[1] = frame.size >= 256 ? 0 : frame.size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(frame.png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += frame.png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...frames.map((f) => f.png)]);
}

fs.mkdirSync(OUTPUT_DIR, { recursive: true });

const png16 = renderAudioIcon(16);
const png32 = renderAudioIcon(32);
const png48 = renderAudioIcon(48);
const png256 = renderAudioIcon(256);

const ico = buildIcoFromPngFrames([
  { size: 16, png: png16 },
  { size: 32, png: png32 },
  { size: 48, png: png48 },
  { size: 256, png: png256 },
]);

fs.writeFileSync(path.join(OUTPUT_DIR, 'icon.png'), png256);
fs.writeFileSync(path.join(OUTPUT_DIR, 'tray.png'), png32);
fs.writeFileSync(path.join(OUTPUT_DIR, 'icon.ico'), ico);

console.log('Generated AUDIO desktop icons in electron/assets/: icon.png, tray.png, icon.ico');
