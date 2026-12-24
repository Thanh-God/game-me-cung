import * as THREE from 'three';
import { CELL } from '../../config';
import { DX, DY } from '../../maze/generate';
import type { LevelPlan } from '../../maze/placement';
import { createRng, shuffle } from '../../maze/rng';
import { flameInstances } from '../flames';
import { buildVines } from '../plants/vines';
import { brazierSpots } from '../props/relics';
import { LampPool } from '../LampPool';
import { BED, MORTAR_CORE, stoneCourses, stoneSlabs } from '../masonry';
import { buildPlane, buildWalls, wallFaces } from '../MazeMesh';
import { surfaces } from '../textures';
import type { World } from './theme';

const HEIGHT = 3.2;
const LIGHTS = 4;
const LIGHT_POWER = 9;

export function createDungeon(plan: LevelPlan, scene: THREE.Scene): World {
  const group = new THREE.Group();
  const fog = new THREE.Color(0x0b0a0d);
  scene.background = fog;
  scene.fog = new THREE.FogExp2(fog, 0.055);
  // Đủ để thấy lờ mờ quanh mình khi đuốc đã tắt.
  group.add(new THREE.HemisphereLight(0x8c9cc4, 0x3a3230, 0.42));

  const pillar = new THREE.MeshStandardMaterial({ ...surfaces.stoneWall(), roughness: 0.9, color: 0xd8cbb8 });
  const bed = new THREE.MeshStandardMaterial({ ...surfaces.stoneFloor(), roughness: 1, color: 0x77706a });
  const mortar = new THREE.MeshStandardMaterial({ ...surfaces.rock(), roughness: 1, color: 0x4a4540 });
  group.add(buildWalls(plan, HEIGHT, mortar, mortar, 2, MORTAR_CORE));
  const stones = stoneCourses(plan, HEIGHT, new THREE.MeshStandardMaterial({ ...surfaces.rock(), roughness: 0.88, vertexColors: true }));
  group.add(stones.group);
  group.add(buildPlane(plan, bed, -BED, 3, CELL));
  group.add(buildPlane(plan, bed, HEIGHT + BED, 3, CELL, true));
  const slabs = stoneSlabs(plan, HEIGHT, new THREE.MeshStandardMaterial({ ...surfaces.rock(), roughness: 0.8, vertexColors: true }));
  group.add(slabs.group);

  const rng = createRng(plan.seed ^ 0x5eed);
  const flames: THREE.Vector3[] = [];
  const lamps: THREE.Vector3[] = [];
  const usedCells = new Set<string>();
  const iron = new THREE.MeshStandardMaterial({ color: 0x2d2a29, roughness: 0.6, metalness: 0.7 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x4b3120, roughness: 0.9 });
  const chosen = shuffle(rng, wallFaces(plan)).filter((f) => {
    const key = `${Math.round(f.x / CELL / 2)},${Math.round(f.z / CELL / 2)}`;
    if (usedCells.has(key)) return false;
    usedCells.add(key);
    return true;
  }).slice(0, Math.round(plan.maze.size / 7));

  const stick = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.03, 0.55, 7), wood, chosen.length);
  const cup = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.055, 0.14, 8), iron, chosen.length);
  const plate = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.34, 0.05), iron, chosen.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  chosen.forEach((f, i) => {
    const inX = -DX[f.dir];
    const inZ = -DY[f.dir];
    const yaw = Math.atan2(inX, inZ);
    q.setFromEuler(new THREE.Euler(0.42, yaw, 0, 'YXZ'));
    stick.setMatrixAt(i, m.compose(new THREE.Vector3(f.x + inX * 0.14, 1.85, f.z + inZ * 0.14), q, one));
    cup.setMatrixAt(i, m.compose(new THREE.Vector3(f.x + inX * 0.25, 2.1, f.z + inZ * 0.25), q, one));
    q.setFromEuler(new THREE.Euler(0, yaw, 0));
    plate.setMatrixAt(i, m.compose(new THREE.Vector3(f.x + inX * 0.02, 1.75, f.z + inZ * 0.02), q, one));
    flames.push(new THREE.Vector3(f.x + inX * 0.28, 2.13, f.z + inZ * 0.28));
    lamps.push(new THREE.Vector3(f.x + inX * 0.55, 2.35, f.z + inZ * 0.55));
  });
  // Chậu lửa giữa phòng cháy bằng nhiều ngọn chụm lại.
  for (const at of brazierSpots(plan)) {
    for (const [x, z] of [[0, 0], [0.17, 0.09], [-0.15, 0.12], [0.02, -0.18]]) flames.push(new THREE.Vector3(at.x + x, at.y - 0.02, at.z + z));
    lamps.push(new THREE.Vector3(at.x, 1.9, at.z));
  }
  const fire = flameInstances(flames, 0.6);
  const vines = buildVines(plan, HEIGHT, chosen);
  group.add(stick, cup, plate, fire, vines.group);

  // Đá vụn dưới chân tường.
  const rubbleFaces = shuffle(rng, wallFaces(plan)).slice(0, plan.maze.size);
  const rubble = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.13),
    new THREE.MeshStandardMaterial({ color: 0x6d655b, roughness: 1, flatShading: true }),
    rubbleFaces.length * 3);
  for (let i = 0; i < rubble.count; i++) {
    const f = rubbleFaces[Math.floor(i / 3)];
    const side = (rng() - 0.5) * 2.6;
    const out = 0.05 + rng() * 0.25;
    q.setFromEuler(new THREE.Euler(rng() * 6, rng() * 6, rng() * 6));
    const s = 0.35 + rng() * 0.9;
    rubble.setMatrixAt(i, m.compose(
      new THREE.Vector3(f.x - DX[f.dir] * out + DY[f.dir] * side, 0.04, f.z - DY[f.dir] * out + DX[f.dir] * side),
      q, new THREE.Vector3(s, s * 0.7, s)));
  }
  rubble.receiveShadow = true;
  group.add(rubble);

  const pool = new LampPool(lamps, LIGHTS, 0xff8b3d, 6.5, 0.12);
  group.add(...pool.lights);

  return {
    group, wallHeight: HEIGHT, ceiling: true, gateMaterial: pillar, daylight: null, nightLights: [],
    update(time, _dt, focus) {
      fire.material.uniforms.time.value = time;
      pool.update(time, focus, LIGHT_POWER);
      stones.update(focus);
      slabs.update(focus);
      vines.update(focus);
    },
    setShadows: (on, mapSize) => pool.setShadows(on, mapSize),
  };
}
