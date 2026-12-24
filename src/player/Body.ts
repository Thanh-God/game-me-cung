import * as THREE from 'three';

/** Chuyển động của nhân vật trong một khung hình. */
export interface Motion {
  /** Quãng đường đã đi, dùng cho nhịp bước. */
  travelled: number;
  speed: number;
  /** Tiến độ nhát chém 0..1; 1 là đang nghỉ. */
  swing: number;
}

/** Thân nhân vật, nhìn về -Z. */
export interface Body {
  readonly root: THREE.Group;
  /** Điểm gắn đuốc ở bàn tay phải; trục Y hướng lên. */
  readonly hand: THREE.Group;
  /** Điểm gắn công cụ ở bàn tay trái. */
  readonly offhand: THREE.Group;
  animate(dt: number, motion: Motion): void;
}

/** Lưỡi rìu chạm cửa ở phần này của nhát chém. */
export const CHOP_IMPACT = 0.45;

/** Góc vung của một nhát chém: giơ lên chậm, bổ xuống nhanh, rồi thu về. */
export function chopAngle(t: number) {
  if (t >= 1) return 0;
  if (t < CHOP_IMPACT * 0.65) return 1.5 * THREE.MathUtils.smoothstep(t, 0, CHOP_IMPACT * 0.65);
  if (t < CHOP_IMPACT) return THREE.MathUtils.lerp(1.5, -0.55, (t - CHOP_IMPACT * 0.65) / (CHOP_IMPACT * 0.35));
  return -0.55 * (1 - THREE.MathUtils.smoothstep(t, CHOP_IMPACT + 0.1, 1));
}
