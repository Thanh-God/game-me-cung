import { CELL, TOOLS } from '../config';
import type { Objective } from '../contracts';
import { TOOL_LABELS, type RouteKind, type ToolKind } from '../levels';
import { DX, DY } from '../maze/generate';
import { inSight, pathBetween } from '../maze/path';
import { toolSpot, type LevelPlan, type Route } from '../maze/placement';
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
  | { kind: 'blocked'; prompt: string };

export interface Stance { x: number; z: number; cell: number; yaw: number }

const TAKE_RADIUS = 1.7;
const SEE_RADIUS = 11;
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
  /** Cách thoát đã biết, theo thứ tự phát hiện. */
  private readonly known: RouteKind[] = [];
  private readonly seenDoors = new Set<RouteKind>();
  private readonly seenBolts = new Set<Bolt>();

  constructor(private readonly plan: LevelPlan) {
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
      if (kind === 'secret' || this.seenDoors.has(kind)) continue;
      if (at.cell !== cell && !visible(maze.x(cell) * CELL, maze.y(cell) * CELL)) continue;
      this.seenDoors.add(kind);
      this.learn(kind);
    }
    for (const b of this.plan.bolts) if (at.cell === b.cell || at.cell === maze.neighbor(b.cell, b.dir)) this.seenBolts.add(b);
    for (const tool of this.tools) if (tool !== this.held && !tool.seen && visible(tool.x, tool.z)) tool.seen = true;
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
    if (tool.kind === 'axe') this.learn('axe');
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

  /** Việc nên làm tiếp và đường ngắn nhất tới đó; `keys` là các ô còn chìa. */
  guide(from: number, keys: number[]): { what: string; path: number[] } | null {
    const { maze, routes } = this.plan;
    const door = routes.find((r) => r.kind === 'axe');
    const goals = this.opened.size
      ? routes.filter((r) => this.opened.has(r.kind)).map((r) => ({ what: 'Lối ra đã mở', cell: r.cell }))
      : door && this.held?.kind === 'axe'
        ? [{ what: 'Cửa gỗ', cell: door.cell }]
        : keys.map((cell) => ({ what: 'Chìa khóa gần nhất', cell }));
    const paths = goals.map(({ what, cell }) => ({ what, path: pathBetween(maze, from, cell) }));
    return paths.sort((a, b) => a.path.length - b.path.length)[0] ?? null;
  }

  get list(): Objective[] {
    return this.known.map((route) => ({ route, text: this.describe(route), done: this.opened.has(route) }));
  }

  private describe(kind: RouteKind) {
    if (kind === 'keys') return this.opened.has('keys') ? 'Cổng sắt đã mở' : `Tìm chìa khóa mở cổng sắt (${this.keys}/${this.plan.keys.length})`;
    if (this.opened.has('axe')) return 'Cửa gỗ đã vỡ';
    if (this.hits) return `Phá cửa gỗ (${this.hits}/${TOOLS.chops})`;
    if (!this.seenDoors.has('axe')) return 'Rìu này phá được thứ gì đó bằng gỗ';
    return this.held?.kind === 'axe' ? 'Mang rìu tới cửa gỗ' : 'Tìm thứ phá được cửa gỗ';
  }
}
