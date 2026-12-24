import * as THREE from 'three';
import { CELL } from '../../config';
import { DX, DY } from '../../maze/generate';
import type { LevelPlan } from '../../maze/placement';
import { createRng, randInt } from '../../maze/rng';
import { chunked, type Copy } from '../chunks';
import { wallFaces } from '../MazeMesh';
import { plantParts, type PlantId } from '../models';
import { foliage } from './foliage';

export interface Plants { group: THREE.Group; update(focus: THREE.Vector3): void }
export interface Plant { id: PlantId; x: number; z: number; yaw: number; size: number }

/** Cây nhỏ ở xa hơn mức này đã bị hàng rào che nên không vẽ. */
const SEE_GROUND = 16;
/** Cây nhỏ chỉ mọc trong khoảng này tính từ chân hàng rào, để lòng đường trống. */
export const PLANT_REACH = 0.5;

/** Cỏ, hoa, bụi sát chân hàng rào. */
export function placeGround(plan: LevelPlan): Plant[] {
  const rng = createRng(plan.seed ^ 0x9a4d);
  const list: Plant[] = [];
  const pick = <T>(all: T[]) => all[randInt(rng, all.length)];
  for (const f of wallFaces(plan)) {
    const put = (id: PlantId, side: number, out: number, size: number) => list.push({
      id, x: f.x - DX[f.dir] * out + DY[f.dir] * side, z: f.z - DY[f.dir] * out + DX[f.dir] * side, yaw: rng() * 6.3, size: size * (0.75 + rng() * 0.5),
    });
    for (let i = 0; i < 5; i++) put('grass', (rng() - 0.5) * 3.3, 0.04 + rng() * 0.2, 0.3);
    if (rng() < 0.5) put('wisp', (rng() - 0.5) * 3, 0.08 + rng() * 0.2, 0.34);
    // Mỗi mặt tường có nhiều nhất một cụm, cho mỗi góc vườn một vẻ.
    const spot = (rng() - 0.5) * 2.4;
    const kind = rng();
    if (kind < 0.22) {
      const id = pick<PlantId>(['lily', 'cluster']);
      for (let i = 0; i < 3; i++) put(id, spot + (i - 1) * 0.38, 0.14 + rng() * 0.2, id === 'lily' ? 0.33 : 0.28);
    } else if (kind < 0.37) put('bloom', spot, 0.26, 0.55);
    else if (kind < 0.47) put('fern', spot, 0.3, 0.13);
    else if (kind < 0.6) for (let i = 0; i < 2; i++) put('clover', spot + i * 0.4, 0.16 + rng() * 0.15, 0.5);
    else if (kind < 0.7) put('mushroom', spot, 0.26, 0.95);
  }
  return list;
}

/** Rừng cây ngoài vườn; hai phía đối nhau có cây lá đỏ khác thường làm mốc định hướng. */
export function placeTrees(plan: LevelPlan): Plant[] {
  const rng = createRng(plan.seed ^ 0x7ee5);
  const w = plan.maze.width * CELL;
  const h = plan.maze.height * CELL;
  const list: Plant[] = [];
  const around = (a: number, out: number, id: PlantId, size: number) => {
    const edge = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
    list.push({
      id, x: (w - CELL) / 2 + Math.cos(a) * edge * (w / 2 + out), z: (h - CELL) / 2 + Math.sin(a) * edge * (h / 2 + out), yaw: rng() * 6.3, size,
    });
  };
  const kinds: PlantId[] = ['oak1', 'oak2', 'oak3', 'oak1', 'pine1', 'pine2'];
  const count = Math.round((w + h) / 2.4);
  for (let i = 0; i < count; i++) {
    const a = ((i + rng() * 0.7) / count) * Math.PI * 2;
    around(a, 5 + rng() * 14, kinds[randInt(rng, kinds.length)], 1.15 + rng() * 0.55);
    if (rng() < 0.5) around(a + 0.03, 3.5 + rng() * 5, rng() < 0.7 ? 'bloom' : 'rock', 1 + rng() * 0.8);
  }
  const turn = rng() * 1.2;
  for (const side of [0, 2]) around(turn + side * (Math.PI / 2) + rng() * 0.6, 9, 'maple', 0.75);
  return list;
}

/** Vườn cây từ mô hình; `null` nếu chưa tải được. */
export function naturePlants(plan: LevelPlan): Plants | null {
  if (!plantParts('grass').length) return null;
  const rng = createRng(plan.seed ^ 0xc010);
  const paints = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  const paint = (source: THREE.MeshStandardMaterial) => {
    let made = paints.get(source);
    if (!made) paints.set(source, made = /Leaves|Flowers|Grass/.test(source.name) ? foliage(source) : source.clone());
    return made;
  };
  const up = new THREE.Vector3(0, 1, 0);
  const copies = (list: Plant[]) => list.flatMap((p): Copy[] => {
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(p.x, 0, p.z), new THREE.Quaternion().setFromAxisAngle(up, p.yaw), new THREE.Vector3().setScalar(p.size));
    const tint = new THREE.Color().setScalar(0.95 + rng() * 0.4);
    return plantParts(p.id).map(({ geometry, material }) => ({ geometry, material: paint(material), matrix, tint }));
  });
  const ground = chunked(copies(placeGround(plan)), CELL * 4, SEE_GROUND);
  const trees = chunked(copies(placeTrees(plan)), CELL * 8, Infinity);
  const group = new THREE.Group();
  group.add(ground.group, trees.group);
  return { group, update: ground.update };
}
