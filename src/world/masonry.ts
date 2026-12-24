import * as THREE from 'three';
import { CELL, PILLAR, WALL_THICKNESS } from '../config';
import { DX, DY } from '../maze/generate';
import type { LevelPlan } from '../maze/placement';
import { createRng, type Rng } from '../maze/rng';
import { chunked, type Copy } from './chunks';
import { cornerPosts, wallFaces } from './MazeMesh';
import { regionTint } from './mood';

const VARIANTS = 5;
/** Xa hơn mức này thì bóng tối đã nuốt hết chi tiết, chỉ cần lõi tường. */
const SEE = 17;
/** Mặt vữa thụt vào so với mặt tường; mặt đá nằm đúng chỗ mặt tường cũ để đồ treo không bị nuốt. */
export const MORTAR = 0.07;
const GAP = 0.016;

/** Gom các viên đá thành một hình khối. */
class Stones {
  private readonly position: number[] = [];
  private readonly uv: number[] = [];
  private readonly color: number[] = [];

  constructor(private readonly rng: Rng) {}

  /**
   * Một viên đá vát cạnh, sứt mẻ nhẹ: chiếm ô [x0..x1] × [y0..y1], đáy ở `back`, mặt ở khoảng `front`.
   * `place` đưa từ hệ tọa độ của mặt tường ra hệ của mảng. Bỏ `sides` nếu mạch vữa hẹp không nhìn thấy hông đá.
   */
  add(x0: number, x1: number, y0: number, y1: number, back: number, front: number, damp: number, place: (v: THREE.Vector3) => THREE.Vector3, sides = true) {
    const { rng } = this;
    const j = (n: number) => (rng() - 0.5) * n;
    const bevel = () => 0.022 + rng() * 0.028;
    const corners = [[x0, y0, 1, 1], [x1, y0, -1, 1], [x1, y1, -1, -1], [x0, y1, 1, -1]];
    const rim = corners.map(([x, y, sx, sy]) => new THREE.Vector3(x + sx * GAP + j(0.014), y + sy * GAP + j(0.014), back));
    const waist = rim.map((v) => new THREE.Vector3(v.x, v.y, front - 0.026 + j(0.01)));
    const face = corners.map(([, , sx, sy], i) => new THREE.Vector3(rim[i].x + sx * bevel(), rim[i].y + sy * bevel(), front + j(0.014)));
    const heart = new THREE.Vector3((x0 + x1) / 2 + j(0.1), (y0 + y1) / 2 + j(0.06), front + rng() * 0.012);
    const shift = [rng(), rng()];
    const tone = 0.72 + rng() * 0.42;
    const warm = 1 + j(0.14);
    const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, light: number) => {
      this.tri([a, b, c], shift, tone * light, warm, damp, place);
      this.tri([a, c, d], shift, tone * light, warm, damp, place);
    };
    for (let i = 0; i < 4; i++) {
      const k = (i + 1) % 4;
      if (sides) quad(rim[i], rim[k], waist[k], waist[i], 0.5);
      // Cạnh trên hay bị mòn sáng, cạnh dưới đọng bụi tối.
      quad(waist[i], waist[k], face[k], face[i], i === 2 ? 1.18 : i === 0 ? 0.75 : 0.95);
      this.tri([face[i], face[k], heart], shift, tone, warm, damp, place);
    }
  }

  private tri(points: THREE.Vector3[], [u, v]: number[], light: number, warm: number, damp: number, place: (v: THREE.Vector3) => THREE.Vector3) {
    for (const p of points) {
      // Chân tường ẩm nên ngả rêu.
      const moss = damp * Math.max(0, 1 - p.y / 0.9);
      this.uv.push(p.x / 1.3 + p.z + u, p.y / 1.3 + p.z + v);
      this.color.push(light * warm * (1 - moss * 0.45), light * (1 - moss * 0.12), (light / warm) * (1 - moss * 0.55));
      const at = place(p.clone());
      this.position.push(at.x, at.y, at.z);
    }
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    g.computeVertexNormals();
    return g;
  }
}

/** Chia một đoạn thành các khúc dài ngắn khác nhau, khoảng `size` mỗi khúc. */
function split(rng: Rng, length: number, size: number) {
  const parts = Array.from({ length: Math.max(1, Math.round(length / size)) }, () => 0.7 + rng() * 0.6);
  const sum = parts.reduce((a, b) => a + b, 0);
  let at = 0;
  return parts.map((p) => [at, at += (p / sum) * length]);
}

/** Mảng đá phủ một mặt tường: gốc ở chân tường, +Z hướng ra lối đi. */
function panel(rng: Rng, height: number) {
  const stones = new Stones(rng);
  const width = CELL - PILLAR;
  const damp = rng();
  split(rng, height, 0.42).forEach(([y0, y1], row) => {
    for (const [x0, x1] of split(rng, width, row % 2 ? 0.68 : 0.8)) {
      // Thỉnh thoảng một ô lớn được chèn bằng hai viên nhỏ chồng nhau.
      const cuts = rng() < 0.14 ? [[y0, (y0 + y1) / 2], [(y0 + y1) / 2, y1]] : [[y0, y1]];
      for (const [a, b] of cuts) stones.add(x0 - width / 2, x1 - width / 2, a, b, -MORTAR, -0.012 + rng() * 0.016, damp, (v) => v);
    }
  });
  return stones.build();
}

/** Một mảng tường riêng lẻ, cùng kiểu với tường thường. */
export const stonePanel = (seed: number, height: number) => panel(createRng(seed), height);

/** Cột góc xếp bằng các khối lớn. */
function post(rng: Rng, height: number) {
  const stones = new Stones(rng);
  const half = PILLAR / 2;
  const damp = rng();
  for (const [y0, y1] of split(rng, height, 0.52)) {
    for (let side = 0; side < 4; side++) {
      const turn = side * Math.PI / 2;
      stones.add(-half, half, y0, y1, half - MORTAR, half + 0.004, damp, (v) => v.applyAxisAngle(THREE.Object3D.DEFAULT_UP, turn));
    }
  }
  return stones.build();
}

/** Lớp đá xếp nổi phủ ngoài lõi tường. */
export function stoneCourses(plan: LevelPlan, height: number, material: THREE.MeshStandardMaterial) {
  const rng = createRng(plan.seed ^ 0x57ed);
  const panels = Array.from({ length: VARIANTS }, () => panel(rng, height));
  const posts = Array.from({ length: 3 }, () => post(rng, height));
  const pick = <T>(all: T[]) => all[Math.floor(rng() * all.length)];
  const region = regionTint(plan);
  const tint = (x: number, z: number) => region(x, z).multiplyScalar(0.92 + rng() * 0.16);
  const copies: Copy[] = [
    ...wallFaces(plan).map((f) => ({
      geometry: pick(panels), material, tint: tint(f.x, f.z),
      matrix: new THREE.Matrix4().makeRotationY(Math.atan2(-DX[f.dir], -DY[f.dir])).setPosition(f.x, 0, f.z),
    })),
    ...cornerPosts(plan).map(([x, z]) => ({
      geometry: pick(posts), material, tint: tint(x, z),
      matrix: new THREE.Matrix4().makeRotationY(Math.floor(rng() * 4) * Math.PI / 2).setPosition(x, 0, z),
    })),
  ];
  return chunked(copies, CELL * 3, SEE);
}

/** Nền dưới mạch đá sàn và trên mạch đá trần. */
export const BED = 0.06;

/**
 * Mảng phiến đá lát một ô sàn hoặc trần. Phiến ở mép thò sang ô bên theo đúng khoảng `edges`
 * chung cho mọi mảng, nên các mảng cài răng vào nhau và không lộ đường kẻ theo ô.
 */
function slabs(rng: Rng, rows: number[][], edges: number[], size: number, top: number, rough: number, place: (v: THREE.Vector3) => THREE.Vector3) {
  const stones = new Stones(rng);
  rows.forEach(([y0, y1], row) => {
    for (const [x0, x1] of split(rng, CELL, size)) {
      const shift = edges[row] - CELL / 2;
      stones.add(x0 + shift, x1 + shift, y0 - CELL / 2, y1 - CELL / 2, -BED, top - rng() * rough, 0, place, false);
    }
  });
  return stones.build();
}

/** Sàn và trần lát phiến đá, thay cho mặt phẳng dán ảnh. */
export function stoneSlabs(plan: LevelPlan, height: number, material: THREE.Material) {
  const { maze, routes } = plan;
  const rng = createRng(plan.seed ^ 0xf100);
  const layout = (size: number) => {
    const rows = split(rng, CELL, size);
    return { rows, edges: rows.map((_, i) => (i % 2 ? 0.05 : -0.25) + rng() * 0.2) };
  };
  const below = layout(0.8);
  const above = layout(1.05);
  const floors = Array.from({ length: 3 }, () => slabs(rng, below.rows, below.edges, 0.95, -0.004, 0.008, (v) => v.set(v.x, v.z, -v.y)));
  const ceilings = Array.from({ length: 2 }, () => slabs(rng, above.rows, above.edges, 1.3, 0, 0.026, (v) => v.set(v.x, -v.z, v.y)));
  const pick = <T>(all: T[]) => all[Math.floor(rng() * all.length)];
  const region = regionTint(plan);
  const cells = [
    ...Array.from({ length: maze.size }, (_, c) => [maze.x(c), maze.y(c)]),
    // Thêm một ô ngay ngoài mỗi cửa ra.
    ...routes.map((r) => [maze.x(r.cell) + DX[r.dir], maze.y(r.cell) + DY[r.dir]]),
  ];
  return chunked(cells.flatMap(([x, y]): Copy[] => [
    { geometry: pick(floors), color: 0xd9cec0, y: 0 }, { geometry: pick(ceilings), color: 0xa39a92, y: height },
  ].map(({ geometry, color, y: at }) => ({
    geometry, material, matrix: new THREE.Matrix4().makeTranslation(x * CELL, at, y * CELL), 
    tint: region(x * CELL, y * CELL).multiply(new THREE.Color(color)).multiplyScalar(0.94 + rng() * 0.12),
  }))), CELL * 3, SEE, true);
}

/** Lõi vữa mỏng hơn tường thật một chút ở mỗi bên. */
export const MORTAR_CORE = { thickness: WALL_THICKNESS - MORTAR * 2, pillar: PILLAR - MORTAR * 2 };
