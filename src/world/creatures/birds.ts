import * as THREE from 'three';
import type { CreatureSound } from '../../contracts';
import type { Rng } from '../../maze/rng';
import { SEE, type Animal, type Surroundings } from './Creatures';
import { poseWings, type Flyer } from './models';

export interface BirdStyle {
  nocturnal: boolean;
  shyRadius: number;
  cry: CreatureSound;
  cryEvery: [number, number];
  /** Tần số vỗ cánh. */
  beat: number;
  /** Đầu luôn dõi theo người chơi. */
  stares: boolean;
}

/** Quạ ban ngày, cú ban đêm: đậu trên ngọn tường cây, bay sang chỗ khác khi bị động. */
export class Bird implements Animal {
  private from = new THREE.Vector3();
  private to = new THREE.Vector3();
  private progress = 1;
  private duration = 1;
  private away: boolean;
  private nextCry: number;
  private glance = 0;
  private nextGlance = 0;

  constructor(private readonly bird: Flyer, private readonly perches: THREE.Vector3[], private readonly style: BirdStyle, private readonly rng: Rng) {
    this.away = style.nocturnal;
    this.nextCry = 2 + rng() * style.cryEvery[1];
    const start = perches[Math.floor(rng() * perches.length)];
    this.to.copy(this.away ? this.sky(start) : start);
    bird.group.position.copy(this.to);
    bird.group.rotation.set(0, rng() * 6, 0, 'YXZ');
  }

  private sky(from: THREE.Vector3) {
    const a = this.rng() * Math.PI * 2;
    return new THREE.Vector3(from.x + Math.cos(a) * 45, 24, from.z + Math.sin(a) * 45);
  }

  private fly(target: THREE.Vector3) {
    this.from.copy(this.bird.group.position);
    this.to.copy(target);
    this.duration = Math.max(1.2, this.from.distanceTo(target) / 9);
    this.progress = 0;
  }

  update({ dt, time, player, prey, night, running, cry }: Surroundings) {
    const { bird, style, rng } = this;
    const { group, head } = bird;
    const { position, rotation } = group;
    const distance = Math.hypot(position.x - player.x, position.z - player.z);
    const awake = style.nocturnal ? night > 0.6 : night < 0.45;
    if (this.progress >= 1) {
      const scared = distance < Math.max(prey.alarm ?? 0, style.shyRadius * (running ? 1.5 : 1));
      if (this.away ? awake : !awake || scared) {
        if (!this.away && scared) cry(style.cry, position);
        if (!this.away) cry('wings', position);
        this.away = !awake;
        this.fly(this.away ? this.sky(position) : this.pick(player));
      }
    }

    group.visible = this.progress < 1 || !this.away;
    if (this.progress < 1) {
      this.progress = Math.min(1, this.progress + dt / this.duration);
      const t = this.progress;
      const ease = t * t * (3 - 2 * t);
      const x = position.x;
      const z = position.z;
      position.lerpVectors(this.from, this.to, ease);
      position.y += Math.sin(t * Math.PI) * 3.2;
      if ((position.x - x) ** 2 + (position.z - z) ** 2 > 1e-7) rotation.y = Math.atan2(x - position.x, z - position.z);
      head.rotation.y = 0;
      // Cuối đường bay thì lượn vào chỗ đậu.
      const settle = this.away ? 0 : THREE.MathUtils.smoothstep(t, 0.93, 1);
      poseWings(bird, settle, Math.sin(time * style.beat) * 0.85 * (1 - settle) + 0.1);
      return;
    }
    if (this.away) return;

    poseWings(bird, 1, 0);
    this.nextCry -= dt;
    if (this.nextCry <= 0) {
      this.nextCry = style.cryEvery[0] + rng() * (style.cryEvery[1] - style.cryEvery[0]);
      cry(style.cry, position);
    }
    if (distance > SEE + 10) return;
    if (style.stares) {
      const want = Math.atan2(position.x - player.x, position.z - player.z) - rotation.y;
      // Cổ cú xoay được rất rộng; quá mức đó mới phải quay cả thân.
      const angle = Math.atan2(Math.sin(want), Math.cos(want));
      if (Math.abs(angle) > 2.4) rotation.y += angle * Math.min(1, dt * 2);
      this.glance = angle;
      group.scale.y = 1 + Math.sin(time * 1.6) * 0.012;
      head.children[1].scale.y = (time + position.x) % 4.3 < 0.14 ? 0.1 : 1;
    } else {
      this.nextGlance -= dt;
      if (this.nextGlance <= 0) {
        this.nextGlance = 0.5 + rng() * 2;
        this.glance = (rng() - 0.5) * 2.4;
      }
    }
    head.rotation.y += (this.glance - head.rotation.y) * Math.min(1, dt * (style.stares ? 4 : 14));
  }

  /** Chỗ đậu mới: đủ xa để không giật mình ngay, đủ gần để còn thấy. */
  private pick(player: THREE.Vector3) {
    const fit = this.perches.filter((p) => {
      const d = Math.hypot(p.x - player.x, p.z - player.z);
      return d > 9 && d < 26;
    });
    const list = fit.length ? fit : this.perches;
    return list[Math.floor(this.rng() * list.length)];
  }
}

/** Bướm chập chờn quanh một chỗ, tối thì đi ngủ. */
export class Butterfly implements Animal {
  private readonly phase: number;

  constructor(private readonly wings: Flyer, private readonly x: number, private readonly z: number, rng: Rng) {
    this.phase = rng() * 50;
  }

  update({ time, player, night }: Surroundings) {
    const { group } = this.wings;
    group.visible = night < 0.4 && Math.hypot(this.x - player.x, this.z - player.z) < SEE;
    if (!group.visible) return;
    const t = time * 0.55 + this.phase;
    const x = this.x + Math.sin(t) * 0.8 + Math.sin(t * 2.7) * 0.35;
    const z = this.z + Math.cos(t * 0.8) * 0.8 + Math.cos(t * 3.1) * 0.35;
    const { position, rotation } = group;
    rotation.set(-0.35, Math.atan2(position.x - x, position.z - z), 0, 'YXZ');
    position.set(x, 1 + Math.sin(t * 1.9) * 0.35 + Math.sin(time * 7 + this.phase) * 0.05, z);
    group.scale.setScalar(1.25 * (1 - night / 0.4));
    poseWings(this.wings, 0, 0.35 + Math.sin(time * 19 + this.phase) * 0.95);
  }
}
