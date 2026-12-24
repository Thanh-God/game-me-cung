import * as THREE from 'three';
import { CELL } from '../../config';
import { DX, DY } from '../../maze/generate';
import type { LevelPlan } from '../../maze/placement';
import { createRng, randInt, type Rng } from '../../maze/rng';
import { chunked, type Copy } from '../chunks';
import { wallFaces, type WallFace } from '../MazeMesh';
import { regionTint } from '../mood';

const VARIANTS = 4;
const SEE = 17;

/** Một bụi dây rủ trên mặt tường: gốc ở chân tường, +Z hướng ra lối đi. */
export function vineGeometry(rng: Rng, height: number) {
  const position: number[] = [];
  const normal: number[] = [];
  const color: number[] = [];
  const paint = new THREE.Color();
  const tri = (points: THREE.Vector3[], out: THREE.Vector3, hue: number, light: number) => {
    paint.setHSL(hue, 0.5, light);
    for (const p of points) {
      position.push(p.x, p.y, Math.max(0.015, p.z));
      normal.push(out.x, out.y, out.z);
      color.push(paint.r, paint.g, paint.b);
    }
  };
  const leaf = (at: THREE.Vector3, size: number, side: number) => {
    // Lá bầu gập theo gân giữa, mũi lá chúc xuống.
    const lean = side * (0.5 + rng() * 0.7);
    const along = new THREE.Vector3(Math.sin(lean), -Math.cos(lean), 0.25 + rng() * 0.45).normalize();
    const across = new THREE.Vector3(Math.cos(lean), Math.sin(lean), 0);
    const tip = at.clone().addScaledVector(along, size);
    const hue = 0.28 + rng() * 0.08;
    const light = 0.08 + rng() * 0.09;
    for (const s of [-1, 1]) {
      const edge = (down: number, wide: number) => {
        const p = at.clone().addScaledVector(along, size * down).addScaledVector(across, s * size * wide);
        p.z += size * 0.14;
        return p;
      };
      const [upper, lower] = [edge(0.16, 0.42), edge(0.6, 0.36)];
      const out = new THREE.Vector3(across.x * s * -0.35, 0.25 + across.y * s * -0.35, 1).normalize();
      // Hai nửa lá đối xứng nên phải đảo chiều để mặt trước luôn quay ra ngoài.
      const face = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => tri(s > 0 ? [a, c, b] : [a, b, c], out, hue, light * (s > 0 ? 1.15 : 0.9));
      face(at, upper, lower);
      face(at, lower, tip);
    }
  };
  const middle = (rng() - 0.5) * 1.4;
  const strands = 6 + randInt(rng, 4);
  for (let i = 0; i < strands; i++) {
    const long = height * (0.25 + rng() * 0.6);
    let x = THREE.MathUtils.clamp(middle + (rng() - 0.5) * 1.9, -1.5, 1.5);
    let at = new THREE.Vector3(x, height - 0.02, 0.05);
    let drift = (rng() - 0.5) * 0.3;
    for (let down = 0.1, k = 0; down < long; down += 0.1, k++) {
      drift = THREE.MathUtils.clamp(drift + (rng() - 0.5) * 0.3, -0.5, 0.5);
      x = THREE.MathUtils.clamp(x + drift * 0.1, -1.6, 1.6);
      const next = new THREE.Vector3(x, height - 0.02 - down, 0.045 + rng() * 0.025);
      const w = 0.011 * (1 - down / long) + 0.004;
      const [a, b, c, d] = [[at, -w], [at, w], [next, w], [next, -w]].map(([p, s]) => (p as THREE.Vector3).clone().setX((p as THREE.Vector3).x + (s as number)));
      const front = new THREE.Vector3(0, 0, 1);
      tri([a, d, c], front, 0.2, 0.07);
      tri([a, c, b], front, 0.2, 0.08);
      // Lá nhỏ dần về phía ngọn.
      const size = (0.17 - 0.08 * (down / long)) * (0.8 + rng() * 0.4);
      leaf(next, size, k % 2 ? 1 : -1);
      if (rng() < 0.45) leaf(next, size * 0.8, k % 2 ? -1 : 1);
      at = next;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return g;
}

/** Mặt tường có dây leo: rậm ở khu đá xanh rêu, lác đác nơi khác; chừa chỗ treo đuốc, cần gạt và công cụ. */
export function vineFaces(plan: LevelPlan, taken: WallFace[]) {
  const rng = createRng(plan.seed ^ 0x71e5);
  const region = regionTint(plan);
  const busy = [...plan.levers, ...plan.tools].map(({ cell, dir }) => [(plan.maze.x(cell) + DX[dir] / 2) * CELL, (plan.maze.y(cell) + DY[dir] / 2) * CELL]);
  return wallFaces(plan).filter((f) => {
    const tint = region(f.x, f.z);
    const chosen = rng() < (tint.g > tint.r * 1.05 ? 0.6 : 0.1);
    return chosen && !taken.some((t) => t.x === f.x && t.z === f.z && t.dir === f.dir) && !busy.some(([x, z]) => Math.hypot(x - f.x, z - f.z) < 0.6);
  });
}

export function buildVines(plan: LevelPlan, height: number, taken: WallFace[]) {
  const rng = createRng(plan.seed ^ 0x1eaf);
  const shapes = Array.from({ length: VARIANTS }, () => vineGeometry(rng, height));
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide });
  return chunked(vineFaces(plan, taken).map((f): Copy => ({
    geometry: shapes[randInt(rng, VARIANTS)], material, tint: new THREE.Color().setScalar(0.85 + rng() * 0.3),
    matrix: new THREE.Matrix4().makeRotationY(Math.atan2(-DX[f.dir], -DY[f.dir])).setPosition(f.x, 0, f.z),
  })), CELL * 3, SEE, true);
}
