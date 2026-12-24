import * as THREE from 'three';
import { CELL } from '../../config';
import type { GroundTool, Objectives } from '../../core/Objectives';
import { DX, DY } from '../../maze/generate';
import type { LevelPlan } from '../../maze/placement';
import { createRng } from '../../maze/rng';
import { roomCells } from '../../maze/rooms';
import { isDoor } from '../MazeMesh';
import { propParts } from '../models';
import type { World } from '../themes/theme';
import { BoltDoor, IronGate, WoodDoor, type Door } from './doors';
import { DECOR_RADIUS, decorMeshes, placeDecor } from './decor';
import { halo, mesh } from './parts';
import { createTool } from './tools';

interface Passage { door: Door; cell: number; dir: number; opened: boolean }

const CHIPS_PER_CELL = 4;
const SPLINTERS = 26;

/** Cửa, công cụ dưới đất và dấu vết dẫn đường của một màn. */
export class Props {
  readonly group = new THREE.Group();
  /** Đồ đạc chặn bước chân: tâm và nửa bề rộng theo hai trục. */
  readonly solids: [x: number, z: number, halfX: number, halfZ: number][] = [];
  private readonly passages: Passage[] = [];
  private readonly wood: WoodDoor | null = null;
  private readonly tools: { tool: GroundTool; model: THREE.Group; body: THREE.Group }[];
  private readonly splinters: THREE.InstancedMesh;
  private readonly sparks = Array.from({ length: SPLINTERS }, () => ({ at: new THREE.Vector3(0, -9, 0), v: new THREE.Vector3(), life: 0 }));
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();

  constructor(private readonly plan: LevelPlan, world: World, private readonly objectives: Objectives) {
    const { maze } = plan;
    const add = (door: Door, cell: number, dir: number) => {
      this.passages.push({ door, cell, dir, opened: false });
      this.group.add(door.group);
    };
    for (const { kind, cell, dir } of plan.routes) {
      if (kind === 'axe') add(this.wood = new WoodDoor(world, maze, cell, dir), cell, dir);
      else add(new IronGate(world, maze, cell, dir), cell, dir);
    }
    for (const { cell, dir } of plan.bolts) add(new BoltDoor(world, maze, cell, dir), cell, dir);

    const chipWood = new THREE.MeshStandardMaterial({ color: 0xd9a868, roughness: 0.9, emissive: 0x6a4218, emissiveIntensity: 0.35 });
    this.tools = objectives.tools.map((tool, i) => {
      const model = new THREE.Group();
      const body = createTool(tool.kind);
      model.add(body, halo(0xffc27a, 1.5, 0.3));
      model.children[1].position.y = 0.25;
      this.group.add(model);
      if (tool.kind === 'axe') this.group.add(...this.woodpile(plan.tools[i], tool));
      return { tool, model, body };
    });
    this.group.add(this.chipTrail(chipWood));
    // Chưa có mô hình thì khỏi bày, kẻo thành vật cản vô hình.
    const decor = propParts('barrel').length ? placeDecor(plan) : [];
    for (const o of decorMeshes(decor)) this.group.add(o);
    this.solids.push(...decor.map((d): [number, number, number, number] => [d.x, d.z, DECOR_RADIUS[d.id], DECOR_RADIUS[d.id]]));
    this.splinters = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 0.025, 0.03), chipWood, SPLINTERS);
    this.splinters.frustumCulled = false;
    this.group.add(this.splinters);
    this.update(0);
  }

  /** Gốc cây cắm rìu và vài đống củi sát tường quanh đó. */
  private woodpile({ cell, dir: back }: LevelPlan['tools'][number], at: { x: number; z: number }) {
    const { maze, rooms } = this.plan;
    const bark = new THREE.MeshStandardMaterial({ color: 0x5b4029, roughness: 1 });
    const cut = new THREE.MeshStandardMaterial({ color: 0xc79a62, roughness: 0.95 });
    const stump = mesh(new THREE.CylinderGeometry(0.27, 0.32, 0.42, 12), [bark, cut, bark], at.x, 0.21, at.z);
    stump.receiveShadow = true;
    const room = rooms.find((r) => roomCells(maze, r).includes(cell));
    const cells = room ? roomCells(maze, room) : [cell];
    const faces = cells.flatMap((c) => [0, 1, 2, 3].filter((d) => maze.hasWall(c, d) && !(c === cell && d === back) && !isDoor(this.plan, c, d)).map((d) => ({ c, d })));
    const logs: [number, number, number, number][] = [];
    faces.filter((_, i) => i % 2 === 0).slice(0, 4).forEach(({ c, d }) => {
      this.solids.push([maze.x(c) * CELL + DX[d] * 1.36, maze.y(c) * CELL + DY[d] * 1.36, DX[d] ? 0.3 : 0.44, DX[d] ? 0.44 : 0.3]);
      for (const [side, y] of [[-0.3, 0.12], [0, 0.12], [0.3, 0.12], [-0.15, 0.36], [0.15, 0.36], [0, 0.6]]) {
        logs.push([
          maze.x(c) * CELL + DX[d] * 1.36 + DY[d] * side, y,
          maze.y(c) * CELL + DY[d] * 1.36 + DX[d] * side, Math.atan2(DX[d], DY[d])]);
      }
    });
    const pile = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.14, 0.62, 9).rotateX(Math.PI / 2), [bark, cut, cut], logs.length);
    logs.forEach(([x, y, z, yaw], i) => pile.setMatrixAt(i, this.m.makeRotationY(yaw).setPosition(x, y, z)));
    pile.castShadow = pile.receiveShadow = true;
    pile.computeBoundingSphere();
    return [stump, pile];
  }

  private chipTrail(material: THREE.Material) {
    const { maze, chips, seed } = this.plan;
    const rng = createRng(seed ^ 0xc41b);
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.15, 0.022, 0.05), material, Math.max(1, chips.length * CHIPS_PER_CELL));
    mesh.count = chips.length * CHIPS_PER_CELL;
    const one = new THREE.Vector3(1, 1, 1);
    const at = new THREE.Vector3();
    chips.forEach((c, i) => {
      for (let k = 0; k < CHIPS_PER_CELL; k++) {
        at.set(maze.x(c) * CELL + (rng() - 0.5) * 1.5, 0.018, maze.y(c) * CELL + (rng() - 0.5) * 1.5);
        this.q.setFromEuler(this.e.set((rng() - 0.5) * 0.3, rng() * 6.3, 0));
        mesh.setMatrixAt(i * CHIPS_PER_CELL + k, this.m.compose(at, this.q, one.setScalar(0.6 + rng() * 0.8)));
      }
    });
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    return mesh;
  }

  /** Nhát rìu thứ `hits` vừa trúng cửa gỗ; `from` là chỗ người chơi đứng. */
  hitDoor(hits: number, from: THREE.Vector3) {
    if (!this.wood) return;
    this.wood.hit(hits);
    const at = this.wood.group.position;
    for (const s of this.sparks) {
      s.at.set(at.x, 1.25, at.z).lerp(from, 0.08).setY(1 + Math.random() * 0.5);
      s.v.set(from.x - at.x, 0, from.z - at.z).normalize().multiplyScalar(1 + Math.random() * 2.2);
      s.v.x += (Math.random() - 0.5) * 2.6;
      s.v.z += (Math.random() - 0.5) * 2.6;
      s.v.y = 1 + Math.random() * 2.4;
      s.life = 1.6;
    }
  }

  /** Cập nhật cửa; trả về các cạnh vừa thông để mở va chạm. */
  update(dt: number): { cell: number; dir: number }[] {
    const cleared: Passage[] = [];
    this.passages.forEach((p, i) => {
      const route = this.plan.routes[i];
      const open = route ? this.objectives.opened.has(route.kind) : this.objectives.unbolted.has(this.plan.bolts[i - this.plan.routes.length]);
      const before = p.door.passable;
      if (open && !p.opened) {
        p.opened = true;
        p.door.open();
      }
      p.door.update(dt);
      if (p.opened && p.door.passable && !before) cleared.push(p);
    });

    for (const { tool, model, body } of this.tools) {
      model.visible = tool !== this.objectives.held;
      model.position.set(tool.x, 0, tool.z);
      if (tool.untouched) {
        // Cắm xiên trên gốc cây.
        body.position.set(0.12, 0.86, 0.2);
        body.rotation.set(-2.25, 0, 0);
      } else {
        body.position.set(0, 0.05, 0.2);
        body.rotation.set(-Math.PI / 2, Math.PI / 2, 0);
      }
    }

    if (this.sparks.some((s) => s.life > 0)) {
      this.sparks.forEach((s, i) => {
        s.life -= dt;
        if (s.at.y > 0.02) {
          s.v.y -= 9.8 * dt;
          s.at.addScaledVector(s.v, dt);
        }
        this.q.setFromEuler(this.e.set(s.life * 9 + i, i, s.life * 7));
        this.splinters.setMatrixAt(i, this.m.makeRotationFromQuaternion(this.q).setPosition(s.at.x, Math.max(0.02, s.at.y), s.at.z));
      });
      this.splinters.instanceMatrix.needsUpdate = true;
    }
    return cleared;
  }
}
