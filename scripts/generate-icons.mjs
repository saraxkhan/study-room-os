import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const outDir = path.resolve(process.cwd(), 'apps/web/public/icons');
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

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePngRgba(width, height, pixelFn) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = pixelFn(x, y, width, height);
      const off = rowStart + 1 + x * 4;
      raw[off] = r;
      raw[off + 1] = g;
      raw[off + 2] = b;
      raw[off + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function drawIcon(size, maskable = false) {
  return encodePngRgba(size, size, (x, y, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const nx = (x - cx) / (w / 2);
    const ny = (y - cy) / (h / 2);
    const r = Math.hypot(nx, ny);

    // Outer background (#0a0a0f)
    if (!maskable && Math.max(Math.abs(nx), Math.abs(ny)) > 0.92 && r > 1.08) {
      return [0, 0, 0, 0];
    }

    // Ring accent (#6366f1 indigo) + inner cyan dot
    const ringRadius = maskable ? 0.48 : 0.62;
    const ringThickness = 0.1;
    if (Math.abs(r - ringRadius) < ringThickness) {
      return [99, 102, 241, 255];
    }
    if (r < (maskable ? 0.18 : 0.24)) {
      return [34, 211, 238, 255];
    }

    return [10, 10, 15, 255];
  });
}

fs.writeFileSync(path.join(outDir, 'icon-192.png'), drawIcon(192, false));
fs.writeFileSync(path.join(outDir, 'icon-512.png'), drawIcon(512, false));
fs.writeFileSync(path.join(outDir, 'icon-maskable-512.png'), drawIcon(512, true));
fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), drawIcon(180, true));

const svgIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="112" fill="#0a0a0f"/>
  <circle cx="256" cy="256" r="158" fill="none" stroke="#6366f1" stroke-width="44"/>
  <circle cx="256" cy="256" r="58" fill="#22d3ee"/>
</svg>
`;
fs.writeFileSync(path.join(outDir, 'icon.svg'), svgIcon);
console.log('Generated PWA icons in', outDir);
