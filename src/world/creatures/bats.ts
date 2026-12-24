import * as THREE from 'three';
import { CELL } from '../../config';
import type { Maze } from '../../maze/generate';
import { inSight } from '../../maze/path';
import { randInt, type Rng } from '../../maze/rng';
import { SEE, type Animal, type Surroundings } from './Creatures';
import { poseWings, type Flyer } from './models';

const SPEED = 6.5;
const LAG = 0.55;
const CRUISE = 2.35;

/** Bầy dơi treo ngược trên trần; bị động thì ào qua đầu người chơi rồi tìm chỗ đậu khác. */
export class BatColony implements Animal {
  private path: number[];
  private travelled = Infinity;
  private calm = 0;
  private cooldown = 3;
  private readonly spots: THREE.Vector3[];
  private readonly aim = new THREE.Vector3();
  private readonly step = new THREE.Vector3();

  constructor(private readonly maze: Maze, private cell: number, private readonly bats: Flyer[], private readonly ceiling: number, private readonly rng: Rng) {
    this.path = [cell];
    this.spots = bats.map((_, i) => {
      const a = i * 2.4;
      const r = 0.24 * Math.sqrt(i);
      return new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
    });
    bats.forEach((b, i) => {
      this.roost(i, b.group.position);
      b.group.rotation.set(0, rng() * 6, 0, 'YXZ');
    });
  }

  private roost(i: number, out: THREE.Vector3) {
    return out.set(this.maze.x(this.cell) * CELL, this.ceiling - 0.17, this.maze.y(this.cell) * CELL).add(this.spots[i]);
  }

  private get length() { return (this.path.length - 1) * CELL; }
  private get flying() { return this.travelled < this.length + this.bats.length * LAG + 3; }

  private wake(player: number) {
    const { maze, rng } = this;
    const path = [this.cell];
    // Bay thẳng về phía người chơi trước, rồi đi tiếp không quay đầu.
    while (path[path.length - 1] !== player) {
      const c = path[path.length - 1];
      const next = maze.exits(c).map((d) => maze.neighbor(c, d))
        .find((n) => n >= 0 && inSight(maze, n, player) && this.gap(n, player) < this.gap(c, player));
      if (next === undefined) break;
      path.push(next);
    }
    const goal = path.length + 5 + randInt(rng, 4);
    while (path.length < goal) {
      const c = path[path.length - 1];
      const options = maze.exits(c).map((d) => maze.neighbor(c, d)).filter((n) => n >= 0);
      const onward = options.filter((n) => n !== path[path.length - 2]);
      const from = onward.length ? onward : options;
      path.push(from[randInt(rng, from.length)]);
    }
    this.path = path;
    this.cell = path[path.length - 1];
    this.travelled = 0;
  }

  private gap(a: number, b: number) {
    return Math.abs(this.maze.x(a) - this.maze.x(b)) + Math.abs(this.maze.y(a) - this.maze.y(b));
  }

  update({ dt, time, player, prey, running, cry }: Surroundings) {
    const { bats, maze } = this;
    const lead = bats[0].group.position;
    if (!this.flying) {
      this.cooldown -= dt;
      const near = Math.hypot(lead.x - player.x, lead.z - player.z) < (running ? 6.5 : 3.8);
      const alarmed = Math.hypot(lead.x - player.x, lead.z - player.z) < (prey.alarm ?? 0);
      if (alarmed || (near && this.cooldown <= 0 && inSight(maze, this.cell, prey.cell))) {
        this.wake(prey.cell);
        this.cooldown = 7;
        cry('bats', lead);
      }
    } else {
      this.travelled += SPEED * dt;
      this.calm -= dt;
      if (this.calm <= 0) {
        this.calm = 0.7;
        cry('wings', lead);
      }
    }

    bats.forEach((b, i) => {
      const { position, rotation } = b.group;
      b.group.visible = Math.hypot(position.x - player.x, position.z - player.z) < SEE;
      const along = this.travelled - i * LAG;
      if (along <= 0 || !this.flying) {
        // Treo ngược: thỉnh thoảng cựa mình.
        rotation.x += (-Math.PI / 2 - rotation.x) * Math.min(1, dt * 6);
        rotation.z = Math.sin(time * 0.9 + i * 2) ** 9 * 0.25;
        poseWings(b, 1, 0);
        return;
      }
      if (along >= this.length) this.roost(i, this.aim);
      else {
        const k = Math.floor(along / CELL);
        const f = along / CELL - k;
        const [a, c] = [this.path[k], this.path[k + 1]];
        this.aim.set(
          THREE.MathUtils.lerp(maze.x(a), maze.x(c), f) * CELL + Math.sin(time * 5.1 + i * 1.9) * 0.6,
          CRUISE + Math.sin(time * 6.7 + i * 2.7) * 0.28,
          THREE.MathUtils.lerp(maze.y(a), maze.y(c), f) * CELL + Math.cos(time * 4.6 + i * 3.1) * 0.6);
      }
      this.step.copy(position);
      position.lerp(this.aim, 1 - Math.exp(-dt * 9));
      this.step.subVectors(position, this.step);
      const settled = along >= this.length && position.distanceTo(this.aim) < 0.12;
      if (this.step.x ** 2 + this.step.z ** 2 > 1e-6 && !settled) rotation.y = Math.atan2(-this.step.x, -this.step.z);
      rotation.x += ((settled ? -Math.PI / 2 : 0) - rotation.x) * Math.min(1, dt * 8);
      rotation.z = 0;
      poseWings(b, settled ? 1 : 0, Math.sin(time * 34 + i * 1.7) * 0.95);
    });
  }
}
