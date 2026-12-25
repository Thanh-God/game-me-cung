import { CELL, TOOLS, WELL } from '../config';
import type { Objective } from '../contracts';
import { SYMBOL_LABELS, TOOL_LABELS, type RouteKind, type ToolKind } from '../levels';
import { DX, DY } from '../maze/generate';
import { inSight, pathBetween } from '../maze/path';
import { toolSpot, type Lever, type LevelPlan, type Route } from '../maze/placement';
import type { Bolt } from '../maze/rooms';

export interface GroundTool {
  readonly kind: ToolKind;
  x: number;
  z: number;
  /** Còn ở đúng chỗ ban đầu. */
  untouched: boolean;
  seen: boolean;
}

/** Việc phím E sẽ làm ngay lúc này. `blocked` chỉ để giải thích vì sao chưa được. */
export type Action =
  | { kind: 'take'; tool: GroundTool; prompt: string }
  | { kind: 'chop'; route: Route; prompt: string }
  | { kind: 'unbolt'; bolt: Bolt; prompt: string }
  | { kind: 'pull'; lever: Lever; prompt: string }
  | { kind: 'push'; route: Route; prompt: string }
  /** Buộc dây vào giếng; leo xuống hầm; leo lên lại vườn. */
  | { kind: 'tie' | 'down' | 'up'; prompt: string }
  /** Bước vào đài nước đã cạn. */
  | { kind: 'dive'; prompt: string }
  | { kind: 'blocked'; prompt: string };

export interface Stance { x: number; z: number; cell: number; yaw: number }

const TAKE_RADIUS = 1.7;
const SEE_RADIUS = 11;
const POOL_REACH = 2.4;
/** Đứng cách tâm ô về phía cửa chừng này thì với tới cửa. */
const DOOR_REACH = 0;

/** Vị trí so với cửa: `depth` tính từ tâm ô ra phía cửa, `side` là độ lệch ngang. */
function toDoor(plan: LevelPlan, at: Stance, cell: number, dir: number) {
  const x = at.x - plan.maze.x(cell) * CELL;
  const z = at.z - plan.maze.y(cell) * CELL;
  return { depth: x * DX[dir] + z * DY[dir], side: Math.abs(x * DY[dir]) + Math.abs(z * DX[dir]) };
}

const facing = (at: Stance, x: number, z: number) => {
  const dx = x - at.x;
  const dz = z - at.z;
  return (-Math.sin(at.yaw) * dx - Math.cos(at.yaw) * dz) > Math.hypot(dx, dz) * 0.35;
};

/** Tiến trình của mọi cách thoát trong một màn; không đụng tới đồ họa hay âm thanh. */
export class Objectives {
  keys = 0;
  hits = 0;
  held: GroundTool | null = null;
  readonly tools: GroundTool[];
  readonly opened = new Set<RouteKind>();
  readonly unbolted = new Set<Bolt>();
  /** Các cần đang gạt xuống, luôn đúng thứ tự. */
  readonly down = new Set<Lever>();
  /** Dây đã buộc vào giếng. */
  tied = false;
  /** Đài nước đã rút cạn, lộ ra lối vào màn ẩn. */
  pool: { x: number; z: number } | null = null;
  /** Đã đọc thứ tự khắc trên cửa đá. */
  private readOrder = false;
  private wellSeen = false;
  private readonly seenLevers = new Set<Lever>();
  private readonly leverSpots = new Map<Lever, { x: number; z: number }>();
  /** Cách thoát đã biết, theo thứ tự phát hiện. */
  private readonly known: RouteKind[] = [];
  private readonly seenDoors = new Set<RouteKind>();
  private readonly seenBolts = new Set<Bolt>();

  /** `rope`: chỗ dây thả xuống, khi đây là hầm dưới giếng. */
  constructor(private readonly plan: LevelPlan, private readonly rope: { x: number; z: number } | null = null) {
    for (const lever of plan.levers) this.leverSpots.set(lever, toolSpot(plan, lever));
    this.tools = plan.tools.map((tool) => ({
      kind: tool.kind, ...toolSpot(plan, tool), untouched: true, seen: false,
    }));
    if (plan.keys.length) this.known.push('keys');
  }

  get heavy() { return this.held?.kind === 'axe'; }

  private learn(kind: RouteKind) { if (!this.known.includes(kind)) this.known.push(kind); }

  /** Ghi nhận những gì vừa lọt vào tầm mắt. */
  notice(at: Stance) {
    const { maze, routes } = this.plan;
    const visible = (x: number, z: number) => Math.hypot(x - at.x, z - at.z) < SEE_RADIUS
      && facing(at, x, z) && inSight(maze, at.cell, maze.index(Math.round(x / CELL), Math.round(z / CELL)));
    for (const { kind, cell } of routes) {
      if (this.seenDoors.has(kind)) continue;
      // Tường giả phải tới tận nơi mới nhận ra.
      if (at.cell !== cell && (kind === 'secret' || !visible(maze.x(cell) * CELL, maze.y(cell) * CELL))) continue;
      this.seenDoors.add(kind);
      if (kind === 'levers') this.readOrder = !this.plan.worn;
      this.learn(kind);
    }
    for (const b of this.plan.bolts) if (at.cell === b.cell || at.cell === maze.neighbor(b.cell, b.dir)) this.seenBolts.add(b);
    for (const [lever, { x, z }] of this.leverSpots) {
      if (this.seenLevers.has(lever) || (at.cell !== lever.cell && !visible(x, z))) continue;
      this.seenLevers.add(lever);
      this.learn('levers');
    }
    const { well } = this.plan;
    if (well && !this.wellSeen && this.nearWell(at, SEE_RADIUS)) {
      this.wellSeen = true;
      this.learn('rope');
    }
    for (const tool of this.tools) if (tool !== this.held && !tool.seen && visible(tool.x, tool.z)) tool.seen = true;
  }

  /** Giếng nằm giữa phòng trống nên nhìn thấy được cả theo đường chéo trong phòng. */
  private nearWell(at: Stance, radius: number) {
    const { maze, well } = this.plan;
    if (!well) return false;
    const x = maze.x(well.cell) * CELL;
    const z = maze.y(well.cell) * CELL;
    const inRoom = Math.abs(x - at.x) < CELL * 1.5 && Math.abs(z - at.z) < CELL * 1.5;
    return Math.hypot(x - at.x, z - at.z) < radius && facing(at, x, z) && (inRoom || inSight(maze, at.cell, well.cell));
  }

  /** Cửa đang bị chặn thì nhường chỗ cho món đồ trong tầm tay. */
  actionAt(at: Stance): Action | null {
    const door = this.doorAction(at);
    return door && door.kind !== 'blocked' ? door : this.toolAction(at) ?? door;
  }

  private doorAction(at: Stance): Action | null {
    const { plan } = this;
    for (const bolt of plan.bolts) {
      if (this.unbolted.has(bolt)) continue;
      const next = plan.maze.neighbor(bolt.cell, bolt.dir);
      const inner = at.cell === bolt.cell;
      if (!inner && at.cell !== next) continue;
      const { depth, side } = toDoor(plan, at, at.cell, inner ? bolt.dir : (bolt.dir + 2) % 4);
      const [x, z] = this.doorPoint(bolt.cell, bolt.dir);
      if (depth < DOOR_REACH || side > 1.5 || !facing(at, x, z)) continue;
      return inner ? { kind: 'unbolt', bolt, prompt: 'Rút then mở cửa' } : { kind: 'blocked', prompt: 'Cửa cài then từ phía bên kia' };
    }
    if (this.nearWell(at, WELL.reach)) {
      if (this.tied) return this.climb('down', 'Leo xuống giếng');
      return this.held?.kind === 'rope'
        ? { kind: 'tie', prompt: 'Buộc dây vào giếng' }
        : { kind: 'blocked', prompt: 'Giếng cạn, phải có dây mới xuống được' };
    }
    const { rope, pool } = this;
    if (pool && Math.hypot(pool.x - at.x, pool.z - at.z) < POOL_REACH && facing(at, pool.x, pool.z)) return { kind: 'dive', prompt: 'Bước xuống bầu trời dưới nước' };
    if (rope && Math.hypot(rope.x - at.x, rope.z - at.z) < 1.6 && facing(at, rope.x, rope.z)) return this.climb('up', 'Leo dây lên vườn');
    for (const [lever, { x, z }] of this.leverSpots) {
      if (this.down.has(lever) || this.opened.has('levers') || at.cell !== lever.cell) continue;
      if (Math.hypot(x - at.x, z - at.z) < 1.9 && facing(at, x, z)) return { kind: 'pull', lever, prompt: `Gạt cần ${SYMBOL_LABELS[lever.symbol].toLowerCase()}` };
    }
    for (const route of plan.routes) {
      if (route.cell !== at.cell || this.opened.has(route.kind) || (route.kind !== 'levers' && route.kind !== 'secret')) continue;
      const { depth, side } = toDoor(plan, at, route.cell, route.dir);
      if (depth <= 0.3 || side >= 1.5 || !facing(at, ...this.doorPoint(route.cell, route.dir))) continue;
      return route.kind === 'secret' ? { kind: 'push', route, prompt: 'Đẩy bức tường' }
        : { kind: 'blocked', prompt: plan.worn ? 'Cửa đá đóng kín, ký hiệu đã mòn hết' : 'Cửa đá đóng kín, trên cửa khắc các ký hiệu' };
    }
    const door = plan.routes.find((r) => r.kind === 'axe');
    if (door && !this.opened.has('axe') && at.cell === door.cell) {
      const { depth, side } = toDoor(plan, at, door.cell, door.dir);
      if (depth > DOOR_REACH && side < 1.5 && facing(at, ...this.doorPoint(door.cell, door.dir))) {
        return this.held?.kind === 'axe'
          ? { kind: 'chop', route: door, prompt: `Chém cửa gỗ (${this.hits}/${TOOLS.chops})` }
          : { kind: 'blocked', prompt: 'Cửa gỗ đóng chặt, cần thứ gì đó để phá' };
      }
    }
    return null;
  }

  private climb(kind: 'up' | 'down', prompt: string): Action {
    return this.held ? { kind: 'blocked', prompt: `Đặt ${TOOL_LABELS[this.held.kind].toLowerCase()} xuống (Q) mới leo được` } : { kind, prompt };
  }

  private toolAction(at: Stance): Action | null {
    const { maze } = this.plan;
    let nearest: GroundTool | null = null;
    let best = TAKE_RADIUS;
    for (const tool of this.tools) {
      const d = Math.hypot(tool.x - at.x, tool.z - at.z);
      if (tool === this.held || d >= best) continue;
      if (d > 0.7 && !facing(at, tool.x, tool.z)) continue;
      // Không với tay xuyên tường.
      if (!inSight(maze, at.cell, maze.index(Math.round(tool.x / CELL), Math.round(tool.z / CELL)))) continue;
      nearest = tool;
      best = d;
    }
    if (!nearest) return null;
    const name = TOOL_LABELS[nearest.kind].toLowerCase();
    return {
      kind: 'take', tool: nearest,
      prompt: this.held ? `Đổi ${TOOL_LABELS[this.held.kind].toLowerCase()} lấy ${name}` : `Nhặt ${name}`,
    };
  }

  private doorPoint(cell: number, dir: number): [number, number] {
    return [(this.plan.maze.x(cell) + DX[dir] / 2) * CELL, (this.plan.maze.y(cell) + DY[dir] / 2) * CELL];
  }

  /** Cầm công cụ lên; món đang cầm nằm lại đúng chỗ đó. */
  take(tool: GroundTool) {
    if (this.held) this.drop(tool.x, tool.z);
    tool.untouched = false;
    tool.seen = true;
    this.held = tool;
    this.learn(tool.kind);
  }

  drop(x: number, z: number): GroundTool | null {
    const tool = this.held;
    if (tool) {
      tool.x = x;
      tool.z = z;
      this.held = null;
    }
    return tool;
  }

  /** Trả về true khi vừa đủ chìa. */
  addKey() {
    if (++this.keys < this.plan.keys.length) return false;
    this.opened.add('keys');
    return true;
  }

  /** Một nhát rìu trúng cửa; trả về true khi cửa vỡ. */
  chop() {
    if (this.opened.has('axe') || ++this.hits < TOOLS.chops) return false;
    this.opened.add('axe');
    return true;
  }

  /** Buộc dây đang cầm vào giếng; từ giờ dây nằm luôn ở đó. */
  tie() {
    if (this.held?.kind !== 'rope') return false;
    this.tools.splice(this.tools.indexOf(this.held), 1);
    this.held = null;
    return this.tied = true;
  }

  /** Gạt một cần: đúng thứ tự thì giữ, đủ thì cửa mở; sai thì mọi cần bật lại. */
  pull(lever: Lever): 'held' | 'opened' | 'reset' {
    this.learn('levers');
    this.seenLevers.add(lever);
    if (this.plan.levers[this.down.size] !== lever) {
      this.down.clear();
      return 'reset';
    }
    this.down.add(lever);
    if (this.down.size < this.plan.levers.length) return 'held';
    this.opened.add('levers');
    return 'opened';
  }

  push() { this.opened.add('secret'); }

  /** Cửa ra ngay trước mặt và đã đi sâu bao nhiêu về phía nó. */
  exitAt(at: Stance): { route: Route; depth: number } | null {
    for (const route of this.plan.routes) {
      if (route.cell !== at.cell) continue;
      const { depth, side } = toDoor(this.plan, at, route.cell, route.dir);
      if (side < 1.5) return { route, depth };
    }
    return null;
  }

  get exits() {
    return this.plan.routes.filter((r) => this.seenDoors.has(r.kind))
      .map((r) => ({ cell: r.cell, dir: r.dir, route: r.kind, open: this.opened.has(r.kind) }));
  }

  get bolts() {
    return [...this.seenBolts].map((b) => ({ cell: b.cell, dir: b.dir, open: this.unbolted.has(b) }));
  }

  get levers() {
    return [...this.seenLevers].map((l) => ({ cell: l.cell, dir: l.dir, symbol: l.symbol, down: this.down.has(l) }));
  }

  get well() {
    if (this.rope) return this.plan.start;
    return this.wellSeen ? this.plan.well!.cell : null;
  }

  /** Việc nên làm tiếp và đường ngắn nhất tới đó; `keys` là các ô còn chìa. */
  guide(from: number, keys: number[]): { what: string; path: number[] } | null {
    const { maze, routes } = this.plan;
    const door = routes.find((r) => r.kind === 'axe');
    const { well, levers } = this.plan;
    const slab = routes.find((r) => r.kind === 'levers');
    const next = levers[this.down.size];
    // Cửa đã mòn thì không để lộ thứ tự, chỉ dẫn tới cần gần nhất.
    const nextLevers = this.plan.worn
      ? levers.filter((l) => !this.down.has(l)).map(({ cell }) => ({ what: 'Cần gạt gần nhất', cell }))
      : next ? [{ what: `Cần ${SYMBOL_LABELS[next.symbol].toLowerCase()}`, cell: next.cell }] : [];
    const goals = this.opened.size
      ? routes.filter((r) => this.opened.has(r.kind)).map((r) => ({ what: 'Lối ra đã mở', cell: r.cell }))
      : door && this.held?.kind === 'axe'
        ? [{ what: 'Cửa gỗ', cell: door.cell }]
        : well && (this.tied || this.held?.kind === 'rope')
          ? [{ what: 'Giếng', cell: well.cell }]
          : slab && this.down.size
            ? nextLevers
            : keys.map((cell) => ({ what: 'Chìa khóa gần nhất', cell }));
    // Chưa theo lối nào thì gợi ý thêm bước đầu của các lối không cần chìa.
    if (!goals.length || (!keys.length && !this.opened.size)) {
      if (slab && !this.down.size) goals.push(...(this.readOrder || (this.plan.worn && this.seenDoors.has('levers')) ? nextLevers : [{ what: 'Cửa đá', cell: slab.cell }]));
      const tool = this.tools.find((t) => t !== this.held);
      if (!goals.length && tool) goals.push({ what: TOOL_LABELS[tool.kind], cell: maze.index(Math.round(tool.x / CELL), Math.round(tool.z / CELL)) });
    }
    const paths = goals.map(({ what, cell }) => ({ what, path: pathBetween(maze, from, cell) }));
    return paths.sort((a, b) => a.path.length - b.path.length)[0] ?? null;
  }

  get list(): Objective[] {
    return this.known.map((route) => ({ route, text: this.describe(route), done: this.opened.has(route) }));
  }

  private describe(kind: RouteKind) {
    if (kind === 'keys') return this.opened.has('keys') ? 'Cổng sắt đã mở' : `Tìm chìa khóa mở cổng sắt (${this.keys}/${this.plan.keys.length})`;
    if (kind === 'secret') return this.opened.has('secret') ? 'Lối bí mật đã mở' : 'Có gió lùa sau bức tường này';
    if (kind === 'rope') {
      if (this.tied) return 'Leo xuống giếng tìm lối ra';
      if (!this.wellSeen) return 'Dây thừng này đủ dài để leo xuống nơi nào đó';
      return this.held?.kind === 'rope' ? 'Mang dây thừng tới giếng' : 'Tìm dây để xuống giếng';
    }
    if (kind === 'levers') {
      const { levers } = this.plan;
      if (this.opened.has('levers')) return 'Cửa đá đã mở';
      const count = `(${this.down.size}/${levers.length})`;
      if (this.plan.worn && this.seenDoors.has('levers')) return `Cửa đá đã mòn, thứ tự phải tìm ở nơi khác ${count}`;
      if (!this.readOrder) return `Cần gạt mở thứ gì đó ${count}`;
      return `Gạt cần: ${levers.map((l) => SYMBOL_LABELS[l.symbol].toLowerCase()).join(' → ')} ${count}`;
    }
    if (this.opened.has('axe')) return 'Cửa gỗ đã vỡ';
    if (this.hits) return `Phá cửa gỗ (${this.hits}/${TOOLS.chops})`;
    if (!this.seenDoors.has('axe')) return 'Rìu này phá được thứ gì đó bằng gỗ';
    return this.held?.kind === 'axe' ? 'Mang rìu tới cửa gỗ' : 'Tìm thứ phá được cửa gỗ';
  }
}
