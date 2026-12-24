import * as THREE from 'three';
import { CELL, TOOLS, WALL_THICKNESS } from '../../config';
import { DX, DY, type Maze } from '../../maze/generate';
import { box } from '../MazeMesh';
import type { World } from '../themes/theme';
import { halo, mesh } from './parts';

export const WIDTH = CELL - 0.8;
export const HEIGHT = 2.4;

/** Cửa ở cạnh giữa hai ô; `passable` khi đã mở đủ rộng để đi qua. */
export interface Door {
  readonly group: THREE.Group;
  readonly passable: boolean;
  open(): void;
  update(dt: number): void;
}

/** Trục +Z của khung hướng theo `dir`. */
export function frame(world: World, maze: Maze, cell: number, dir: number) {
  const group = new THREE.Group();
  group.position.set((maze.x(cell) + DX[dir] / 2) * CELL, 0, (maze.y(cell) + DY[dir] / 2) * CELL);
  group.rotation.y = Math.atan2(DX[dir], DY[dir]);
  const above = world.wallHeight - HEIGHT;
  group.add(mesh(box(CELL - 0.7, above, 0.76, 2), world.gateMaterial, 0, HEIGHT + above / 2));
  for (const s of [-1, 1]) group.add(mesh(box(0.34, HEIGHT, 0.86, 2), world.gateMaterial, s * (WIDTH / 2 - 0.05), HEIGHT / 2));
  return group;
}

/** Ánh sáng bên ngoài hắt vào qua cửa ra. */
export function daylight(world: World) {
  const light = new THREE.Mesh(
    new THREE.PlaneGeometry(WIDTH, HEIGHT),
    new THREE.MeshBasicMaterial({ color: world.ceiling ? 0xcfe6ff : 0xfff3c4, side: THREE.DoubleSide, fog: false }));
  light.position.set(0, HEIGHT / 2, WALL_THICKNESS / 2);
  return light;
}

const iron = () => new THREE.MeshStandardMaterial({ color: 0x4a4542, metalness: 0.6, roughness: 0.5 });
const timber = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.92 });

/** Cổng sắt kéo lên khi đủ chìa khóa. */
export class IronGate implements Door {
  readonly group: THREE.Group;
  private readonly bars = new THREE.Group();
  private progress = 0;
  private opening = false;

  constructor(world: World, maze: Maze, cell: number, dir: number) {
    this.group = frame(world, maze, cell, dir);
    const metal = iron();
    for (let x = -1.3; x <= 1.31; x += 0.26) this.bars.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, HEIGHT, 8), metal, x, HEIGHT / 2));
    for (const y of [0.5, 1.25, 2]) this.bars.add(mesh(new THREE.BoxGeometry(2.8, 0.08, 0.07), metal, 0, y));
    const lock = new THREE.MeshStandardMaterial({ color: 0xffc342, metalness: 0.5, roughness: 0.35, emissive: 0xa86000, emissiveIntensity: 0.5 });
    this.bars.add(mesh(new THREE.BoxGeometry(0.3, 0.36, 0.14), lock, 0, 1.25, -0.06));
    const glow = halo(world.ceiling ? 0xa8d0ff : 0xffe9a0, 5, 0.35);
    glow.position.set(0, 1.3, -0.5);
    this.group.add(this.bars, daylight(world), glow);
  }

  get passable() { return this.progress >= 1; }
  open() { this.opening = true; }

  update(dt: number) {
    if (!this.opening || this.progress >= 1) return;
    this.progress = Math.min(1, this.progress + dt / 2.2);
    this.bars.position.y = this.progress * (HEIGHT - 0.1);
    this.bars.visible = this.progress < 1;
  }
}

interface Falling { mesh: THREE.Mesh; velocity: THREE.Vector3; spin: THREE.Vector3 }

/** Cửa ván gỗ: mỗi nhát rìu làm rụng một phần, ánh sáng lọt qua khe ngày càng nhiều. */
export class WoodDoor implements Door {
  readonly group: THREE.Group;
  private readonly planks: THREE.Mesh[] = [];
  private readonly rest: THREE.Mesh[] = [];
  private readonly falling: Falling[] = [];
  private shake = 0;
  private broken = false;

  constructor(world: World, maze: Maze, cell: number, dir: number) {
    this.group = frame(world, maze, cell, dir);
    const woods = [0x6a4a2c, 0x7a5633, 0x5c3f26].map(timber);
    const count = 9;
    const width = (WIDTH - 0.4) / count;
    for (let i = 0; i < count; i++) {
      const plank = mesh(new THREE.BoxGeometry(width * 0.93, HEIGHT - 0.04 - (i % 3) * 0.03, 0.09), woods[i % 3], (i - (count - 1) / 2) * width, HEIGHT / 2, 0);
      plank.rotation.z = Math.sin(i * 7.3) * 0.012;
      this.planks.push(plank);
    }
    const metal = iron();
    for (const y of [0.5, 1.9]) {
      this.rest.push(mesh(new THREE.BoxGeometry(WIDTH - 0.4, 0.17, 0.07), woods[2], 0, y, -0.08));
      for (const x of [-1.2, -0.4, 0.4, 1.2]) this.rest.push(mesh(new THREE.SphereGeometry(0.035, 8, 6), metal, x, y, -0.12));
    }
    this.group.add(...this.planks, ...this.rest, daylight(world));
  }

  get passable() { return this.broken; }

  /** Nhát thứ `hits` (từ 1) vừa trúng. */
  hit(hits: number) {
    this.shake = 0.25;
    // Ván ở giữa, ngang tầm chém, rụng trước.
    const order = [4, 5, 3, 6, 2];
    const plank = this.planks[order[hits - 1]];
    if (!plank || hits >= TOOLS.chops) return;
    if (hits % 2) plank.scale.y = 0.42;
    else this.knock(plank);
    if (hits % 2) plank.position.y = hits === 1 ? HEIGHT - 0.5 : 0.5;
  }

  private knock(m: THREE.Mesh) {
    if (this.falling.some((f) => f.mesh === m)) return;
    const r = () => Math.random() - 0.5;
    this.falling.push({ mesh: m, velocity: new THREE.Vector3(r() * 2, 1 + Math.random() * 1.5, 1.5 + Math.random() * 2), spin: new THREE.Vector3(3 + r() * 4, r() * 3, r() * 5) });
  }

  open() {
    this.broken = true;
    for (const m of [...this.planks, ...this.rest]) this.knock(m);
  }

  update(dt: number) {
    this.shake = Math.max(0, this.shake - dt);
    const jolt = Math.sin(this.shake * 90) * this.shake * 0.12;
    if (!this.broken) for (const p of this.planks) p.position.z = jolt;
    for (const f of this.falling) {
      if (!f.mesh.visible) continue;
      f.velocity.y -= 9.8 * dt;
      f.mesh.position.addScaledVector(f.velocity, dt);
      f.mesh.rotation.x += f.spin.x * dt;
      f.mesh.rotation.y += f.spin.y * dt;
      f.mesh.rotation.z += f.spin.z * dt;
      if (f.mesh.position.y < -1.5) f.mesh.visible = false;
    }
  }
}

/** Cửa hai cánh cài then sắt ở phía -Z, mở ra phía +Z. */
export class BoltDoor implements Door {
  readonly group: THREE.Group;
  private readonly leaves: THREE.Group[];
  private readonly bar: THREE.Mesh;
  private progress = 0;
  private opening = false;

  constructor(world: World, maze: Maze, cell: number, dir: number) {
    this.group = frame(world, maze, cell, dir);
    const wood = timber(0x5a3d27);
    const dark = timber(0x3f2a1b);
    const metal = iron();
    const half = (WIDTH - 0.44) / 2;
    this.leaves = [-1, 1].map((s) => {
      const leaf = new THREE.Group();
      leaf.position.x = s * half;
      for (let i = 0; i < 4; i++) leaf.add(mesh(new THREE.BoxGeometry(half / 4 - 0.012, HEIGHT - 0.03, 0.09), i % 2 ? wood : dark, -s * (i + 0.5) * (half / 4), HEIGHT / 2));
      for (const y of [0.45, 1.95]) leaf.add(mesh(new THREE.BoxGeometry(half, 0.1, 0.12), metal, -s * half / 2, y));
      leaf.add(mesh(new THREE.BoxGeometry(0.07, 0.24, 0.16), metal, -s * half * 0.55, 1.2, -0.08));
      this.group.add(leaf);
      return leaf;
    });
    this.bar = mesh(new THREE.BoxGeometry(half * 1.6, 0.11, 0.07), new THREE.MeshStandardMaterial({ color: 0x8a8078, metalness: 0.7, roughness: 0.35 }), 0, 1.2, -0.16);
    this.group.add(this.bar);
  }

  get passable() { return this.progress > 0.75; }
  open() { this.opening = true; }

  update(dt: number) {
    if (!this.opening || this.progress >= 1) return;
    this.progress = Math.min(1, this.progress + dt / 1.5);
    // Then trượt sang bên trước, rồi hai cánh mới mở.
    const slide = Math.min(1, this.progress / 0.3);
    this.bar.position.x = slide * 1.1;
    this.bar.visible = slide < 1;
    const t = THREE.MathUtils.smoothstep(this.progress, 0.25, 1);
    this.leaves.forEach((leaf, i) => { leaf.rotation.y = (i ? 1 : -1) * t * 1.6; });
  }
}
