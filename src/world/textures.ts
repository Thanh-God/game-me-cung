import * as THREE from 'three';

/** Chất liệu tự tạo bằng code. Mọi hàm nhiễu đều lặp lại được nên ghép ô không lộ mép. */
export interface Surface { map: THREE.Texture; normalMap: THREE.Texture }

type Pixel = { h: number; r: number; g: number; b: number };

const hash = (x: number, y: number, s: number) => {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 2147483647);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
const mod = (a: number, n: number) => ((a % n) + n) % n;
const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

function noise(u: number, v: number, period: number, seed: number) {
  const x = u * period;
  const y = v * period;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = smooth(x - xi);
  const fy = smooth(y - yi);
  const at = (i: number, j: number) => hash(mod(xi + i, period), mod(yi + j, period), seed);
  return (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy;
}

function fbm(u: number, v: number, period: number, seed: number) {
  return noise(u, v, period, seed) * 0.5 + noise(u, v, period * 2, seed + 1) * 0.27
    + noise(u, v, period * 4, seed + 2) * 0.15 + noise(u, v, period * 8, seed + 3) * 0.08;
}

/** Khoảng cách tới hạt gần nhất và mã ngẫu nhiên của hạt đó. */
function worley(u: number, v: number, period: number, seed: number, stretch = 1.7) {
  const x = u * period;
  const y = v * period;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let best = 9;
  let id = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = mod(xi + i, period);
      const cy = mod(yi + j, period);
      const dx = xi + i + hash(cx, cy, seed) - x;
      const dy = yi + j + hash(cx, cy, seed + 1) - y;
      const angle = hash(cx, cy, seed + 2) * Math.PI;
      const a = dx * Math.cos(angle) + dy * Math.sin(angle);
      const b = -dx * Math.sin(angle) + dy * Math.cos(angle);
      const d = Math.hypot(a, b * stretch);
      if (d < best) { best = d; id = hash(cx, cy, seed + 3); }
    }
  }
  return { d: best, id };
}

function build(size: number, bump: number, fn: (u: number, v: number) => Pixel): Surface {
  const heights = new Float32Array(size * size);
  const color = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const p = fn(x / size, y / size);
      const i = y * size + x;
      heights[i] = p.h;
      color.set([clamp01(p.r) * 255, clamp01(p.g) * 255, clamp01(p.b) * 255, 255], i * 4);
    }
  }
  const at = (x: number, y: number) => heights[mod(y, size) * size + mod(x, size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * bump;
      const dy = (at(x, y - 1) - at(x, y + 1)) * bump;
      const l = Math.hypot(dx, dy, 1);
      normal.set([(dx / l) * 127 + 128, (dy / l) * 127 + 128, 127 / l + 128, 255], (y * size + x) * 4);
    }
  }
  const texture = (data: Uint8Array, srgb: boolean) => {
    const t = new THREE.DataTexture(data as Uint8Array<ArrayBuffer>, size, size);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { map: texture(color, true), normalMap: texture(normal, false) };
}

/** Gạch đá xếp so le: `rows` hàng, `cols` viên mỗi hàng. */
function blocks(rows: number, cols: number, seed: number, base: [number, number, number]) {
  return build(512, 5, (u, v) => {
    const wu = u + (fbm(u, v, 8, seed) - 0.5) * 0.03;
    const wv = v + (fbm(u, v, 8, seed + 9) - 0.5) * 0.03;
    const row = Math.floor(wv * rows);
    const rowId = mod(row, rows);
    const shifted = wu * cols + (rowId % 2) * 0.5 + (hash(rowId, 1, seed) - 0.5) * 0.3;
    const col = Math.floor(shifted);
    const id = hash(mod(col, cols), rowId, seed + 4);
    const fx = shifted - col;
    const fy = wv * rows - row;
    const edge = Math.min(Math.min(fx, 1 - fx) / cols, Math.min(fy, 1 - fy) / rows);
    const face = smooth(clamp01((edge - 0.006) / 0.022));
    const grain = fbm(u, v, 16, seed + 20);
    const stain = fbm(u, v, 4, seed + 30);
    const moss = clamp01((stain - 0.55) * 4) * (1 - face * 0.6);
    const tone = (0.68 + id * 0.35) * (0.7 + grain * 0.6) * (0.35 + face * 0.65);
    return {
      h: face * (0.75 + id * 0.25) + grain * 0.45,
      r: base[0] * tone * (1 - moss * 0.45),
      g: base[1] * tone * (1 - moss * 0.1),
      b: base[2] * tone * (1 - moss * 0.6),
    };
  });
}

/** Mặt đá đẽo tay: thớ mịn và những mảng phẳng lệch nhau rất nhẹ, dùng cho từng viên đá nổi. */
function rock() {
  return build(512, 4, (u, v) => {
    const grain = fbm(u, v, 14, 210);
    const stain = fbm(u, v, 4, 230);
    const wobble = (fbm(u, v, 10, 270) - 0.5) * 0.05;
    const facet = worley(u + wobble, v + wobble, 9, 250, 1.4);
    const vein = smooth(clamp01(1 - Math.abs(fbm(u, v, 6, 290) - 0.5) * 34));
    const tone = (0.58 + grain * 0.5 + stain * 0.25 + facet.id * 0.12) * (1 - vein * 0.1);
    return { h: grain * 1.1 + stain * 0.6 + facet.id * 0.25 + facet.d * 0.3 - vein * 0.12, r: 0.58 * tone, g: 0.55 * tone, b: 0.52 * tone };
  });
}

function hedge() {
  return build(512, 3.5, (u, v) => {
    const a = worley(u, v, 38, 3);
    const b = worley(u, v, 54, 40);
    const depth = fbm(u, v, 6, 11);
    const top = a.d < 0.62;
    const leaf = top ? a : b;
    const h = (top ? 1 : 0.55) - leaf.d * 0.7 + depth * 0.4;
    const lit = clamp01(0.32 + h * 0.62);
    return { h, r: (0.36 + leaf.id * 0.2) * lit, g: (0.58 + leaf.id * 0.18) * lit, b: (0.19 + leaf.id * 0.08) * lit };
  });
}

function gravel() {
  return build(512, 2.5, (u, v) => {
    // Cát mịn làm nền, sỏi vụn rải thưa, chỗ dày chỗ mỏng.
    const dust = fbm(u, v, 5, 60);
    const sand = fbm(u, v, 48, 66);
    const grit = worley(u, v, 58, 7, 1.2);
    const stone = worley(u, v, 30, 17, 1.25);
    const small = smooth(clamp01((0.52 - grit.d) * 5)) * (grit.id < 0.3 + dust * 0.7 ? 1 : 0);
    const large = smooth(clamp01((0.42 - stone.d) * 6)) * (stone.id > 0.62 ? 1 : 0);
    const h = sand * 0.35 + Math.max(small * (0.8 - grit.d) * 0.7, large * (1 - stone.d));
    const pebble = Math.max(small, large);
    const pale = large > small ? stone.id : grit.id * 2;
    const tone = (0.66 + sand * 0.3 + pebble * (pale - 0.75) * 0.35 + h * 0.16) * (0.82 + dust * 0.36);
    return { h, r: (0.8 - pebble * 0.08) * tone, g: (0.7 - pebble * 0.03) * tone, b: (0.53 + pebble * 0.05) * tone };
  });
}

function grass() {
  return build(256, 2, (u, v) => {
    const n = fbm(u, v, 24, 5);
    const big = fbm(u, v, 4, 90);
    const t = 0.5 + n * 0.7;
    return { h: n, r: (0.3 + big * 0.16) * t, g: (0.52 + big * 0.1) * t, b: 0.17 * t };
  });
}

const cache = new Map<string, Surface>();
const cached = (key: string, make: () => Surface) => {
  let s = cache.get(key);
  if (!s) { s = make(); cache.set(key, s); }
  return s;
};

export const surfaces = {
  stoneWall: () => cached('wall', () => blocks(5, 3, 2, [0.56, 0.54, 0.52])),
  stoneFloor: () => cached('floor', () => blocks(3, 3, 77, [0.5, 0.47, 0.43])),
  rock: () => cached('rock', rock),
  hedge: () => cached('hedge', hedge),
  gravel: () => cached('gravel', gravel),
  grass: () => cached('grass', grass),
};

export function canvasTexture(size: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d')!);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let glow: THREE.Texture | undefined;
export const glowTexture = () => (glow ??= canvasTexture(128, (c) => {
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.4)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.08)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
}));

/** Cụm lá có nền trong suốt, gắn lên hàng rào để viền không phẳng lì. */
let leaves: THREE.Texture | undefined;
export const leafTexture = () => (leaves ??= canvasTexture(256, (c) => {
  for (let i = 0; i < 90; i++) {
    const a = hash(i, 1, 5) * Math.PI * 2;
    const r = Math.sqrt(hash(i, 2, 5)) * 98;
    c.save();
    c.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
    c.rotate(hash(i, 3, 5) * Math.PI * 2);
    const l = 27 + hash(i, 4, 5) * 24;
    c.fillStyle = `hsl(${82 + hash(i, 5, 5) * 20} ${42 + hash(i, 7, 5) * 14}% ${l}%)`;
    c.beginPath();
    c.ellipse(0, 0, 17, 8, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = `hsl(95 40% ${l + 9}%)`;
    c.beginPath();
    c.moveTo(-15, 0);
    c.lineTo(15, 0);
    c.stroke();
    c.restore();
  }
}));
