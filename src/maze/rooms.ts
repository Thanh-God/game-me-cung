import { Maze, opposite } from './generate';
import { distancesFrom, stepsBetween } from './path';
import { randInt, type Rng } from './rng';

/** Khoảng trống hình chữ nhật, tính theo ô. */
export interface Room { x: number; y: number; w: number; h: number }
/** Cửa then giữa ô `cell` và ô kề theo hướng `dir`; chỉ mở được từ phía `cell`. */
export interface Bolt { cell: number; dir: number }

export const roomCells = (maze: Maze, { x, y, w, h }: Room) =>
  Array.from({ length: w * h }, (_, i) => maze.index(x + (i % w), y + Math.floor(i / w)));

/** Đục vài phòng cách nhau ít nhất một ô; `center`: phòng đầu tiên rộng 3×3 ở chính giữa. */
export function carveRooms(maze: Maze, rng: Rng, count: number, center = false): Room[] {
  const rooms: Room[] = [];
  const open = (room: Room) => {
    const { x, y, w, h } = room;
    rooms.push(room);
    for (const c of roomCells(maze, room)) {
      if (maze.x(c) < x + w - 1) maze.carve(c, 1);
      if (maze.y(c) < y + h - 1) maze.carve(c, 2);
    }
  };
  if (center) open({ x: (maze.width >> 1) - 1, y: (maze.height >> 1) - 1, w: 3, h: 3 });
  for (let tries = 0; rooms.length < count && tries < 200; tries++) {
    const w = 2 + randInt(rng, 2);
    const h = w === 3 ? 2 + randInt(rng, 2) : 2;
    const x = randInt(rng, maze.width - w + 1);
    const y = randInt(rng, maze.height - h + 1);
    if (rooms.some((r) => x <= r.x + r.w && r.x <= x + w && y <= r.y + r.h && r.y <= y + h)) continue;
    open({ x, y, w, h });
  }
  return rooms;
}

/** Mọi bức tường ngăn hai ô kề nhau, mỗi bức một lần. */
function innerWalls(maze: Maze) {
  const walls: { cell: number; dir: number; next: number }[] = [];
  for (let cell = 0; cell < maze.size; cell++) {
    for (const dir of [1, 2]) {
      const next = maze.neighbor(cell, dir);
      if (next >= 0 && maze.hasWall(cell, dir)) walls.push({ cell, dir, next });
    }
  }
  return walls;
}

/** Tạo đường vòng: phá bức tường nối hai chỗ vốn phải đi xa nhất mới tới nhau. */
export function addLoops(maze: Maze, rng: Rng, count: number) {
  for (let i = 0; i < count; i++) {
    const walls = innerWalls(maze);
    if (!walls.length) return;
    let best = walls[0];
    let longest = -1;
    for (let k = 0; k < 24; k++) {
      const wall = walls[randInt(rng, walls.length)];
      const detour = stepsBetween(maze, wall.cell, wall.next);
      if (detour > longest) { best = wall; longest = detour; }
    }
    maze.carve(best.cell, best.dir);
  }
}

/** Cửa then đặt ở nơi mở ra thì tiết kiệm được nhiều đường nhất khi quay về, kể cả khi các cửa trước đã mở. */
export function placeBolts(maze: Maze, rng: Rng, start: number, count: number, avoid: number[]): Bolt[] {
  const opened = new Maze(maze.width, maze.height);
  opened.walls.set(maze.walls);
  const bolts: Bolt[] = [];
  while (bolts.length < count) {
    const fromStart = distancesFrom(opened, start);
    let best: Bolt | undefined;
    let most = maze.width * 0.5;
    for (const { cell, dir, next } of innerWalls(opened)) {
      if (avoid.includes(cell) || avoid.includes(next)) continue;
      const gain = fromStart[next] - fromStart[cell];
      const score = Math.abs(gain) + rng() * 2;
      if (score <= most) continue;
      most = score;
      best = gain > 0 ? { cell: next, dir: opposite(dir) } : { cell, dir };
    }
    if (!best) break;
    bolts.push(best);
    opened.carve(best.cell, best.dir);
  }
  return bolts;
}
