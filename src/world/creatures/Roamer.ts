import { CELL } from '../../config';
import type { Maze } from '../../maze/generate';
import { inSight } from '../../maze/path';
import type { Rng } from '../../maze/rng';

export interface Habits {
  walk: number;
  run: number;
  /** Người chơi tới gần hơn mức này thì con vật bỏ chạy. */
  shyRadius: number;
  /** Đứng yên ít nhất và nhiều nhất bao nhiêu giây. */
  rest: [number, number];
  /** Lệch xa nhất khỏi giữa lối đi; phải nhỏ hơn 1.6 để không chạm trụ. */
  spread: number;
}

/** Tình hình của người chơi, dùng chung cho mọi con vật. */
export interface Prey {
  x: number;
  z: number;
  cell: number;
  /** Số ô đường đi từ người chơi tới từng ô. */
  distance: Int32Array;
  /** Vừa có tiếng động lớn: mọi con trong bán kính này đều hoảng. */
  alarm?: number;
}

/**
 * Con vật chạy trên mặt đất, đi từ điểm trong ô này sang điểm trong ô kề.
 * Các điểm luôn nằm trong lòng lối đi nên đường thẳng giữa chúng không bao giờ chạm tường.
 */
export class Roamer {
  x: number;
  z: number;
  heading = 0;
  speed = 0;
  private from: number;
  private to: number;
  private tx: number;
  private tz: number;
  private timer: number;
  private fleeing = 0;

  constructor(private readonly maze: Maze, start: number, private readonly habits: Habits, private readonly rng: Rng,
    /** Ô không bước vào vì có vật cản ở giữa; -1 nếu không có. */ private readonly avoid = -1) {
    this.from = this.to = start;
    [this.x, this.z] = [this.tx, this.tz] = this.spot(start);
    this.heading = rng() * 6.28;
    this.timer = rng() * habits.rest[1];
  }

  get cell() { return this.maze.index(Math.round(this.x / CELL), Math.round(this.z / CELL)); }

  hiddenFrom(prey: Prey) { return !inSight(this.maze, this.cell, prey.cell); }

  private spot(cell: number): [number, number] {
    const off = () => (this.rng() < 0.5 ? -1 : 1) * this.habits.spread * (0.5 + 0.5 * this.rng());
    return [this.maze.x(cell) * CELL + off(), this.maze.y(cell) * CELL + off()];
  }

  private go(cell: number) {
    this.from = this.to;
    this.to = cell;
    [this.tx, this.tz] = this.spot(cell);
  }

  /** Trả về true đúng lúc con vật vừa giật mình. `bold`: lân la lại gần thay vì tránh xa. */
  update(dt: number, prey: Prey, bold: boolean): boolean {
    const { maze, habits, rng } = this;
    const away = Math.hypot(this.x - prey.x, this.z - prey.z);
    let startled = false;
    const near = away < (bold ? 1.7 : habits.shyRadius) && inSight(maze, this.cell, prey.cell);
    if (!this.fleeing && (near || away < (prey.alarm ?? 0))) {
      startled = true;
      this.fleeing = bold ? 1 : 3 + Math.floor(rng() * 3);
      this.timer = 0;
      // Đang ở giữa đường thì chỉ có thể đi tiếp hoặc quay đầu.
      const gap = (c: number) => Math.hypot(maze.x(c) * CELL - prey.x, maze.y(c) * CELL - prey.z);
      if (this.moving && gap(this.from) > gap(this.to)) this.go(this.from);
    }

    if (!this.moving) {
      this.timer -= dt;
      this.speed = 0;
      if (this.timer <= 0) this.decide(prey, bold, away);
      if (!this.moving) {
        if (bold && away < 9) this.face(prey.x - this.x, prey.z - this.z, dt * 5);
        return startled;
      }
    }

    this.speed = this.fleeing ? habits.run : habits.walk;
    const dx = this.tx - this.x;
    const dz = this.tz - this.z;
    const left = Math.hypot(dx, dz);
    const move = Math.min(left, this.speed * dt);
    if (left > 1e-4) {
      this.x += (dx / left) * move;
      this.z += (dz / left) * move;
      this.face(dx, dz, dt * 12);
    }
    if (move >= left - 1e-4) {
      this.x = this.tx;
      this.z = this.tz;
      this.from = this.to;
      if (this.fleeing) this.fleeing--;
      if (!this.fleeing && rng() < 0.6) this.timer = habits.rest[0] + rng() * (habits.rest[1] - habits.rest[0]);
    }
    return startled;
  }

  private get moving() { return this.x !== this.tx || this.z !== this.tz; }

  private decide(prey: Prey, bold: boolean, away: number) {
    const { maze, rng } = this;
    const here = this.to;
    const next = maze.exits(here).map((d) => maze.neighbor(here, d)).filter((c) => c >= 0 && c !== this.avoid);
    const far = (c: number) => prey.distance[c];
    if (this.fleeing) {
      const best = next.reduce((a, b) => (far(b) + rng() * 0.5 > far(a) ? b : a));
      // Bị dồn vào ngõ cụt: nép lại, chỉ lao qua chân khi người chơi tới sát.
      if (far(best) < far(here) && away > 2.2) {
        this.timer = 0.3;
        // Người chơi đã đi khỏi thì thôi sợ, nếu không nó nép ở đó mãi.
        if (away > this.habits.shyRadius * 1.5) this.fleeing = 0;
      }
      else this.go(best);
      return;
    }
    if (bold && far(here) <= 7) {
      if (far(here) > 1) this.go(next.reduce((a, b) => (far(b) < far(a) ? b : a)));
      else this.timer = 0.6 + rng();
      return;
    }
    const calm = next.filter((c) => far(c) > 1);
    if (calm.length) this.go(calm[Math.floor(rng() * calm.length)]);
    else this.timer = 1;
  }

  private face(dx: number, dz: number, amount: number) {
    const want = Math.atan2(-dx, -dz);
    const turn = Math.atan2(Math.sin(want - this.heading), Math.cos(want - this.heading));
    this.heading += turn * Math.min(1, amount);
  }
}
