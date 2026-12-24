import * as THREE from 'three';
import type { CreatureSound } from '../../contracts';
import type { LevelPlan } from '../../maze/placement';
import { distancesFrom } from '../../maze/path';
import type { Prey } from './Roamer';

/** Tiếng kêu phát ra từ một chỗ trong mê cung. */
export interface Cry { id: CreatureSound; x: number; z: number }

export interface Surroundings {
  time: number;
  dt: number;
  player: THREE.Vector3;
  prey: Prey;
  running: boolean;
  /** 0 = đủ sáng, 1 = đuốc đã tắt; ngoài vườn luôn là 0. */
  dark: number;
  /** 0 ban ngày, 1 đêm hẳn. */
  night: number;
  cry(id: CreatureSound, at: { x: number; z: number }): void;
}

export interface Animal { update(s: Surroundings): void }

/** Xa hơn mức này thì tường hoặc sương đã che, khỏi vẽ. */
export const SEE = 26;
const HEAR = 17;
/** Chỉ con vật gần thế này mới đổ bóng; bóng của con ở xa gần như không thấy mà tốn nhiều lượt vẽ. */
const SHADE = 9;

/** Cả bầy sinh vật của một màn. Chúng chỉ dọa, không cản đường và không gây hại. */
export class Creatures {
  readonly group = new THREE.Group();
  /** Tiếng kêu trong bước vừa rồi. */
  readonly cries: Cry[] = [];
  private readonly prey: Prey;
  private readonly shaded: { root: THREE.Object3D; casters: THREE.Object3D[] }[] = [];

  constructor(private readonly plan: LevelPlan, private readonly animals: Animal[], ...objects: THREE.Object3D[]) {
    this.prey = { x: 0, z: 0, cell: plan.start, distance: distancesFrom(plan.maze, plan.start) };
    this.group.add(...objects);
    for (const root of objects) {
      const casters: THREE.Object3D[] = [];
      root.traverse((o) => { if (o.castShadow) casters.push(o); });
      if (casters.length) this.shaded.push({ root, casters });
    }
  }

  /** Tiếng động lớn ở chỗ người chơi. */
  alarm(radius: number) { this.prey.alarm = radius; }
  /** Lối đi vừa thay đổi. */
  remap() { this.prey.cell = -1; }

  update(time: number, dt: number, player: THREE.Vector3, cell: number, running: boolean, dark: number, night: number) {
    const { prey, cries } = this;
    prey.x = player.x;
    prey.z = player.z;
    if (cell !== prey.cell) {
      prey.cell = cell;
      prey.distance = distancesFrom(this.plan.maze, cell);
    }
    cries.length = 0;
    const cry = (id: CreatureSound, { x, z }: { x: number; z: number }) => {
      if (Math.hypot(x - player.x, z - player.z) < HEAR && !cries.some((c) => c.id === id)) cries.push({ id, x, z });
    };
    for (const animal of this.animals) animal.update({ time, dt, player, prey, running, dark, night, cry });
    prey.alarm = 0;
    for (const { root, casters } of this.shaded) {
      const close = Math.hypot(root.position.x - player.x, root.position.z - player.z) < SHADE;
      for (const o of casters) o.castShadow = close;
    }
  }
}
