import type { Maze } from './generate';
import { distancesFrom } from './path';
import type { Bolt } from './rooms';

/** Rút then và chờ cửa mở tốn chừng bằng đi thêm một ô. */
const BOLT_COST = 1;

/**
 * Lộ trình tối ưu khi có cửa then. Chỉ xét các điểm quan trọng: `points[0]` là chỗ đứng,
 * `stops` điểm tiếp theo phải ghé đủ, rồi tới hai phía của từng cửa then.
 * Trả về số ô ít nhất tới từng trạng thái (điểm, cửa đã mở, điểm đã ghé).
 */
function explore(maze: Maze, bolts: Bolt[], from: number, stops: number[], end: number, opened = 0, steps = (p: number) => distancesFrom(maze, p)) {
  const points = [from, ...stops, end, ...bolts.flatMap((b) => [b.cell, maze.neighbor(b.cell, b.dir)])];
  const n = points.length;
  const near = points.map((p) => {
    const d = steps(p);
    return points.map((q) => d[q]);
  });
  const doors = 1 << bolts.length;
  const at = (point: number, open: number, got: number) => point + n * (open + doors * got);
  const dist = new Int32Array((n * doors) << stops.length).fill(-1);
  const levels: number[][] = [[at(0, opened, 0)]];
  const go = (state: number, d: number) => { if (dist[state] < 0) (levels[d] ??= []).push(state); };
  for (let d = 0; d < levels.length; d++) {
    // Danh sách còn dài thêm trong lúc duyệt vì có bước dài 0 ô.
    for (const state of levels[d] ?? []) {
      if (dist[state] >= 0) continue;
      dist[state] = d;
      const point = state % n;
      const rest = Math.floor(state / n);
      const open = rest % doors;
      const got = Math.floor(rest / doors);
      for (let q = 1; q < n; q++) go(at(q, open, q <= stops.length ? got | (1 << (q - 1)) : got), d + near[point][q]);
      const side = point - stops.length - 2;
      if (side < 0) continue;
      const door = 1 << (side >> 1);
      if (open & door) go(at(point + (side % 2 ? -1 : 1), open, got), d + 1);
      else if (side % 2 === 0) go(at(point + 1, open | door, got), d + 1 + BOLT_COST);
    }
  }
  const all = (1 << stops.length) - 1;
  /** Số ô tới đích, tách theo những cửa đã mở; -1 nếu không có. */
  return Array.from({ length: doors }, (_, open) => dist[at(stops.length + 1, open, all)]);
}

const shortest = (list: number[]) => Math.min(...list.filter((d) => d >= 0));

/** Số ô ít nhất để gom đủ `keys` rồi tới `end`, được dùng cửa then. */
export const keyTour = (maze: Maze, bolts: Bolt[], start: number, keys: number[], end: number) =>
  shortest(explore(maze, bolts, start, keys, end));

/** Số ô ít nhất để đi qua `stops` theo đúng thứ tự; cửa đã mở ở chặng trước vẫn mở ở chặng sau. */
export function orderedTour(maze: Maze, bolts: Bolt[], start: number, stops: number[]) {
  const known = new Map<number, Int32Array>();
  const steps = (p: number) => {
    let d = known.get(p);
    if (!d) known.set(p, d = distancesFrom(maze, p));
    return d;
  };
  let costs = new Map([[0, 0]]);
  let from = start;
  for (const stop of stops) {
    const next = new Map<number, number>();
    for (const [opened, cost] of costs) {
      explore(maze, bolts, from, [], stop, opened, steps).forEach((d, open) => {
        if (d >= 0) next.set(open, Math.min(next.get(open) ?? Infinity, cost + d));
      });
    }
    costs = next;
    from = stop;
  }
  return Math.min(...costs.values());
}

/** Đường nhanh nhất lấy đồ ở `tool` rồi mang tới `end`; `slow` là số lần chậm hơn khi mang đồ. */
export function carryTour(maze: Maze, bolts: Bolt[], start: number, tool: number, end: number, slow: number) {
  let best = { empty: 0, loaded: 0, cost: Infinity };
  explore(maze, bolts, start, [], tool).forEach((empty, opened) => {
    if (empty < 0) return;
    const loaded = shortest(explore(maze, bolts, tool, [], end, opened));
    const cost = empty + loaded * slow;
    if (cost < best.cost) best = { empty, loaded, cost };
  });
  return best;
}
