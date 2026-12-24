import type { Maze } from './generate';

/** Khoảng cách (số ô) từ `from` đến mọi ô; -1 nếu không tới được. */
export function distancesFrom(maze: Maze, from: number): Int32Array {
  // Được gọi hàng nghìn lần khi sinh màn nên tránh tạo mảng tạm.
  const { walls, width } = maze;
  const step = [-width, 1, width, -1];
  const dist = new Int32Array(maze.size).fill(-1);
  const queue = new Int32Array(maze.size);
  queue[0] = from;
  dist[from] = 0;
  for (let head = 0, tail = 1; head < tail; head++) {
    const cell = queue[head];
    for (let dir = 0; dir < 4; dir++) {
      if (walls[cell] & (1 << dir)) continue;
      const next = cell + step[dir];
      if (dist[next] < 0) {
        dist[next] = dist[cell] + 1;
        queue[tail++] = next;
      }
    }
  }
  return dist;
}

/** Bộ nhớ dùng lại giữa các lần gọi `stepsBetween`; `seen[ô] === lượt` nghĩa là đã tới. */
let seen = new Int32Array(0);
let queue = new Int32Array(0);
let turn = 0;

/** Số ô từ `from` tới `to`, dừng ngay khi tới nơi; -1 nếu không tới được. */
export function stepsBetween({ walls, width, size }: Maze, from: number, to: number): number {
  if (seen.length < size) { seen = new Int32Array(size); queue = new Int32Array(size); turn = 0; }
  turn++;
  queue[0] = from;
  seen[from] = turn;
  for (let head = 0, tail = 1, steps = 0; head < tail; steps++) {
    for (const end = tail; head < end; head++) {
      const cell = queue[head];
      if (cell === to) return steps;
      const w = walls[cell];
      if (!(w & 1) && seen[cell - width] !== turn) { seen[cell - width] = turn; queue[tail++] = cell - width; }
      if (!(w & 2) && seen[cell + 1] !== turn) { seen[cell + 1] = turn; queue[tail++] = cell + 1; }
      if (!(w & 4) && seen[cell + width] !== turn) { seen[cell + width] = turn; queue[tail++] = cell + width; }
      if (!(w & 8) && seen[cell - 1] !== turn) { seen[cell - 1] = turn; queue[tail++] = cell - 1; }
    }
  }
  return -1;
}

/** Các ô trên một đường đi ngắn nhất, gồm cả hai đầu. */
export function pathBetween(maze: Maze, from: number, to: number): number[] {
  const dist = distancesFrom(maze, to);
  const path = [from];
  while (path[path.length - 1] !== to) {
    const c = path[path.length - 1];
    path.push(maze.exits(c).map((d) => maze.neighbor(c, d)).find((n) => dist[n] === dist[c] - 1)!);
  }
  return path;
}

/** Độ dài (số ô) của lộ trình ngắn nhất từ `start` qua hết `stops` rồi tới `end`. */
export function shortestTour(maze: Maze, start: number, stops: number[], end: number): number {
  const maps = stops.map((s) => distancesFrom(maze, s));
  let best = Infinity;
  const visit = (last: number, used: number, length: number) => {
    if (length >= best) return;
    if (used === (1 << stops.length) - 1) {
      best = Math.min(best, length + (last < 0 ? distancesFrom(maze, start)[end] : maps[last][end]));
      return;
    }
    for (let i = 0; i < stops.length; i++) {
      if (used & (1 << i)) continue;
      visit(i, used | (1 << i), length + (last < 0 ? maps[i][start] : maps[last][stops[i]]));
    }
  };
  visit(-1, 0, 0);
  return best;
}

/** Hai ô nhìn thẳng thấy nhau, không bị tường chắn. */
export function inSight(maze: Maze, a: number, b: number) {
  if (a === b) return true;
  const dx = maze.x(b) - maze.x(a);
  const dy = maze.y(b) - maze.y(a);
  if (dx && dy) return false;
  const dir = dx ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0;
  for (let c = a; c !== b; c = maze.neighbor(c, dir)) if (maze.hasWall(c, dir)) return false;
  return true;
}
