import { distancesFrom } from './path';
import type { LevelPlan } from './placement';

/** Ô giấu trang sổ tay: ngõ cụt còn trống, xa mọi thứ mà người chơi phải ghé qua. Không dùng tới rng nên mê cung giữ nguyên. */
export function placePage({ maze, start, routes, keys, fuel, tools, levers, well }: LevelPlan): number {
  const stops = [start, ...routes.map((r) => r.cell), ...keys, ...[...fuel, ...tools, ...levers].map((o) => o.cell), ...(well ? [well.cell] : [])];
  const maps = stops.map((c) => distancesFrom(maze, c));
  const free = Array.from({ length: maze.size }, (_, c) => c).filter((c) => !stops.includes(c));
  const deadEnds = free.filter((c) => maze.isDeadEnd(c));
  const away = (cell: number) => Math.min(...maps.map((m) => m[cell]));
  // Nhiều ngõ cụt xa ngang nhau thì chọn chỗ xa điểm đầu hơn.
  const score = (cell: number) => away(cell) + maps[0][cell] / 1000;
  return (deadEnds.length ? deadEnds : free).reduce((a, b) => (score(b) > score(a) ? b : a));
}
