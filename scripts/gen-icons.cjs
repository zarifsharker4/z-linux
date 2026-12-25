const fs = require('fs');
const zlib = require('zlib');

function crc32(buf) {
  let c;
  const table = crc32.table || (crc32.table = (() => {
    const t = [];
    for (let n = 0; n < 256; n++) {
      c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })());
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc = table[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function png(size) {
  const s = size;
  const raw = Buffer.alloc(s * (s * 4 + 1));
  const rounded = (x, y) => {
    const r = s * 0.22;
    const cx = Math.min(Math.max(x, r), s - r);
    const cy = Math.min(Math.max(y, r), s - r);
    return (x - cx) ** 2 + (y - cy) ** 2 < r * r;
  };
  const inZ = (x, y) => {
    const u = x / s;
    const v = y / s;
    if (u < 0.28 || u > 0.72) return false;
    if (v < 0.26 || v > 0.74) return false;
    if (v > 0.26 && v < 0.36) return true;
    if (v > 0.64 && v < 0.74) return true;
    const t = (v - 0.3) / 0.4;
    const cx = 0.72 - t * (0.72 - 0.28);
    return Math.abs(u - cx) < 0.09;
  };
  for (let y = 0; y < s; y++) {
    raw[y * (s * 4 + 1)] = 0;
    for (let x = 0; x < s; x++) {
      const o = y * (s * 4 + 1) + 1 + x * 4;
      if (!rounded(x, y)) {
        raw[o] = raw[o + 1] = raw[o + 2] = 0;
        raw[o + 3] = 0;
        continue;
      }
      const g = 1 - y / s;
      let r = 11 + 8 * g,
        gg = 15 + 14 * g,
        b = 20 + 20 * g;
      if (inZ(x, y)) {
        r = 53;
        gg = 211;
        b = 138;
      }
      raw[o] = r;
      raw[o + 1] = gg;
      raw[o + 2] = b;
      raw[o + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(s, 0);
  ihdr.writeUInt32BE(s, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

fs.mkdirSync('public', { recursive: true });
fs.writeFileSync('public/icon-192.png', png(192));
fs.writeFileSync('public/icon-512.png', png(512));
console.log('icons written');
