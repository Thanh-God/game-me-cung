import * as THREE from 'three';
import { CELL, PILLAR } from '../../config';
import { DX, DY } from '../../maze/generate';
import type { LevelPlan } from '../../maze/placement';
import { createRng, type Rng } from '../../maze/rng';
import { chunked, type Copy } from '../chunks';
import { cornerPosts, wallFaces } from '../MazeMesh';
import { plantParts } from '../models';
import { leafTexture } from '../textures';
import { foliage } from './foliage';

const VARIANTS = 4;
const SEE = 34;

/** Nhiều tấm lá nhỏ xếp thành một mảng; mỗi tấm là một hình vuông hơi nghiêng. */
class Leaves {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly uv: number[] = [];
  private readonly color: number[] = [];
  private readonly index: number[] = [];
  private readonly q = new THREE.Quaternion();
  private readonly v = new THREE.Vector3();
  private readonly n = new THREE.Vector3();

  constructor(private readonly rng: Rng) {}

  /** `out` là hướng ra ngoài hàng rào; `light` là độ sáng, càng thụt vào trong càng tối. */
  add(at: THREE.Vector3, out: THREE.Vector3, size: number, light: number) {
    const { rng, q, v, n } = this;
    n.set(rng() - 0.5, rng() - 0.35, rng() - 0.5).multiplyScalar(1.1).add(out).normalize();
    q.setFromUnitVectors(v.set(0, 0, 1), n);
    const spin = rng() * Math.PI * 2;
    const base = this.position.length / 3;
    const warm = 0.85 + rng() * 0.3;
    // Pháp tuyến nghiêng về phía ngoài để cả mảng bắt sáng mềm như một khối.
    const soft = new THREE.Vector3(0, 0.35, 0).add(out).addScaledVector(n, 0.5).normalize();
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const c = Math.cos(spin);
      const s = Math.sin(spin);
      v.set((x * c - y * s) * size * 0.5, (x * s + y * c) * size * 0.5, 0).applyQuaternion(q).add(at);
      this.position.push(v.x, v.y, v.z);
      this.normal.push(soft.x, soft.y, soft.z);
      this.uv.push((x + 1) / 2, (y + 1) / 2);
      this.color.push(light * warm, light, light * (0.8 + rng() * 0.2));
    }
    this.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    g.setIndex(this.index);
    return g;
  }
}

/** Mảng lá phủ một mặt tường: gốc ở chân tường, +Z hướng ra lối đi. */
function panel(rng: Rng, height: number) {
  const leaves = new Leaves(rng);
  const at = new THREE.Vector3();
  const front = new THREE.Vector3(0, 0, 1);
  const up = new THREE.Vector3(0, 1, 0.25);
  const cols = 11;
  const rows = 8;
  for (let layer = 0; layer < 2; layer++) {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = ((c + rng()) / cols - 0.5) * (CELL - 0.15);
        const y = ((r + rng()) / rows) * (height - 0.1) + 0.05;
        const depth = layer ? 0.03 + rng() * 0.08 : -0.01 + rng() * 0.03;
        leaves.add(at.set(x, y, depth), front, 0.36 + rng() * 0.2, (layer ? 0.78 : 0.5) + rng() * 0.2 + (y / height) * 0.1);
      }
    }
  }
  // Viền trên lởm chởm cho mất đường cắt thẳng.
  for (let i = 0; i < 26; i++) {
    leaves.add(at.set(((i + rng()) / 26 - 0.5) * CELL, height - 0.03 + rng() * 0.13, -0.17 + rng() * 0.24), up, 0.36 + rng() * 0.2, 0.85 + rng() * 0.2);
  }
  return leaves.build();
}

/** Lá quấn quanh cột góc. */
function post(rng: Rng, height: number) {
  const leaves = new Leaves(rng);
  const at = new THREE.Vector3();
  const out = new THREE.Vector3();
  for (let i = 0; i < 64; i++) {
    const a = rng() * Math.PI * 2;
    out.set(Math.cos(a), 0, Math.sin(a));
    const edge = (PILLAR / 2) / Math.max(Math.abs(out.x), Math.abs(out.z));
    const top = i < 10;
    at.set(out.x * edge, top ? height + rng() * 0.12 : rng() * height, out.z * edge).multiply(new THREE.Vector3(top ? rng() : 1, 1, top ? rng() : 1));
    leaves.add(at, top ? new THREE.Vector3(0, 1, 0) : out.clone(), 0.38 + rng() * 0.18, (top ? 0.85 : 0.6) + rng() * 0.25);
  }
  return leaves.build();
}

/** Lớp lá phủ ngoài khối hàng rào. */
export function hedgeLeaves(plan: LevelPlan, height: number) {
  const rng = createRng(plan.seed ^ 0x1eaf);
  const real = plantParts('bloom').find((p) => p.material.name.startsWith('Leaves'))?.material;
  const material = foliage(real ?? new THREE.MeshStandardMaterial({ map: leafTexture(), alphaTest: 0.5, side: THREE.DoubleSide }));
  material.vertexColors = true;
  material.roughness = 0.75;
  const panels = Array.from({ length: VARIANTS }, () => panel(rng, height));
  const posts = [post(rng, height), post(rng, height)];
  const pick = <T>(all: T[]) => all[Math.floor(rng() * all.length)];
  const tint = () => new THREE.Color().setScalar(1.15 + rng() * 0.3);
  const copies: Copy[] = [
    ...wallFaces(plan).map((f) => ({
      geometry: pick(panels), material, tint: tint(),
      matrix: new THREE.Matrix4().makeRotationY(Math.atan2(-DX[f.dir], -DY[f.dir])).setPosition(f.x, 0, f.z),
    })),
    ...cornerPosts(plan).map(([x, z]) => ({
      geometry: pick(posts), material, tint: tint(),
      matrix: new THREE.Matrix4().makeRotationY(Math.floor(rng() * 4) * Math.PI / 2).setPosition(x, 0, z),
    })),
  ];
  return chunked(copies, CELL * 4, SEE);
}
