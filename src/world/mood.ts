import * as THREE from 'three';
import { CELL } from '../config';
import type { LevelPlan } from '../maze/placement';

/** Sắc đá của từng vùng: đỏ gạch, xanh rêu, xanh lam lạnh, vàng cát. */
const HUES = [0xffc4ae, 0xc6d8a6, 0xb6cbe6, 0xffe3ac];
/** Ra khỏi phòng chừng này mét thì sắc đá trở lại bình thường. */
const FADE = 13;

/** Đá quanh mỗi phòng ngả một màu riêng, để người chơi nhận ra mình đang ở khu nào. */
export function regionTint({ rooms }: LevelPlan) {
  const centers = rooms.map((r, i) => ({ x: (r.x + (r.w - 1) / 2) * CELL, z: (r.y + (r.h - 1) / 2) * CELL, hue: new THREE.Color(HUES[i % HUES.length]) }));
  return (x: number, z: number) => {
    const color = new THREE.Color(1, 1, 1);
    let total = 0;
    const sum = new THREE.Color(0, 0, 0);
    let strongest = 0;
    for (const c of centers) {
      const near = 1 - THREE.MathUtils.smoothstep(Math.hypot(c.x - x, c.z - z), FADE * 0.35, FADE);
      strongest = Math.max(strongest, near);
      total += near;
      sum.add(c.hue.clone().multiplyScalar(near));
    }
    return total ? color.lerp(sum.multiplyScalar(1 / total), strongest) : color;
  };
}
