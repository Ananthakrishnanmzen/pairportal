import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '../public/icons');
fs.mkdirSync(outDir, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const crcVal = crc32(Buffer.concat([typeBuf, data]));
  crcBuf.writeUInt32BE(crcVal, 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter none
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function blendPixel(buf, width, x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= width) return;
  const idx = (y * width + x) * 4;
  const srcA = a / 255;
  const dstA = buf[idx + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) return;
  buf[idx] = Math.round((r * srcA + buf[idx] * dstA * (1 - srcA)) / outA);
  buf[idx + 1] = Math.round((g * srcA + buf[idx + 1] * dstA * (1 - srcA)) / outA);
  buf[idx + 2] = Math.round((b * srcA + buf[idx + 2] * dstA * (1 - srcA)) / outA);
  buf[idx + 3] = Math.round(outA * 255);
}

function drawIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size * 0.53;
  const corner = size * 0.24;

  // Background rounded rect (#0B0F17)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = Math.max(0, Math.abs(x - size / 2) - (size / 2 - corner));
      const dy = Math.max(0, Math.abs(y - size / 2) - (size / 2 - corner));
      const dist = Math.hypot(dx, dy);
      if (dist <= corner + 0.5) {
        const alpha = dist <= corner - 0.5 ? 255 : Math.round((corner + 0.5 - dist) * 255);
        blendPixel(buf, size, x, y, 11, 15, 23, alpha);
      }
    }
  }

  // Concentric radar rings (#3B82F6)
  const rings = [
    { r: size * 0.34, w: size * 0.042, a: 110 },
    { r: size * 0.22, w: size * 0.042, a: 190 },
  ];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - cx, y - cy);
      for (const ring of rings) {
        const diff = Math.abs(d - ring.r);
        if (diff <= ring.w / 2 + 0.75) {
          const edge = Math.min(1, Math.max(0, ring.w / 2 + 0.75 - diff));
          blendPixel(buf, size, x, y, 59, 130, 246, Math.round(ring.a * edge));
        }
      }

      // Center blue dot
      const dotR = size * 0.095;
      if (d <= dotR + 0.75) {
        const edge = Math.min(1, Math.max(0, dotR + 0.75 - d));
        blendPixel(buf, size, x, y, 59, 130, 246, Math.round(255 * edge));
      }

      // Top-right emerald peer dot (#10B981)
      const px = size * 0.69;
      const py = size * 0.31;
      const pd = Math.hypot(x - px, y - py);
      const peerR = size * 0.062;
      if (pd <= peerR + 0.75) {
        const edge = Math.min(1, Math.max(0, peerR + 0.75 - pd));
        blendPixel(buf, size, x, y, 16, 185, 129, Math.round(255 * edge));
      }
    }
  }

  return encodePng(size, size, buf);
}

const targets = [
  { name: 'icon-192.png', size: 192 },
  { name: 'icon-512.png', size: 512 },
  { name: 'apple-touch-icon.png', size: 180 },
];

for (const t of targets) {
  const png = drawIcon(t.size);
  fs.writeFileSync(path.join(outDir, t.name), png);
  console.log(`Generated ${t.name} (${png.length} bytes)`);
}
