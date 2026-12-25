import { CELL, FUEL, FUEL_BUDGET, MEDAL, OIL_EVERY, PLAYER, STARS, TOOLS } from '../config';
import type { LevelSpec, RouteKind, SymbolId, ToolKind } from '../levels';
import { DX, DY, generateMaze, type Maze } from './generate';
import { distancesFrom, pathBetween, shortestTour } from './path';
import { createRng, randInt, shuffle, type Rng } from './rng';
import { addLoops, carveRooms, placeBolts, roomCells, type Bolt, type Room } from './rooms';
import { carryTour, keyTour, orderedTour } from './solver';

export type FuelKind = keyof typeof FUEL;

/** Cần gạt dựa vào tường phía `dir`. */
export interface Lever { cell: number; dir: number; symbol: SymbolId }

/** Một cách thoát và cửa ra của nó trên tường biên. */
export interface Route {
  kind: RouteKind;
  cell: number;
  dir: number;
  /** Thời gian chuẩn (giây) nếu biết trước đường đi. */
  seconds: number;
}

export interface LevelPlan {
  seed: number;
  maze: Maze;
  start: number;
  routes: Route[];
  keys: number[];
  fuel: { cell: number; kind: FuelKind }[];
  /** `dir` là bức tường mà công cụ dựa vào. */
  tools: { cell: number; kind: ToolKind; dir: number }[];
  bolts: Bolt[];
  rooms: Room[];
  /** Theo đúng thứ tự phải gạt. */
  levers: Lever[];
  /** Cửa đá đã mòn, không còn khắc thứ tự. */
  worn: boolean;
  /** Giếng giữa mê cung; `seconds` là thời gian chuẩn để mang dây tới miệng giếng. */
  well: { cell: number; seconds: number } | null;
  /** Các ô có vụn gỗ, đi từ cửa gỗ tới chỗ để rìu. */
  chips: number[];
}

/** Cách thoát lâu nhất không quá chừng này lần cách nhanh nhất. */
const MAX_IMBALANCE = 1.4;
const ATTEMPTS = 60;
/** Chừng này lần đầu luôn để rìu trong phòng; sau đó mới cho để ở góc khác. */
const ROOM_ATTEMPTS = 5;

const permutations = <T>(list: T[]): T[][] => (list.length < 2 ? [list]
  : list.flatMap((x, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [x, ...rest])));

const borderDirs = (maze: Maze, cell: number) => [0, 1, 2, 3].filter((d) => maze.neighbor(cell, d) < 0);
const walk = (cells: number, speed = PLAYER.walkSpeed) => (cells * CELL) / speed;

/** Đi tay không, rồi mang rìu, rồi phá cửa. */
const axeSeconds = (empty: number, loaded: number) =>
  walk(empty) + walk(loaded, PLAYER.walkSpeed * TOOLS.heavy) + TOOLS.chops * TOOLS.chopSeconds;

/** Lối bí mật cố tình ngắn hơn, còn lối giếng dài thêm cả bản đồ bên dưới, nên không đem ra so. */
const imbalance = ({ routes }: LevelPlan) => {
  const times = routes.filter((r) => r.kind !== 'secret').map((r) => r.seconds);
  return times.length ? Math.max(...times) / Math.min(...times) : 1;
};

/** Mọi ô luôn thông nhau dù chưa mở cửa nào, nên không cách thoát nào có thể bị kẹt. */
export function createLevel(seed: number, spec: LevelSpec): LevelPlan {
  let best: LevelPlan | undefined;
  for (let i = 0; i < ATTEMPTS; i++) {
    const plan = build(seed, createRng(seed + i * 0x9e3779b9), spec, i >= ROOM_ATTEMPTS);
    if (!best || imbalance(plan) < imbalance(best)) best = plan;
    if (imbalance(best) <= MAX_IMBALANCE) break;
  }
  return best!;
}

function build(seed: number, rng: Rng, spec: LevelSpec, anywhere: boolean): LevelPlan {
  const maze = generateMaze(spec.size, spec.size, rng);
  const deep = spec.routes.includes('rope');
  const rooms = carveRooms(maze, rng, spec.rooms, deep);
  addLoops(maze, rng, Math.round(maze.size * 0.03));
  const border = Array.from({ length: maze.size }, (_, i) => i).filter((c) => borderDirs(maze, c).length);

  const start = border[randInt(rng, border.length)];
  const fromStart = distancesFrom(maze, start);
  const taken = new Set([start]);
  const wellCell = deep ? maze.index(maze.width >> 1, maze.height >> 1) : -1;
  if (deep) taken.add(wellCell);
  /** Khoảng cách từ mỗi ô tới thứ gần nhất đã đặt. */
  const nearest = fromStart.slice();
  const take = (cell: number) => {
    taken.add(cell);
    distancesFrom(maze, cell).forEach((d, i) => { nearest[i] = Math.min(nearest[i], d); });
    return cell;
  };
  const placeFar = (cells: Iterable<number>, bonus: (cell: number) => number) => {
    let best = -1;
    let bestScore = -Infinity;
    for (const c of cells) {
      if (taken.has(c)) continue;
      const score = nearest[c] + bonus(c) + rng() * 2;
      if (score > bestScore) { best = c; bestScore = score; }
    }
    return take(best);
  };
  const everywhere = Array.from({ length: maze.size }, (_, i) => i);

  // Mỗi cửa ra ở xa điểm đầu và xa các cửa khác.
  const routes: Route[] = spec.routes.filter((k) => k !== 'rope').map((kind) => {
    const cell = placeFar(border, () => 0);
    const dirs = borderDirs(maze, cell);
    return { kind, cell, dir: dirs[randInt(rng, dirs.length)], seconds: 0 };
  });
  const routeOf = (kind: RouteKind) => routes.find((r) => r.kind === kind);

  const keys: number[] = [];
  const gate = routeOf('keys');
  if (gate) {
    for (let i = 0; i < spec.keys; i++) keys.push(placeFar(everywhere, (c) => (maze.isDeadEnd(c) ? spec.size / 2 : 0)));
    gate.seconds = walk(shortestTour(maze, start, keys, gate.cell));
  }

  const walled = (c: number) => [0, 1, 2, 3].findIndex((d) => maze.hasWall(c, d) && !routes.some((r) => r.cell === c && r.dir === d));
  const slab = routeOf('levers');
  const levers: Lever[] = [];
  if (slab) {
    const symbols = shuffle(rng, ['sun', 'moon', 'star', 'wave'] as SymbolId[]);
    const places = everywhere.filter((c) => walled(c) >= 0);
    for (let i = 0; i < (spec.levers ?? 3); i++) {
      const cell = placeFar(places, (c) => (maze.isDeadEnd(c) ? spec.size / 3 : 0));
      levers.push({ cell, dir: walled(cell), symbol: symbols[i] });
    }
    // Đọc ký hiệu trên cửa trước, rồi gạt lần lượt, rồi quay lại.
    const maps = new Map([start, slab.cell, ...levers.map((l) => l.cell)].map((c) => [c, distancesFrom(maze, c)]));
    const length = (order: Lever[]) => {
      const stops = [start, slab.cell, ...order.map((l) => l.cell), slab.cell];
      return walk(stops.slice(1).reduce((sum, c, i) => sum + maps.get(stops[i])![c], 0));
    };
    // Chọn thứ tự khiến lối này dài ngang lối chìa khóa.
    const goal = gate?.seconds ?? 0;
    const order = permutations(levers).reduce((a, b) => (Math.abs(length(b) - goal) < Math.abs(length(a) - goal) ? b : a));
    levers.splice(0, levers.length, ...order);
    slab.seconds = length(levers);
  }
  const crack = routeOf('secret');
  if (crack) crack.seconds = walk(fromStart[crack.cell]);

  const tools: LevelPlan['tools'] = [];
  let well: LevelPlan['well'] = null;
  if (deep) {
    // Dây ở xa cả điểm đầu lẫn giếng để không vớ được ngay.
    const toWell = distancesFrom(maze, wellCell);
    const cell = placeFar(everywhere.filter((c) => walled(c) >= 0), (c) => Math.min(fromStart[c], toWell[c]) * 0.5);
    tools.push({ cell, kind: 'rope', dir: walled(cell) });
    well = { cell: wellCell, seconds: walk(fromStart[cell] + toWell[cell]) };
  }
  let chips: number[] = [];
  const door = routeOf('axe');
  if (door) {
    const toDoor = distancesFrom(maze, door.cell);
    const seconds = (c: number) => axeSeconds(fromStart[c], toDoor[c]);
    // Ưu tiên để trong phòng, ở chỗ khiến đường này dài ngang đường chìa khóa.
    const free = (cells: number[]) => cells.filter((c) => !taken.has(c) && walled(c) >= 0 && fromStart[c] >= spec.size / 3 && toDoor[c] >= spec.size / 3);
    const inRooms = free(rooms.flatMap((r) => roomCells(maze, r)));
    const goal = gate?.seconds ?? slab?.seconds ?? walk(spec.size * 3);
    // Phòng nào cũng quá gần thì để rìu ở góc khác cho hai lối dài ngang nhau.
    const options = inRooms.length && (!anywhere || inRooms.some((c) => seconds(c) * MAX_IMBALANCE >= goal)) ? inRooms : free(everywhere);
    const cell = take(options.reduce((a, b) => (Math.abs(seconds(b) - goal) < Math.abs(seconds(a) - goal) ? b : a)));
    tools.push({ cell, kind: 'axe', dir: walled(cell) });
    door.seconds = seconds(cell);
    chips = pathBetween(maze, door.cell, cell);
  }

  const fuel: LevelPlan['fuel'] = [];
  if (spec.fuel) {
    const longest = Math.max(...routes.map((r) => r.seconds), well?.seconds ?? 0);
    const average = (FUEL.wood * (OIL_EVERY - 1) + FUEL.oil) / OIL_EVERY;
    const wanted = Math.ceil((longest * FUEL_BUDGET) / spec.torchSeconds / average);
    const count = Math.min(wanted, Math.floor(maze.size / 8));
    for (let i = 0; i < count; i++) {
      fuel.push({ cell: placeFar(everywhere, () => 0), kind: i % OIL_EVERY === OIL_EVERY - 1 ? 'oil' : 'wood' });
    }
  }

  const bolts = placeBolts(maze, rng, start, spec.bolts, [...tools, ...levers].map((t) => t.cell));
  if (bolts.length) {
    // Đường tắt làm đổi lộ trình nhanh nhất, nên tính lại thời gian chuẩn.
    if (gate) gate.seconds = walk(keyTour(maze, bolts, start, keys, gate.cell));
    if (slab) slab.seconds = walk(orderedTour(maze, bolts, start, [slab.cell, ...levers.map((l) => l.cell), slab.cell]));
    if (crack) crack.seconds = walk(orderedTour(maze, bolts, start, [crack.cell]));
    if (well) well.seconds = walk(orderedTour(maze, bolts, start, [tools.find((t) => t.kind === 'rope')!.cell, well.cell]));
    if (door) {
      const { empty, loaded } = carryTour(maze, bolts, start, tools.find((t) => t.kind === 'axe')!.cell, door.cell, 1 / TOOLS.heavy);
      door.seconds = axeSeconds(empty, loaded);
    }
  }
  return { seed, maze, start, routes, keys, fuel, tools, levers, worn: spec.worn ?? false, well, chips, rooms, bolts };
}

/** Chỗ để công cụ lúc đầu và chỗ dựng cần gạt: sát tường để không chắn lối đi. */
export function toolSpot({ maze }: LevelPlan, { cell, dir }: { cell: number; dir: number }) {
  return { x: maze.x(cell) * CELL + DX[dir] * TOOLS.offset, z: maze.y(cell) * CELL + DY[dir] * TOOLS.offset };
}

/** Đồng hồ hiện tới phần trăm giây, nên sao cũng so ở mức đó. */
export const hundredths = (seconds: number) => Math.floor(seconds * 100 + 1e-6);

export function starsFor(seconds: number, parSeconds: number): 1 | 2 | 3 {
  if (hundredths(seconds) <= hundredths(parSeconds * STARS.three)) return 3;
  return hundredths(seconds) <= hundredths(parSeconds * STARS.two) ? 2 : 1;
}

export const earnsMedal = (seconds: number, parSeconds: number) => hundredths(seconds) <= hundredths(parSeconds * MEDAL);
