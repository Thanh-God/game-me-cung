import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { CELL } from '../config';
import type { LevelPlan } from '../maze/placement';
import { createRng, type Rng } from '../maze/rng';
import { chunked, type Copy } from './chunks';

const VARIANTS = 5;
const SEE = 16;
const PER_CELL = 64;
const COLORS = [0xb9ab93, 0x9c9284, 0xcfc4ae, 0x85796a, 0xa88f72];

/** Một ô sỏi: viên nhỏ dẹt nằm chìm nửa trong đất, dồn nhiều về hai mép lối đi. */
function patch(rng: Rng) {
  const stones: THREE.BufferGeometry[] = [];
  const m = new THREE.Matrix4();
  const color = new THREE.Color();
  for (let i = 0; i < PER_CELL; i++) {
    const g = new THREE.IcosahedronGeometry(1, 0);
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    const stone = mergeVertices(g);
    const { position } = stone.attributes;
    for (let k = 0; k < position.count; k++) {
      const s = 0.8 + rng() * 0.4;
      position.setXYZ(k, position.getX(k) * s, position.getY(k) * s, position.getZ(k) * s);
    }
    const size = 0.018 + rng() ** 3 * 0.042;
    // Mũ nhỏ hơn 1 đẩy các viên ra xa tâm ô.
    const spread = () => Math.sign(rng() - 0.5) * rng() ** 0.6 * CELL / 2;
    m.compose(
      new THREE.Vector3(spread(), size * 0.12, spread()),
      new THREE.Quaternion().setFromEuler(new THREE.Euler((rng() - 0.5) * 0.4, rng() * 6.3, (rng() - 0.5) * 0.4)),
      new THREE.Vector3(size * (1 + rng() * 0.5), size * 0.55, size));
    stone.applyMatrix4(m);
    stone.computeVertexNormals();
    color.set(COLORS[Math.floor(rng() * COLORS.length)]).multiplyScalar(0.8 + rng() * 0.4);
    stone.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: position.count }, () => color.toArray()).flat(), 3));
    stones.push(stone);
  }
  return mergeGeometries(stones);
}

/** Sỏi nổi rải trên lối đi trong vườn. */
export function scatterGravel(plan: LevelPlan) {
  const { maze } = plan;
  const rng = createRng(plan.seed ^ 0x6a7e);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const patches = Array.from({ length: VARIANTS }, () => patch(rng));
  return chunked(Array.from({ length: maze.size }, (_, c): Copy => ({
    geometry: patches[Math.floor(rng() * VARIANTS)], material, tint: new THREE.Color().setScalar(0.9 + rng() * 0.25),
    matrix: new THREE.Matrix4().makeRotationY(Math.floor(rng() * 4) * Math.PI / 2).setPosition(maze.x(c) * CELL, 0, maze.y(c) * CELL),
  })), CELL * 3, SEE, true);
}
