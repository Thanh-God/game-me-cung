import type { Mark } from '../world/Marks';

/** Mũi tên phải vẽ trong tầm này quanh đài nước. */
const REACH = 3.6;
/** Lệch hướng tối đa so với tâm bể (radian). */
const AIM = 0.6;
const ARROWS = 4;
/** Khoảng hở lớn nhất giữa hai mũi tên cạnh nhau; lớn hơn thì chưa phải là vây quanh. */
const GAP = 2.45;
/** Trời tối tới mức này thì đèn lồng cũng đã thắp. */
const DARK = 0.5;

/** Đủ mũi tên phấn vây quanh và cùng chỉ vào một điểm. */
export function surrounded(marks: readonly Mark[], x: number, z: number) {
  const angles = marks.filter((m) => {
    const [dx, dz] = [x - m.x, z - m.z];
    const away = Math.hypot(dx, dz);
    return away > 0 && away < REACH && (-Math.sin(m.yaw) * dx - Math.cos(m.yaw) * dz) / away > Math.cos(AIM);
  }).map((m) => Math.atan2(m.z - z, m.x - x)).sort((a, b) => a - b);
  return angles.length >= ARROWS
    && angles.every((a, i) => (i + 1 < angles.length ? angles[i + 1] : angles[0] + Math.PI * 2) - a < GAP);
}

/** Đài nước ở khu vườn đầu tiên: lối vào màn ẩn. Không đụng tới Three.js. */
export class Pool {
  open = false;
  private stirred = false;

  constructor(readonly x: number, readonly z: number) {}

  /** `stir`: vừa đủ mũi tên nhưng trời còn sáng. `open`: nước vừa rút. */
  check(marks: readonly Mark[], night: number): 'stir' | 'open' | null {
    if (this.open) return null;
    if (!surrounded(marks, this.x, this.z)) {
      this.stirred = false;
      return null;
    }
    if (night > DARK) {
      this.open = true;
      return 'open';
    }
    if (this.stirred) return null;
    this.stirred = true;
    return 'stir';
  }
}
