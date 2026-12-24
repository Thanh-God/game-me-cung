import { CELL, DOORWAY, PILLAR, WALL_THICKNESS } from '../config';
import { DX, DY, opposite, type Maze } from './generate';

export interface Rect { x0: number; z0: number; x1: number; z1: number }
export interface Vec2 { x: number; z: number }

/** Va chạm 2D nhìn từ trên xuống. Tâm ô (x, y) nằm tại (x * CELL, y * CELL). */
export class MazeCollider {
  private readonly perCell: Rect[][] = [];
  /** Phần tường (không tính trụ) theo `cell * 4 + dir`. */
  private readonly walls = new Map<number, Rect>();
  private readonly low: Rect[] = [];

  constructor(private readonly maze: Maze) {
    const t = WALL_THICKNESS / 2;
    const p = PILLAR / 2;
    const half = CELL / 2;
    for (let cell = 0; cell < maze.size; cell++) {
      const cx = maze.x(cell) * CELL;
      const cz = maze.y(cell) * CELL;
      const rects: Rect[] = [];
      for (let d = 0; d < 4; d++) {
        if (!maze.hasWall(cell, d)) continue;
        const mx = cx + DX[d] * half;
        const mz = cz + DY[d] * half;
        const ex = DX[d] ? t : half;
        const ez = DY[d] ? t : half;
        const wall = { x0: mx - ex, z0: mz - ez, x1: mx + ex, z1: mz + ez };
        this.walls.set(cell * 4 + d, wall);
        rects.push(wall);
        for (const s of [-1, 1]) {
          const px = mx + (DX[d] ? 0 : s * half);
          const pz = mz + (DY[d] ? 0 : s * half);
          rects.push({ x0: px - p, z0: pz - p, x1: px + p, z1: pz + p });
        }
      }
      this.perCell.push(rects);
    }
  }

  /** Vật cản thấp: chặn bước chân nhưng không chặn camera. */
  block(x: number, z: number, halfX: number, halfZ = halfX) {
    this.low.push({ x0: x - halfX, z0: z - halfZ, x1: x + halfX, z1: z + halfZ });
  }

  /** Hình tròn này không chạm tường hay vật cản nào. */
  fits(x: number, z: number, radius: number) {
    return ![...this.near(x, z), ...this.low].some((r) => pushOut({ x, z }, r, radius));
  }

  /** Cửa ở cạnh này vừa mở: chỉ còn hai bên khung cửa. */
  open(cell: number, dir: number) {
    const next = this.maze.neighbor(cell, dir);
    for (const [c, d] of [[cell, dir], [next, opposite(dir)]]) {
      if (c < 0) continue;
      const wall = this.walls.get(c * 4 + d);
      if (!wall) continue;
      this.walls.delete(c * 4 + d);
      const { x0, x1, z0, z1 } = wall;
      const jamb = CELL / 2 - DOORWAY / 2;
      this.perCell[c] = this.perCell[c].filter((r) => r !== wall).concat(DX[d]
        ? [{ x0, x1, z0, z1: z0 + jamb }, { x0, x1, z0: z1 - jamb, z1 }]
        : [{ x0, x1: x0 + jamb, z0, z1 }, { x0: x1 - jamb, x1, z0, z1 }]);
    }
  }

  cellAt(x: number, z: number) {
    const cx = Math.min(this.maze.width - 1, Math.max(0, Math.round(x / CELL)));
    const cy = Math.min(this.maze.height - 1, Math.max(0, Math.round(z / CELL)));
    return this.maze.index(cx, cy);
  }

  /** Số lớp tường mà đoạn thẳng from→to đi xuyên qua; cửa đã mở thì không tính. */
  wallsBetween(from: Vec2, to: Vec2) {
    let count = 0;
    // Xét lần lượt các đường lưới dọc rồi các đường lưới ngang bị cắt.
    for (const [a, b, dir] of [['x', 'z', 1], ['z', 'x', 2]] as const) {
      const [lo, hi] = from[a] < to[a] ? [from, to] : [to, from];
      for (let k = Math.round(lo[a] / CELL); k < Math.round(hi[a] / CELL); k++) {
        const t = ((k + 0.5) * CELL - lo[a]) / (hi[a] - lo[a]);
        const at = { x: 0, z: 0, [b]: lo[b] + (hi[b] - lo[b]) * t, [a]: k * CELL };
        if (this.walls.has(this.cellAt(at.x, at.z) * 4 + dir)) count++;
      }
    }
    return count;
  }

  private *near(x: number, z: number) {
    const cell = this.cellAt(x, z);
    const cx = this.maze.x(cell);
    const cy = this.maze.y(cell);
    for (let y = cy - 1; y <= cy + 1; y++) {
      for (let xx = cx - 1; xx <= cx + 1; xx++) {
        if (this.maze.inside(xx, y)) yield* this.perCell[this.maze.index(xx, y)];
      }
    }
  }

  /** Di chuyển hình tròn, trượt dọc tường. Chia nhỏ bước đi để không xuyên tường. */
  move(pos: Vec2, dx: number, dz: number, radius: number) {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (radius * 0.5)));
    for (let i = 0; i < steps; i++) {
      pos.x += dx / steps;
      pos.z += dz / steps;
      for (let pass = 0; pass < 3; pass++) {
        let moved = false;
        for (const r of this.near(pos.x, pos.z)) moved = pushOut(pos, r, radius) || moved;
        for (const r of this.low) moved = pushOut(pos, r, radius) || moved;
        if (!moved) break;
      }
    }
  }

  /** Tỉ lệ 0..1 của đoạn from→to đi được trước khi chạm tường (tường được nới thêm `pad`). */
  clearFraction(from: Vec2, to: Vec2, pad: number) {
    let best = 1;
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    for (const r of this.near(from.x, from.z)) {
      let t0 = 0;
      let t1 = 1;
      let hit = true;
      for (const [o, d, lo, hi] of [
        [from.x, dx, r.x0 - pad, r.x1 + pad],
        [from.z, dz, r.z0 - pad, r.z1 + pad],
      ]) {
        if (Math.abs(d) < 1e-9) {
          if (o <= lo || o >= hi) hit = false;
          continue;
        }
        const a = (lo - o) / d;
        const b = (hi - o) / d;
        t0 = Math.max(t0, Math.min(a, b));
        t1 = Math.min(t1, Math.max(a, b));
      }
      if (hit && t0 < t1) best = Math.min(best, t0);
    }
    return best;
  }
}

function pushOut(pos: Vec2, r: Rect, radius: number): boolean {
  const nx = Math.min(r.x1, Math.max(r.x0, pos.x));
  const nz = Math.min(r.z1, Math.max(r.z0, pos.z));
  const dx = pos.x - nx;
  const dz = pos.z - nz;
  const d = Math.hypot(dx, dz);
  if (d >= radius - 1e-6) return false;
  if (d > 1e-9) {
    pos.x = nx + (dx / d) * radius;
    pos.z = nz + (dz / d) * radius;
    return true;
  }
  // Tâm nằm trong tường: thoát ra qua mặt gần nhất.
  const sides = [pos.x - r.x0, r.x1 - pos.x, pos.z - r.z0, r.z1 - pos.z];
  const k = sides.indexOf(Math.min(...sides));
  if (k === 0) pos.x = r.x0 - radius;
  else if (k === 1) pos.x = r.x1 + radius;
  else if (k === 2) pos.z = r.z0 - radius;
  else pos.z = r.z1 + radius;
  return true;
}
