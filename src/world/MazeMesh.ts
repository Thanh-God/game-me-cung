import * as THREE from 'three';
import { CELL, PILLAR, WALL_THICKNESS } from '../config';
import { DX, DY, opposite, type Maze } from '../maze/generate';
import type { LevelPlan } from '../maze/placement';

/** Một mặt tường nhìn từ trong một ô. */
export interface WallFace { x: number; z: number; dir: number }

export function box(w: number, h: number, d: number, tile: number) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  dims.forEach(([u, v], face) => {
    for (let i = face * 4; i < face * 4 + 4; i++) uv.setXY(i, (uv.getX(i) * u) / tile, (uv.getY(i) * v) / tile);
  });
  return g;
}

/** Cạnh này là cửa ra hoặc cửa then chứ không phải tường đặc. */
export function isDoor({ maze, routes, bolts }: LevelPlan, cell: number, dir: number) {
  const next = maze.neighbor(cell, dir);
  return routes.some((r) => r.cell === cell && r.dir === dir)
    || bolts.some((b) => (b.cell === cell && b.dir === dir) || (b.cell === next && opposite(b.dir) === dir));
}

/** Các cạnh có tường hoặc cửa, mỗi cạnh một lần. */
function wallEdges(maze: Maze, plan: LevelPlan) {
  const edges: { x: number; z: number; alongX: boolean; door: boolean }[] = [];
  for (let c = 0; c < maze.size; c++) {
    for (let d = 0; d < 4; d++) {
      const shared = maze.neighbor(c, d) >= 0;
      if (!maze.hasWall(c, d) || (shared && (d === 0 || d === 3))) continue;
      edges.push({ x: (maze.x(c) + DX[d] / 2) * CELL, z: (maze.y(c) + DY[d] / 2) * CELL, alongX: DY[d] !== 0, door: isDoor(plan, c, d) });
    }
  }
  return edges;
}

/** Các cột ở đầu mỗi đoạn tường hoặc cửa. */
export function cornerPosts(plan: LevelPlan): [number, number][] {
  const corners = new Map<string, [number, number]>();
  for (const e of wallEdges(plan.maze, plan)) {
    for (const s of [-CELL / 2, CELL / 2]) {
      const x = e.x + (e.alongX ? s : 0);
      const z = e.z + (e.alongX ? 0 : s);
      corners.set(`${x},${z}`, [x, z]);
    }
  }
  return [...corners.values()];
}

export function buildWalls(
  plan: LevelPlan, height: number, wall: THREE.Material, pillar: THREE.Material, tile: number,
  core = { thickness: WALL_THICKNESS, pillar: PILLAR },
) {
  const { maze } = plan;
  const group = new THREE.Group();
  const edges = wallEdges(maze, plan).filter((e) => !e.door);
  const walls = new THREE.InstancedMesh(box(CELL - WALL_THICKNESS, height, core.thickness, tile), wall, edges.length);
  const corners = cornerPosts(plan);
  const m = new THREE.Matrix4();
  const tint = new THREE.Color();
  const shade = (i: number) => tint.setScalar(0.86 + ((i * 0.618034) % 1) * 0.14);

  edges.forEach((e, i) => {
    m.makeRotationY(e.alongX ? 0 : Math.PI / 2).setPosition(e.x, height / 2, e.z);
    walls.setMatrixAt(i, m);
    walls.setColorAt(i, shade(i));
  });
  const pillars = new THREE.InstancedMesh(box(core.pillar, height + 0.06, core.pillar, tile), pillar, corners.length);
  corners.forEach(([x, z], i) => {
    pillars.setMatrixAt(i, m.makeTranslation(x, height / 2, z));
    pillars.setColorAt(i, shade(i));
  });
  // Ghi độ sâu của tường trước mọi thứ khác: những gì khuất sau tường khỏi phải tô.
  // Lùi nhẹ ra sau để không tranh chỗ với chính mặt tường được tô sau đó.
  const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  for (const mesh of [walls, pillars]) {
    const mask = new THREE.InstancedMesh(mesh.geometry, depthOnly, mesh.count);
    mask.instanceMatrix = mesh.instanceMatrix;
    mask.frustumCulled = false;
    mask.renderOrder = -2;
    group.add(mask);
    mesh.castShadow = mesh.receiveShadow = true;
    // Mê cung bao quanh người chơi nên luôn có phần nằm trong khung hình.
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  return group;
}

export function buildPlane(plan: LevelPlan, material: THREE.Material, y: number, tile: number, margin: number, down = false) {
  const w = plan.maze.width * CELL + margin * 2;
  const h = plan.maze.height * CELL + margin * 2;
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tile, (uv.getY(i) * h) / tile);
  const mesh = new THREE.Mesh(g, material);
  mesh.rotation.x = down ? Math.PI / 2 : -Math.PI / 2;
  mesh.position.set(((plan.maze.width - 1) * CELL) / 2, y, ((plan.maze.height - 1) * CELL) / 2);
  mesh.receiveShadow = true;
  return mesh;
}

/** Mọi mặt tường hướng vào trong ô, trừ chỗ có cửa. */
export function wallFaces(plan: LevelPlan): WallFace[] {
  const { maze } = plan;
  const faces: WallFace[] = [];
  for (let c = 0; c < maze.size; c++) {
    for (let d = 0; d < 4; d++) {
      if (!maze.hasWall(c, d) || isDoor(plan, c, d)) continue;
      const reach = CELL / 2 - WALL_THICKNESS / 2;
      faces.push({ x: maze.x(c) * CELL + DX[d] * reach, z: maze.y(c) * CELL + DY[d] * reach, dir: d });
    }
  }
  return faces;
}
