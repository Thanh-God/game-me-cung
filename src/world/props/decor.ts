import * as THREE from 'three';
import { CELL } from '../../config';
import { DX, DY } from '../../maze/generate';
import type { LevelPlan } from '../../maze/placement';
import { createRng, randInt } from '../../maze/rng';
import { roomCells } from '../../maze/rooms';
import { isDoor } from '../MazeMesh';
import { propParts, type PropId } from '../models';
import { mesh } from './parts';

type DecorId = Exclude<PropId, 'axe'>;
export interface Decor { id: DecorId; x: number; z: number; yaw: number }

/** Nửa bề rộng vùng chặn bước chân. */
export const DECOR_RADIUS: Record<DecorId, number> = { barrel: 0.33, apples: 0.33, crate: 0.35, bucket: 0.2, vase: 0.22, bag: 0.28 };
const BIG: DecorId[] = ['barrel', 'crate', 'barrel', 'apples', 'bag'];
const SMALL: DecorId[] = ['bucket', 'vase'];
/** Cách tâm ô chừng này, sát tường mà vẫn chừa lối đi giữa ô. */
const TO_WALL = 1.32;
const PER_ROOM = 2;

/** Bày thùng, hòm sát tường các phòng và vài ngõ cụt; cùng màn luôn ra cùng cách bày. */
export function placeDecor(plan: LevelPlan): Decor[] {
  const { maze, rooms, start, seed } = plan;
  const tools = [...plan.tools, ...plan.levers];
  const rng = createRng(seed ^ 0xdec0);
  const list: Decor[] = [];
  const put = (cells: number[], count: number) => {
    const faces = cells.flatMap((c) => [0, 1, 2, 3].filter((d) => maze.hasWall(c, d) && !isDoor(plan, c, d)).map((d) => ({ c, d })));
    for (let i = 0; i < count && faces.length; i++) {
      const { c, d } = faces.splice(randInt(rng, faces.length), 1)[0];
      const at = (id: DecorId, side: number) => list.push({
        id, x: maze.x(c) * CELL + DX[d] * TO_WALL + DY[d] * side, z: maze.y(c) * CELL + DY[d] * TO_WALL + DX[d] * side, yaw: rng() * 6.3,
      });
      at(BIG[randInt(rng, BIG.length)], -0.25);
      if (rng() < 0.6) at(SMALL[randInt(rng, SMALL.length)], 0.4);
    }
  };
  // Phòng để rìu đã có đống củi.
  for (const room of rooms) {
    const cells = roomCells(maze, room);
    if (!plan.tools.some((t) => t.kind === 'axe' && cells.includes(t.cell))) put(cells.filter((c) => !tools.some((t) => t.cell === c)), PER_ROOM);
  }
  const deadEnds = Array.from({ length: maze.size }, (_, c) => c)
    .filter((c) => c !== start && maze.exits(c).length === 1 && !tools.some((t) => t.cell === c));
  for (const c of deadEnds) if (rng() < 0.3) put([c], 1);
  return list;
}

/** Mỗi món một lưới riêng để món ở xa không phải vẽ và tính bóng; chung hình khối và vật liệu. */
export function decorMeshes(list: Decor[]) {
  const paints = new Map<THREE.Material, THREE.Material>();
  return list.flatMap(({ id, x, z, yaw }) => propParts(id).map(({ geometry, material }) => {
    if (!paints.has(material)) paints.set(material, material.clone());
    const o = mesh(geometry, paints.get(material)!, x, 0, z);
    o.rotation.y = yaw;
    o.receiveShadow = true;
    return o;
  }));
}
