import { writeFile } from "node:fs/promises";
import { deflateSync } from "node:zlib";

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data = Buffer.alloc(0)) {
  const name = Buffer.from(type);
  const body = Buffer.concat([name, data]);
  const length = Buffer.alloc(4); length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4); checksum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, checksum]);
}

function insidePolygon(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i], b = points[j];
    if (((a.y > y) !== (b.y > y)) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function makePng(size) {
  const pixels = Buffer.alloc((size * 4 + 1) * size);
  const scale = size / 512;
  const points = Array.from({ length: 16 }, (_, i) => {
    const angle = -Math.PI / 2 + i * Math.PI / 8;
    const radius = (i % 2 === 0 ? 166 : 69) * scale;
    return { x: size / 2 + Math.cos(angle) * radius, y: size / 2 + Math.sin(angle) * radius };
  });
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1);
    pixels[row] = 0;
    for (let x = 0; x < size; x++) {
      const offset = row + 1 + x * 4;
      let color = [48, 45, 83, 255];
      if (insidePolygon(x + 0.5, y + 0.5, points)) color = [243, 189, 127, 255];
      const dot1 = Math.hypot(x - 374 * scale, y - 153 * scale) < 18 * scale;
      const dot2 = Math.hypot(x - 144 * scale, y - 361 * scale) < 12 * scale;
      if (dot1) color = [235, 232, 252, 255];
      if (dot2) color = [196, 190, 233, 255];
      pixels.set(color, offset);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0); header.writeUInt32BE(size, 4);
  header[8] = 8; header[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header), chunk("IDAT", deflateSync(pixels, { level: 9 })), chunk("IEND"),
  ]);
}

for (const size of [192, 512]) await writeFile(`public/icons/icon-${size}.png`, makePng(size));
await writeFile("public/icons/apple-touch-icon.png", makePng(180));
