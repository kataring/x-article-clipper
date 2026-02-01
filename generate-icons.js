// Simple PNG icon generator using pure Node.js (no dependencies)
// Creates minimal valid PNG files for Chrome extension

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function createPNG(width, height, pixels) {
  // PNG signature
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR chunk
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // color type (RGBA)
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const ihdrChunk = createChunk('IHDR', ihdr);

  // IDAT chunk (image data)
  // Add filter byte (0 = no filter) at the start of each row
  const rawData = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    rawData[y * (1 + width * 4)] = 0; // filter byte
    for (let x = 0; x < width; x++) {
      const srcIdx = (y * width + x) * 4;
      const dstIdx = y * (1 + width * 4) + 1 + x * 4;
      rawData[dstIdx] = pixels[srcIdx];     // R
      rawData[dstIdx + 1] = pixels[srcIdx + 1]; // G
      rawData[dstIdx + 2] = pixels[srcIdx + 2]; // B
      rawData[dstIdx + 3] = pixels[srcIdx + 3]; // A
    }
  }

  const compressed = zlib.deflateSync(rawData);
  const idatChunk = createChunk('IDAT', compressed);

  // IEND chunk
  const iendChunk = createChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

function createChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);

  const typeBuffer = Buffer.from(type, 'ascii');
  const crc = crc32(Buffer.concat([typeBuffer, data]));

  const crcBuffer = Buffer.alloc(4);
  crcBuffer.writeUInt32BE(crc >>> 0, 0);

  return Buffer.concat([length, typeBuffer, data, crcBuffer]);
}

// CRC32 implementation
function crc32(data) {
  let crc = 0xffffffff;
  const table = getCRC32Table();

  for (let i = 0; i < data.length; i++) {
    crc = table[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }

  return crc ^ 0xffffffff;
}

let crcTable = null;
function getCRC32Table() {
  if (crcTable) return crcTable;

  crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      if (c & 1) {
        c = 0xedb88320 ^ (c >>> 1);
      } else {
        c = c >>> 1;
      }
    }
    crcTable[n] = c;
  }
  return crcTable;
}

function drawIcon(size) {
  const pixels = new Uint8Array(size * size * 4);

  // Colors
  const bgColor1 = [29, 155, 240, 255];  // #1d9bf0
  const bgColor2 = [26, 115, 232, 255];  // #1a73e8
  const white = [255, 255, 255, 255];

  const center = size / 2;
  const cornerRadius = size * 0.1875; // 24/128

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;

      // Check if inside rounded rectangle
      if (isInsideRoundedRect(x, y, size, size, cornerRadius)) {
        // Gradient background
        const t = (x + y) / (2 * size);
        const r = Math.round(bgColor1[0] * (1 - t) + bgColor2[0] * t);
        const g = Math.round(bgColor1[1] * (1 - t) + bgColor2[1] * t);
        const b = Math.round(bgColor1[2] * (1 - t) + bgColor2[2] * t);

        pixels[idx] = r;
        pixels[idx + 1] = g;
        pixels[idx + 2] = b;
        pixels[idx + 3] = 255;

        // Draw X shape
        const dx = x - center;
        const dy = y - center;
        const maxDist = size * 0.35;

        // Check if on X diagonals
        const onDiag1 = Math.abs(dx - dy) < size * 0.06;
        const onDiag2 = Math.abs(dx + dy) < size * 0.06;
        const inBounds = Math.abs(dx) < maxDist && Math.abs(dy) < maxDist;

        if ((onDiag1 || onDiag2) && inBounds) {
          pixels[idx] = white[0];
          pixels[idx + 1] = white[1];
          pixels[idx + 2] = white[2];
          pixels[idx + 3] = white[3];
        }
      } else {
        // Transparent
        pixels[idx] = 0;
        pixels[idx + 1] = 0;
        pixels[idx + 2] = 0;
        pixels[idx + 3] = 0;
      }
    }
  }

  return pixels;
}

function isInsideRoundedRect(x, y, w, h, r) {
  // Check corners
  if (x < r && y < r) {
    return Math.hypot(x - r, y - r) <= r;
  }
  if (x >= w - r && y < r) {
    return Math.hypot(x - (w - r), y - r) <= r;
  }
  if (x < r && y >= h - r) {
    return Math.hypot(x - r, y - (h - r)) <= r;
  }
  if (x >= w - r && y >= h - r) {
    return Math.hypot(x - (w - r), y - (h - r)) <= r;
  }

  return x >= 0 && x < w && y >= 0 && y < h;
}

// Generate icons
const iconsDir = path.join(__dirname, 'icons');

[16, 48, 128].forEach(size => {
  const pixels = drawIcon(size);
  const png = createPNG(size, size, pixels);
  const filename = path.join(iconsDir, `icon${size}.png`);
  fs.writeFileSync(filename, png);
  console.log(`Generated ${filename}`);
});

console.log('Done!');
