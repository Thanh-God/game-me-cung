import * as THREE from 'three';
import { CELL } from '../../config';
import type { LevelPlan } from '../../maze/placement';
import { roomCells } from '../../maze/rooms';
import * as animals from '../creatures/models';
import { box } from '../MazeMesh';
import { mesh } from './parts';

/** Nửa bề rộng bệ tượng. */
export const PLINTH = 0.5;

/** Mỗi phòng trống có một mốc khác nhau để nhớ đường; trong vườn, `kind` 0 là đài nước. */
export function statueSpots({ maze, rooms, well }: LevelPlan) {
  return rooms.filter((r) => !well || !roomCells(maze, r).includes(well.cell))
    .map((r, i) => ({ x: (r.x + 0.5) * CELL, z: (r.y + 0.5) * CELL, kind: i % 4 }));
}

export function buildStatues(plan: LevelPlan, stone: THREE.Material) {
  const group = new THREE.Group();
  const marble = new THREE.MeshStandardMaterial({ color: 0xc9c6b8, roughness: 0.8 });
  const paint: animals.Paint = { skin: marble, eyes: new THREE.MeshBasicMaterial({ color: 0x4c4a44 }) };
  for (const { x, z, kind } of statueSpots(plan)) {
    if (kind === 0) continue;
    const at = new THREE.Group();
    at.position.set(x, 0, z);
    at.rotation.y = kind * 1.57 + 0.4;
    at.add(mesh(box(1, 0.16, 1, 1.5), stone, 0, 0.08), mesh(box(0.78, 0.8, 0.78, 1.5), stone, 0, 0.56), mesh(box(0.94, 0.12, 0.94, 1.5), stone, 0, 1.02));
    let figure: THREE.Group;
    let scale: number;
    if (kind === 1) {
      const bird = animals.owl(paint);
      animals.poseWings(bird, 1, 0);
      figure = bird.group;
      scale = 4.4;
    } else {
      figure = (kind === 2 ? animals.fox(paint) : animals.rabbit(paint, 0xffffff)).group;
      scale = kind === 2 ? 1.5 : 3;
    }
    figure.scale.setScalar(scale);
    figure.updateMatrixWorld(true);
    // Đặt chân tượng đúng mặt bệ dù mô hình gốc cao thấp thế nào.
    figure.position.y = 1.08 - new THREE.Box3().setFromObject(figure).min.y;
    at.add(figure);
    at.traverse((o) => { o.castShadow = o.receiveShadow = true; });
    group.add(at);
  }
  return group;
}
