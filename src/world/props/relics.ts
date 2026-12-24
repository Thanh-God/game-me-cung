import * as THREE from 'three';
import type { LevelPlan } from '../../maze/placement';
import { createRng } from '../../maze/rng';
import { box } from '../MazeMesh';
import { surfaces } from '../textures';
import { mesh } from './parts';
import { statueSpots } from './statues';

/** Chậu lửa cao chừng này; ngọn lửa và đèn đặt ngay trên miệng. */
const BOWL = 1.02;

/** Chỗ các chậu lửa, để phần chiếu sáng của hầm thắp cùng đuốc tường. */
export const brazierSpots = (plan: LevelPlan) => statueSpots(plan).filter((s) => s.kind === 0).map(({ x, z }) => new THREE.Vector3(x, BOWL, z));

function brazier(iron: THREE.Material, stone: THREE.Material) {
  const coal = new THREE.MeshStandardMaterial({ color: 0x1c1210, emissive: 0xff4a10, emissiveIntensity: 1.6, roughness: 1, flatShading: true });
  const profile = [[0.1, 0], [0.34, 0.08], [0.46, 0.24], [0.5, 0.34], [0.44, 0.34], [0.36, 0.2]].map(([r, y]) => new THREE.Vector2(r, y));
  const parts = [mesh(new THREE.LatheGeometry(profile, 14), iron, 0, BOWL - 0.34), mesh(box(0.8, 0.14, 0.8, 1.4), stone, 0, 0.07)];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.72, 6), iron, Math.cos(a) * 0.24, 0.42, Math.sin(a) * 0.24);
    leg.rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25);
    parts.push(leg);
  }
  for (let i = 0; i < 7; i++) {
    const lump = mesh(new THREE.DodecahedronGeometry(0.12), coal, Math.cos(i * 2.4) * 0.2, BOWL - 0.07, Math.sin(i * 2.4) * 0.2);
    lump.castShadow = false;
    parts.push(lump);
  }
  return parts;
}

/** Cột gãy với khúc trên nằm lăn bên cạnh. */
function brokenColumn(stone: THREE.Material) {
  const drum = (r: number, h: number) => {
    const g = new THREE.CylinderGeometry(r, r * 1.05, h, 12, 1);
    return new THREE.Mesh(g, stone);
  };
  const base = mesh(box(1, 0.2, 1, 1.4), stone, 0, 0.1);
  const shaft = drum(0.34, 1.15);
  shaft.position.y = 0.77;
  const chip = drum(0.33, 0.26);
  chip.position.set(0.05, 1.42, 0.02);
  chip.rotation.set(0.24, 0.5, -0.18);
  const fallen = drum(0.32, 0.8);
  fallen.position.set(0.1, 0.32, 0.72);
  fallen.rotation.set(0, 0.3, Math.PI / 2);
  return [base, shaft, chip, fallen];
}

/** Quan tài đá, nắp bị đẩy lệch. */
function tomb(stone: THREE.Material, dark: THREE.Material) {
  const lid = mesh(box(0.98, 0.16, 1.9, 1.4), stone, 0.14, 0.86, 0.08);
  lid.rotation.y = 0.16;
  const ridge = mesh(box(0.42, 0.1, 1.5, 1.4), stone, 0.14, 0.98, 0.08);
  ridge.rotation.y = 0.16;
  return [mesh(box(1.05, 0.14, 1.95, 1.4), stone, 0, 0.07), mesh(box(0.86, 0.64, 1.74, 1.4), stone, 0, 0.46), mesh(box(0.7, 0.02, 1.58, 1), dark, 0, 0.785), lid, ridge];
}

/** Vòm đá nhỏ với một phiến khắc ở giữa. */
function shrine(stone: THREE.Material, dark: THREE.Material) {
  const parts = [mesh(box(1.1, 0.16, 0.9, 1.4), stone, 0, 0.08), mesh(box(1.16, 0.24, 0.56, 1.4), stone, 0, 1.86), mesh(box(0.62, 1.3, 0.12, 1), dark, 0, 0.85)];
  for (const x of [-0.42, 0.42]) parts.push(mesh(box(0.22, 1.6, 0.42, 1.4), stone, x, 0.94));
  parts.push(mesh(box(0.7, 0.16, 0.44, 1.4), stone, 0, 2.05));
  return parts;
}

/** Mỗi phòng trong hầm có một vật lớn khác nhau làm mốc: chậu lửa, cột gãy, quan tài đá, bàn thờ. */
export function buildRelics(plan: LevelPlan) {
  const rng = createRng(plan.seed ^ 0x7e11);
  const stone = new THREE.MeshStandardMaterial({ ...surfaces.rock(), roughness: 0.85, color: 0xcfc6b6 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x35302d, roughness: 0.55, metalness: 0.6, side: THREE.DoubleSide });
  const dark = new THREE.MeshStandardMaterial({ color: 0x14100e, roughness: 1 });
  const group = new THREE.Group();
  for (const { x, z, kind } of statueSpots(plan)) {
    const at = new THREE.Group();
    at.position.set(x, 0, z);
    // Xoay theo trục để vùng chặn bước chân khớp với hình.
    at.rotation.y = Math.floor(rng() * 2) * Math.PI;
    at.add(...[() => brazier(iron, stone), () => brokenColumn(stone), () => tomb(stone, dark), () => shrine(stone, dark)][kind]());
    at.traverse((o) => { o.receiveShadow = true; });
    group.add(at);
  }
  return group;
}

/** Nửa bề rộng vùng chặn theo x và z của từng loại mốc. */
export const RELIC_SIZE: [number, number][] = [[0.48, 0.48], [0.5, 0.5], [0.52, 0.95], [0.55, 0.42]];
