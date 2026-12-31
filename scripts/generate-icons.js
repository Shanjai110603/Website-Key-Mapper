import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import zlib from 'zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, '../public');
const iconsDir = path.resolve(publicDir, 'icons');

if (!fs.existsSync(iconsDir)) {
  fs.mkdirSync(iconsDir, { recursive: true });
}

// Function to generate a simple RGBA PNG buffer with an icon graphic
function createPng(size) {
  // Simple PNG encoder
  const width = size;
  const height = size;
  
  // Create RGBA pixel array
  const rawData = Buffer.alloc(height * (width * 4 + 1));
  let offset = 0;

  const bgR = 79, bgG = 70, bgB = 229; // Indigo #4f46e5
  const fgR = 255, fgG = 255, fgB = 255; // White #ffffff
  const keyR = 99, keyG = 102, keyB = 241; // Light Indigo #6366f1

  for (let y = 0; y < height; y++) {
    rawData[offset++] = 0; // Filter type 0: None
    for (let x = 0; x < width; x++) {
      // Draw rounded rectangle background
      const r = size * 0.2;
      const dx = Math.min(x, width - 1 - x);
      const dy = Math.min(y, height - 1 - y);
      const isCorner = dx < r && dy < r;
      const cornerDist = Math.hypot(dx - r, dy - r);
      
      let isInside = true;
      if (isCorner && cornerDist > r) {
        isInside = false;
      }

      if (!isInside) {
        rawData[offset++] = 0;
        rawData[offset++] = 0;
        rawData[offset++] = 0;
        rawData[offset++] = 0; // Transparent
        continue;
      }

      // Draw keyboard key / lightning bolt symbol inside
      const margin = size * 0.2;
      const isKeyBorder = (x >= margin && x <= width - margin && (y === Math.floor(margin) || y === Math.floor(height - margin))) ||
                          (y >= margin && y <= height - margin && (x === Math.floor(margin) || x === Math.floor(width - margin)));
      
      const isCenterBar = (y >= height * 0.42 && y <= height * 0.58 && x >= width * 0.35 && x <= width * 0.65) ||
                          (x >= width * 0.42 && x <= width * 0.58 && y >= height * 0.35 && y <= height * 0.65);

      if (isKeyBorder || isCenterBar) {
        rawData[offset++] = fgR;
        rawData[offset++] = fgG;
        rawData[offset++] = fgB;
        rawData[offset++] = 255;
      } else if (x > margin && x < width - margin && y > margin && y < height - margin) {
        rawData[offset++] = keyR;
        rawData[offset++] = keyG;
        rawData[offset++] = keyB;
        rawData[offset++] = 255;
      } else {
        rawData[offset++] = bgR;
        rawData[offset++] = bgG;
        rawData[offset++] = bgB;
        rawData[offset++] = 255;
      }
    }
  }

  // Compress IDAT
  const compressedData = zlib.deflateSync(rawData);

  // CRC32 implementation
  function crc32(buf) {
    let crc = -1;
    for (let i = 0; i < buf.length; i++) {
      let byte = buf[i];
      for (let j = 0; j < 8; j++) {
        let bit = (crc ^ byte) & 1;
        crc = (crc >>> 1) ^ (bit ? 0xedb88320 : 0);
        byte >>>= 1;
      }
    }
    return (crc ^ -1) >>> 0;
  }

  function chunk(type, data) {
    const len = data.length;
    const buf = Buffer.alloc(12 + len);
    buf.writeUInt32BE(len, 0);
    buf.write(type, 4, 4, 'ascii');
    data.copy(buf, 8);
    const typeAndData = buf.subarray(4, 8 + len);
    buf.writeUInt32BE(crc32(typeAndData), 8 + len);
    return buf;
  }

  // PNG Signature
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR chunk
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 6; // color type (RGBA)
  ihdrData[10] = 0; // compression method
  ihdrData[11] = 0; // filter method
  ihdrData[12] = 0; // interlace method
  const ihdrChunk = chunk('IHDR', ihdrData);

  // IDAT chunk
  const idatChunk = chunk('IDAT', compressedData);

  // IEND chunk
  const iendChunk = chunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

[16, 32, 48, 128].forEach((size) => {
  const png = createPng(size);
  const outPath = path.resolve(iconsDir, `icon${size}.png`);
  fs.writeFileSync(outPath, png);
  console.log(`Generated ${outPath}`);
});
