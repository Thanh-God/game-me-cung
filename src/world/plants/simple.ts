import * as THREE from 'three';
import { CELL } from '../../config';
import { DX, DY } from '../../maze/generate';
import type { LevelPlan } from '../../maze/placement';
import { createRng } from '../../maze/rng';
import { wallFaces } from '../MazeMesh';
import { surfaces } from '../textures';
import type { Plants } from './nature';

/** Cây cỏ dựng bằng mã, dùng khi không tải được mô hình. */
export function simplePlants(plan: LevelPlan): Plants {
  const group = new THREE.Group();
  const rng = createRng(plan.seed ^ 0x51a7);
  const faces = wallFaces(plan);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  const color = new THREE.Color();
  /** Điểm cạnh chân một mặt tường: `side` dọc theo tường, `out` cách tường. */
  const beside = (f: (typeof faces)[number], side: number, out: number, y: number) =>
    v.set(f.x - DX[f.dir] * out + DY[f.dir] * side, y, f.z - DY[f.dir] * out + DX[f.dir] * side);

  // Cỏ và hoa mọc sát chân hàng rào.
  const blade = new THREE.ConeGeometry(0.018, 0.3, 3);
  blade.translate(0, 0.15, 0);
  const grass = new THREE.InstancedMesh(blade, new THREE.MeshStandardMaterial({ roughness: 1 }), faces.length * 26);
  for (let i = 0; i < grass.count; i++) {
    beside(faces[Math.floor(i / 26)], (rng() - 0.5) * 3.4, rng() * rng() * 0.42, 0);
    q.setFromEuler(e.set((rng() - 0.5) * 0.7, rng() * 6.3, (rng() - 0.5) * 0.7));
    grass.setMatrixAt(i, m.compose(v, q, s.setScalar(0.6 + rng() * 0.8)));
    grass.setColorAt(i, color.setHSL(0.23 + rng() * 0.06, 0.5, 0.2 + rng() * 0.16));
  }
  grass.receiveShadow = true;
  grass.frustumCulled = false;
  group.add(grass);

  const petals = new THREE.SphereGeometry(0.075, 7, 5);
  petals.scale(1, 0.55, 1);
  const flowerCount = faces.length * 3;
  const flowers = new THREE.InstancedMesh(petals, new THREE.MeshStandardMaterial({ roughness: 0.7 }), flowerCount);
  const stems = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.008, 0.01, 1, 4), new THREE.MeshStandardMaterial({ color: 0x4d7a2c }), flowerCount);
  const hues = [0.94, 0.13, 0.76, 0.02, 0.6];
  let hue = 0;
  let cluster = 0;
  for (let i = 0; i < flowerCount; i++) {
    if (i % 3 === 0) { hue = hues[Math.floor(rng() * hues.length)]; cluster = (rng() - 0.5) * 2.6; }
    const h = 0.2 + rng() * 0.24;
    beside(faces[Math.floor(i / 3)], cluster + (rng() - 0.5) * 0.5, 0.12 + rng() * 0.26, h);
    flowers.setMatrixAt(i, m.compose(v, q.identity(), s.setScalar(0.8 + rng() * 0.7)));
    flowers.setColorAt(i, color.setHSL(hue, 0.95, 0.42 + rng() * 0.14));
    v.y = h / 2;
    stems.setMatrixAt(i, m.compose(v, q, s.set(1, h, 1)));
  }
  flowers.frustumCulled = stems.frustumCulled = false;
  group.add(flowers, stems);

  // Cây quanh vườn, cũng là mốc giúp định hướng.
  const w = plan.maze.width * CELL;
  const h = plan.maze.height * CELL;
  const count = 70;
  const crown = new THREE.IcosahedronGeometry(1, 2);
  const pos = crown.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    v.multiplyScalar(1 + 0.12 * Math.sin(v.x * 7) * Math.sin(v.y * 6 + 1) * Math.sin(v.z * 8));
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  crown.computeVertexNormals();
  const crownUv = crown.attributes.uv;
  for (let i = 0; i < crownUv.count; i++) crownUv.setXY(i, crownUv.getX(i) * 6, crownUv.getY(i) * 3);
  const crowns = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ ...surfaces.hedge(), roughness: 0.9 }), count * 3);
  const trunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.25, 0.38, 5, 8), new THREE.MeshStandardMaterial({ color: 0x5b4230, roughness: 1 }), count);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const edge = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
    const x = w / 2 - CELL / 2 + Math.cos(a) * edge * (w / 2 + 7 + rng() * 16);
    const z = h / 2 - CELL / 2 + Math.sin(a) * edge * (h / 2 + 7 + rng() * 16);
    const size = 1.8 + rng() * 1.8;
    trunks.setMatrixAt(i, m.makeTranslation(x, 2.5, z));
    // Xen kẽ vài cây bách cao như ngọn lửa, vừa hợp khu vườn vừa hợp bầu trời đêm.
    const cypress = i % 7 === 3;
    for (let k = 0; k < 3; k++) {
      if (cypress) {
        const width = 1.5 - k * 0.42;
        v.set(x + Math.sin(k * 2.1) * 0.25, 3.6 + k * 3.1, z);
        m.compose(v, q.setFromEuler(e.set(0, rng() * 6, 0.05 * (k - 1))), s.set(width, 3.4 - k * 0.3, width));
      } else {
        v.set(x + (rng() - 0.5) * size, 4.8 + k * size * 0.55, z + (rng() - 0.5) * size);
        m.compose(v, q.setFromEuler(e.set(rng() * 6, rng() * 6, 0)), s.setScalar(size * (1.1 - k * 0.2)));
      }
      crowns.setMatrixAt(i * 3 + k, m);
      crowns.setColorAt(i * 3 + k, color.setHSL(0.24 + rng() * 0.06, 0.25, cypress ? 0.5 : 0.7 + rng() * 0.2));
    }
  }
  crowns.frustumCulled = trunks.frustumCulled = false;
  group.add(crowns, trunks);

  return { group, update() {} };
}
