import * as THREE from 'three';
import { CELL, WALL_THICKNESS } from '../../config';
import { DX, DY, type Maze } from '../../maze/generate';
import type { Lever } from '../../maze/placement';
import { stonePanel } from '../masonry';
import { box } from '../MazeMesh';
import { surfaces } from '../textures';
import type { World } from '../themes/theme';
import { daylight, frame, HEIGHT, WIDTH, type Door } from './doors';
import { mesh } from './parts';
import { Carving } from './symbols';

/** Cửa đá khắc thứ tự các ký hiệu; hạ xuống nền khi gạt đủ cần. */
export class SlabDoor implements Door {
  readonly group: THREE.Group;
  private readonly slab = new THREE.Group();
  private readonly carvings: Carving[];
  private progress = 0;
  private opening = false;

  constructor(world: World, maze: Maze, cell: number, dir: number, levers: Lever[], private readonly down: ReadonlySet<Lever>, worn = false) {
    this.group = frame(world, maze, cell, dir);
    const stone = new THREE.MeshStandardMaterial({ ...surfaces.rock(), color: 0x8f8a86, roughness: 0.85 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x24211f, roughness: 1 });
    this.slab.add(mesh(box(WIDTH - 0.4, HEIGHT, 0.24, 1.6), stone, 0, HEIGHT / 2));
    const gap = Math.min(0.72, (WIDTH - 0.8) / levers.length);
    this.carvings = levers.map(({ symbol }, i) => {
      const carving = new Carving(symbol, 0.4);
      // Người đứng trong nhìn ra thì bên phải là -X.
      const x = ((levers.length - 1) / 2 - i) * gap;
      this.slab.add(mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.03, 28).rotateX(Math.PI / 2), dark, x, 1.5, -0.12));
      // Cửa mòn chỉ còn các ô tròn trống.
      if (worn) return carving;
      carving.mesh.position.set(x, 1.5, -0.142);
      carving.mesh.rotation.y = Math.PI;
      this.slab.add(carving.mesh);
      // Vạch đếm bên dưới cho biết thứ tự kể cả khi nhìn xiên.
      for (let k = 0; k <= i; k++) this.slab.add(mesh(new THREE.BoxGeometry(0.035, 0.13, 0.02), dark, x + (i / 2 - k) * 0.075, 1.08, -0.125));
      return carving;
    });
    this.group.add(this.slab, daylight(world));
  }

  get passable() { return this.progress >= 0.92; }
  open() { this.opening = true; }

  update(dt: number) {
    this.carvings.forEach((c, i) => c.update(dt, this.opening || i < this.down.size));
    if (!this.opening || this.progress >= 1) return;
    this.progress = Math.min(1, this.progress + dt / 2.6);
    this.slab.position.set(Math.sin(this.progress * 90) * 0.006, -this.progress * (HEIGHT + 0.05), 0);
    this.slab.visible = this.progress < 1;
  }
}

const GRAINS = 34;

/** Tường giả: trông như tường thật, chỉ có bụi bay ra từ khe và vết xước trên nền làm lộ. */
export class SecretWall implements Door {
  readonly group = new THREE.Group();
  private readonly wall = new THREE.Group();
  private readonly dust: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly seeds = Array.from({ length: GRAINS }, () => [Math.random(), Math.random(), Math.random()]);
  private progress = 0;
  private opening = false;
  private time = 0;

  constructor(private readonly world: World, maze: Maze, cell: number, dir: number) {
    // Trục +Z hướng vào trong ô.
    this.group.position.set((maze.x(cell) + DX[dir] / 2) * CELL, 0, (maze.y(cell) + DY[dir] / 2) * CELL);
    this.group.rotation.y = Math.atan2(-DX[dir], -DY[dir]);
    const height = world.wallHeight;
    const stone = new THREE.MeshStandardMaterial({ ...surfaces.rock(), roughness: 0.88, vertexColors: true });
    const panel = mesh(stonePanel(cell * 7 + dir, height), stone, 0, 0, WALL_THICKNESS / 2);
    panel.receiveShadow = true;
    const core = mesh(box(CELL - WALL_THICKNESS, height, WALL_THICKNESS - 0.16, 2), new THREE.MeshStandardMaterial({ ...surfaces.rock(), roughness: 1, color: 0x4a4540 }), 0, height / 2);
    this.wall.add(panel, core);

    const scratch = new THREE.MeshBasicMaterial({ color: 0x120d0a, transparent: true, opacity: 0.55 });
    for (let i = 0; i < 7; i++) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.5 + (i % 3) * 0.22).rotateX(-Math.PI / 2), scratch);
      line.position.set(-1.2 + i * 0.4 + Math.sin(i * 5) * 0.1, 0.014, WALL_THICKNESS / 2 + 0.32);
      line.rotation.y = Math.sin(i * 3) * 0.12;
      this.group.add(line);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(GRAINS * 3), 3));
    this.dust = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xd8c8a8, size: 0.028, transparent: true, opacity: 0.55, depthWrite: false }));
    this.dust.frustumCulled = false;
    const light = daylight(world);
    light.scale.y = height / HEIGHT;
    light.position.set(0, height / 2, -WALL_THICKNESS / 2);
    this.group.add(this.wall, this.dust, light);
  }

  get passable() { return this.progress >= 0.9; }
  open() { this.opening = true; }

  update(dt: number) {
    this.time += dt;
    const { position } = this.dust.geometry.attributes;
    this.seeds.forEach(([a, b, c], i) => {
      const age = (this.time * (0.25 + c * 0.3) + a) % 1;
      // Bụi phun từ hai khe dọc và khe sát nền rồi lắng xuống.
      const side = i % 3;
      const x = side === 2 ? (b - 0.5) * 3 : (side ? 1 : -1) * 1.6;
      const y = side === 2 ? 0.06 : 0.3 + b * 2.2;
      position.setXYZ(i, x + Math.sin(age * 6 + i) * 0.05, Math.max(0.03, y - age * age * 0.5), WALL_THICKNESS / 2 + age * 1.5);
    });
    position.needsUpdate = true;
    if (!this.opening || this.progress >= 1) return;
    this.progress = Math.min(1, this.progress + dt / 3);
    // Lùi vào một chút rồi chìm xuống nền.
    const back = Math.min(1, this.progress / 0.2);
    this.wall.position.set(Math.sin(this.progress * 100) * 0.005, -THREE.MathUtils.smoothstep(this.progress, 0.18, 1) * (this.world.wallHeight + 0.1), -back * 0.12);
    this.wall.visible = this.progress < 1;
    this.dust.material.opacity = 0.55 * (1 - this.progress);
  }
}

/** Trụ đá có cần gạt và ký hiệu, quay mặt vào giữa ô. */
export class LeverPost {
  readonly group = new THREE.Group();
  private readonly handle = new THREE.Group();
  private readonly carving: Carving;
  private angle = 0.25;

  constructor(readonly lever: Lever, at: { x: number; z: number }, stone: THREE.Material) {
    this.group.position.set(at.x, 0, at.z);
    this.group.rotation.y = Math.atan2(-DX[lever.dir], -DY[lever.dir]);
    const iron = new THREE.MeshStandardMaterial({ color: 0x4d4744, metalness: 0.6, roughness: 0.45 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 0.5, roughness: 0.35, emissive: 0x7a4a08, emissiveIntensity: 0.5 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x24211f, roughness: 1 });
    const column = mesh(box(0.42, 0.82, 0.34, 1), stone, 0, 0.41, -0.06);
    const plate = mesh(box(0.56, 0.62, 0.14, 1), stone, 0, 1.42, -0.14);
    for (const part of [column, plate]) part.receiveShadow = true;
    this.group.add(mesh(box(0.54, 0.1, 0.44, 1), stone, 0, 0.05, -0.04), column, mesh(box(0.5, 0.32, 0.12, 1), stone, 0, 0.97, -0.15), plate);
    this.group.add(mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.02, 28).rotateX(Math.PI / 2), dark, 0, 1.42, -0.07));
    this.carving = new Carving(lever.symbol, 0.36);
    this.carving.mesh.position.set(0, 1.42, -0.055);
    this.group.add(this.carving.mesh, mesh(new THREE.BoxGeometry(0.2, 0.06, 0.26), iron, 0, 0.84, 0));
    this.handle.position.set(0, 0.86, 0.04);
    this.handle.add(mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.34, 10), iron, 0, 0.17), mesh(new THREE.SphereGeometry(0.06, 16, 12), brass, 0, 0.37));
    this.group.add(this.handle);
  }

  /** Gạt sai: cần chúi xuống rồi tự bật lên. */
  nudge() { this.angle = 1; }

  update(dt: number, down: boolean) {
    this.angle += ((down ? 1.3 : 0.25) - this.angle) * (1 - Math.exp(-dt * (down ? 9 : 5)));
    this.handle.rotation.x = this.angle;
    this.carving.update(dt, down);
  }
}
