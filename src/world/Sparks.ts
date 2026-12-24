import * as THREE from 'three';
import { glowTexture } from './textures';

const COUNT = 220;
const FIREFLIES = 26;
const SPACING = 1.1;
const TRAIL_SECONDS = 14;

const glowPoints = (count: number, size: number) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3).fill(-9), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  const points = new THREE.Points(g, new THREE.PointsMaterial({
    map: glowTexture(), size, vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
  }));
  points.frustumCulled = false;
  return points;
};

/** Tia sáng bung ra khi nhặt đồ, mở cửa. */
export class Sparks {
  readonly points = glowPoints(COUNT, 0.16);
  private readonly parts = Array.from({ length: COUNT }, () => ({ v: new THREE.Vector3(), color: new THREE.Color(), life: 0, span: 1, fall: 0 }));
  private next = 0;

  /** `fall` là gia tốc rơi; âm thì bay lên. */
  burst(x: number, y: number, z: number, color: number, count: number, speed: number, fall = 3, spread = 0) {
    const { position } = this.points.geometry.attributes;
    for (let n = 0; n < count; n++) {
      const i = this.next = (this.next + 1) % COUNT;
      const p = this.parts[i];
      const r = () => Math.random() * 2 - 1;
      p.v.set(r(), r() * 0.7 + 0.5, r()).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.6));
      p.color.set(color);
      p.life = p.span = 0.5 + Math.random() * 0.6;
      p.fall = fall;
      position.setXYZ(i, x + r() * spread, y + r() * spread * 0.5, z + r() * spread);
    }
  }

  update(dt: number) {
    const { position, color } = this.points.geometry.attributes;
    let active = false;
    this.parts.forEach((p, i) => {
      if (p.life <= 0) return;
      active = true;
      p.life -= dt;
      p.v.y -= p.fall * dt;
      p.v.multiplyScalar(1 - dt * 1.5);
      const k = Math.max(0, p.life / p.span);
      position.setXYZ(i, position.getX(i) + p.v.x * dt, position.getY(i) + p.v.y * dt, position.getZ(i) + p.v.z * dt);
      color.setXYZ(i, p.color.r * k, p.color.g * k, p.color.b * k);
    });
    if (active) position.needsUpdate = color.needsUpdate = true;
  }
}

/** Đàn đom đóm bay dọc đường tới mục tiêu khi người chơi xin gợi ý mạnh. */
export class Fireflies {
  readonly points = glowPoints(FIREFLIES, 0.34);
  private path: { x: number; z: number; s: number }[] = [];
  private left = 0;

  show(path: { x: number; z: number }[]) {
    let s = 0;
    this.path = path.map((p, i) => {
      if (i) s += Math.hypot(p.x - path[i - 1].x, p.z - path[i - 1].z);
      return { ...p, s };
    });
    this.left = path.length > 1 ? TRAIL_SECONDS : 0;
  }

  update(time: number, dt: number) {
    this.points.visible = this.left > 0;
    if (this.left <= 0) return;
    this.left -= dt;
    const { position, color } = this.points.geometry.attributes;
    const length = Math.min(this.path[this.path.length - 1].s, FIREFLIES * SPACING);
    const fade = Math.min(1, this.left, TRAIL_SECONDS - this.left);
    for (let i = 0; i < FIREFLIES; i++) {
      const s = (i * SPACING + time * 2.6) % length;
      const k = Math.max(1, this.path.findIndex((p) => p.s >= s));
      const a = this.path[k - 1];
      const b = this.path[k];
      const t = (s - a.s) / Math.max(0.001, b.s - a.s);
      position.setXYZ(i,
        a.x + (b.x - a.x) * t + Math.sin(time * 1.7 + i * 2.1) * 0.22,
        1 + Math.sin(time * 2.3 + i * 1.3) * 0.28,
        a.z + (b.z - a.z) * t + Math.cos(time * 1.9 + i * 1.7) * 0.22);
      const g = fade * Math.min(1, s, length - s) * (0.7 + 0.3 * Math.sin(time * 6 + i * 4));
      color.setXYZ(i, 0.75 * g, 1.1 * g, 0.35 * g);
    }
    position.needsUpdate = color.needsUpdate = true;
  }
}
