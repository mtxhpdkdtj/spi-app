// 依存ライブラリなしで PWA 用アイコン（PNG）を生成するスクリプト
// 出力: public/icons/icon-192.png, icon-512.png, apple-touch-icon.png(180), favicon-64.png
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public', 'icons');
mkdirSync(outDir, { recursive: true });

// ---- PNG エンコーダ ----
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePNG(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---- 描画（全面ブルーのグラデーション + 白いチェックマーク + 下線）----
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy), 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function draw(size) {
  const buf = Buffer.alloc(size * size * 4);
  const top = [59, 130, 246]; // #3b82f6
  const bottom = [30, 64, 175]; // #1e40af
  const stroke = 0.075; // 線の太さ（半径・サイズ比）
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      const g = clamp((u + v) / 2, 0, 1);
      let r = top[0] + (bottom[0] - top[0]) * g;
      let gg = top[1] + (bottom[1] - top[1]) * g;
      let b = top[2] + (bottom[2] - top[2]) * g;

      // チェックマーク（マスカブルの安全領域内に収める）
      const d = Math.min(
        distToSegment(u, v, 0.3, 0.5, 0.44, 0.63),
        distToSegment(u, v, 0.44, 0.63, 0.71, 0.35),
      );
      // 下線（「解答欄」をイメージ）
      const d2 = distToSegment(u, v, 0.32, 0.74, 0.68, 0.74);
      const aa = 1 / size;
      const cov1 = clamp((stroke - d) / aa + 0.5, 0, 1);
      const cov2 = clamp((0.028 - d2) / aa + 0.5, 0, 1) * 0.7;
      const cov = Math.max(cov1, cov2);
      r = r + (255 - r) * cov;
      gg = gg + (255 - gg) * cov;
      b = b + (255 - b) * cov;

      const i = (y * size + x) * 4;
      buf[i] = Math.round(r);
      buf[i + 1] = Math.round(gg);
      buf[i + 2] = Math.round(b);
      buf[i + 3] = 255;
    }
  }
  return buf;
}

const targets = [
  ['icon-192.png', 192],
  ['icon-512.png', 512],
  ['apple-touch-icon.png', 180],
  ['favicon-64.png', 64],
];

for (const [name, size] of targets) {
  writeFileSync(join(outDir, name), encodePNG(size, draw(size)));
}
console.log(`[icons] generated ${targets.map((t) => t[0]).join(', ')} -> public/icons`);
