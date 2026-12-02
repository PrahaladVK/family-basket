// Draws the app icons as PNGs with no image libraries: `node scripts/make-icons.mjs`
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, pixel) {
  const SS = 4; // supersampling for smooth edges
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const [pr, pg, pb, pa] = pixel((x + (sx + 0.5) / SS) / size, (y + (sy + 0.5) / SS) / size);
        r += pr * pa; g += pg * pa; b += pb * pa; a += pa;
      }
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = a ? r / a : 0; raw[o + 1] = a ? g / a : 0; raw[o + 2] = a ? b / a : 0;
      raw[o + 3] = Math.round((a / (SS * SS)) * 255);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

const inRoundRect = (x, y, x0, y0, x1, y1, r) => {
  const cx = Math.min(Math.max(x, x0 + r), x1 - r), cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return x >= x0 && x <= x1 && y >= y0 && y <= y1 && (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
};
const distToSeg = (px, py, ax, ay, bx, by) => {
  const t = Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
  return Math.hypot(px - (ax + t * (bx - ax)), py - (ay + t * (by - ay)));
};

const GREEN = [46, 107, 74], CREAM = [247, 245, 239], LEAF = [143, 196, 120], AMBER = [242, 169, 59];

// A basket: rounded body with slats, a handle arc, and a leaf poking out.
function basket(x, y, { bg = true, mono = false } = {}) {
  const ink = mono ? [255, 255, 255] : CREAM;
  // handle
  const hd = Math.hypot(x - 0.5, y - 0.47);
  if (y < 0.47 && Math.abs(hd - 0.2) < 0.028) return [...ink, 1];
  // leaf
  if (!mono) {
    const lx = (x - 0.58) * Math.cos(0.6) + (y - 0.36) * Math.sin(0.6);
    const ly = -(x - 0.58) * Math.sin(0.6) + (y - 0.36) * Math.cos(0.6);
    if ((lx / 0.085) ** 2 + (ly / 0.04) ** 2 <= 1 && y < 0.45) return [...LEAF, 1];
    if (Math.hypot(x - 0.4, y - 0.4) < 0.055 && y < 0.45) return [...AMBER, 1];
  }
  // rim
  if (inRoundRect(x, y, 0.22, 0.44, 0.78, 0.51, 0.03)) return [...ink, 1];
  // body (tapered)
  const t = (y - 0.51) / (0.78 - 0.51);
  if (t >= 0 && t <= 1) {
    const half = 0.25 - t * 0.04;
    if (Math.abs(x - 0.5) <= half && !(t > 0.88 && Math.abs(x - 0.5) > half - 0.03 && false)) {
      const slat = [0.585, 0.66].some((sy) => Math.abs(y - sy) < 0.012) ||
        [-0.12, 0, 0.12].some((sx) => Math.abs(x - 0.5 - sx * (1 - t * 0.16)) < 0.012);
      if (slat) return bg ? [...GREEN, 1] : [0, 0, 0, 0];
      return [...ink, 1];
    }
  }
  return bg ? [...GREEN, 1] : [0, 0, 0, 0];
}

mkdirSync('public', { recursive: true });
// Full-bleed square (safe for Android "maskable" cropping and iOS rounding).
const scaled = (s) => (x, y) => basket(0.5 + (x - 0.5) / s, 0.5 + (y - 0.5) / s);
writeFileSync('public/icon-512.png', png(512, scaled(0.86)));
writeFileSync('public/icon-192.png', png(192, scaled(0.86)));
writeFileSync('public/apple-touch-icon.png', png(180, scaled(0.86)));
// Android status-bar badge: white shape on transparent.
writeFileSync('public/badge-72.png', png(72, (x, y) => basket(0.5 + (x - 0.5) / 1.15, 0.5 + (y - 0.5) / 1.15, { bg: false, mono: true })));
writeFileSync('public/favicon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#2E6B4A"/><path d="M19 29a13 13 0 0 1 26 0" fill="none" stroke="#F7F5EF" stroke-width="4" stroke-linecap="round"/><rect x="13" y="28" width="38" height="5" rx="2" fill="#F7F5EF"/><path d="M16 34h32l-3 16H19z" fill="#F7F5EF"/><path d="M24 36v12M32 36v12M40 36v12" stroke="#2E6B4A" stroke-width="2"/></svg>`);
console.log('icons written');
