import { describe, expect, it } from 'vitest';
import { CELL, TOOLS } from '../src/config';
import { Objectives, type Stance } from '../src/core/Objectives';
import { LEVELS } from '../src/levels';
import { DX, DY, Maze } from '../src/maze/generate';
import { distancesFrom, shortestTour } from '../src/maze/path';
import { createLevel, type LevelPlan } from '../src/maze/placement';
import type { Bolt } from '../src/maze/rooms';
import { carryTour, keyTour, orderedTour } from '../src/maze/solver';
import { checkLevels } from './levelRules';

checkLevels(LEVELS.slice(0, 4).map((l) => [l.id, l]));

describe('luật các cách thoát', () => {
  const spec = LEVELS.find((l) => l.id === 'thanh-co')!;
  const plan = createLevel(spec.seed, spec);
  const { maze } = plan;
  /** Đứng trong ô, lùi/tiến `depth` về phía `dir` và nhìn theo hướng đó. */
  const stand = (cell: number, dir: number, depth = 1): Stance => ({
    x: maze.x(cell) * CELL + DX[dir] * depth, z: maze.y(cell) * CELL + DY[dir] * depth, cell, yaw: -dir * (Math.PI / 2),
  });
  const axeDoor = plan.routes.find((r) => r.kind === 'axe')!;
  const gate = plan.routes.find((r) => r.kind === 'keys')!;

  it('phải có rìu mới phá được cửa gỗ, đủ số nhát thì vỡ', () => {
    const o = new Objectives(plan);
    const at = stand(axeDoor.cell, axeDoor.dir);
    expect(o.actionAt(at)?.kind).toBe('blocked');
    o.take(o.tools[0]);
    expect(o.heavy).toBe(true);
    for (let i = 1; i <= TOOLS.chops; i++) {
      expect(o.actionAt(at)?.kind).toBe('chop');
      expect(o.chop()).toBe(i === TOOLS.chops);
    }
    expect(o.opened.has('axe')).toBe(true);
    expect(o.opened.has('keys')).toBe(false);
    expect(o.actionAt(at)?.kind).not.toBe('chop');
    expect(o.exitAt(at)?.route).toBe(axeDoor);
  });

  it('quay lưng lại cửa thì không chém', () => {
    const o = new Objectives(plan);
    o.take(o.tools[0]);
    const at = stand(axeDoor.cell, axeDoor.dir);
    expect(o.actionAt({ ...at, yaw: at.yaw + Math.PI })?.kind).not.toBe('chop');
  });

  it('đặt rìu ở đâu cũng nhặt lại được ở đó', () => {
    const o = new Objectives(plan);
    o.take(o.tools[0]);
    const at = stand(plan.start, 0, 0);
    o.drop(at.x, at.z);
    expect(o.held).toBeNull();
    expect(o.actionAt(at)).toMatchObject({ kind: 'take', tool: o.tools[0] });
  });

  it('cửa then chỉ rút được từ phía có then', () => {
    const o = new Objectives(plan);
    expect(plan.bolts).toHaveLength(2);
    for (const bolt of plan.bolts) {
      const next = maze.neighbor(bolt.cell, bolt.dir);
      expect(o.actionAt(stand(bolt.cell, bolt.dir))).toMatchObject({ kind: 'unbolt', bolt });
      expect(o.actionAt(stand(next, (bolt.dir + 2) % 4))?.kind).toBe('blocked');
    }
  });

  it('đủ chìa thì cổng sắt mở, cách thoát chỉ hiện khi đã phát hiện', () => {
    const o = new Objectives(plan);
    expect(o.list.map((x) => x.route)).toEqual(['keys']);
    expect(o.exits).toHaveLength(0);
    plan.keys.forEach((_, i) => expect(o.addKey()).toBe(i === plan.keys.length - 1));
    o.notice(stand(gate.cell, gate.dir));
    expect(o.exits).toMatchObject([{ route: 'keys', open: true }]);
    o.notice(stand(axeDoor.cell, axeDoor.dir));
    expect(o.list.map((x) => x.route)).toEqual(['keys', 'axe']);
  });

  it('không nhặt được rìu qua tường, kể cả khi ở rất gần', () => {
    const o = new Objectives(plan);
    let checked = 0;
    for (let cell = 0; cell < maze.size; cell++) {
      const next = maze.neighbor(cell, 1);
      if (next < 0 || !maze.hasWall(cell, 1)) continue;
      const here = stand(cell, 1, 1.25);
      const there = stand(next, 3, 1.25);
      o.take(o.tools[0]);
      o.drop(here.x, here.z);
      expect(o.actionAt(there)?.kind).not.toBe('take');
      expect(o.actionAt(here)?.kind).toBe('take');
      checked++;
    }
    expect(checked).toBeGreaterThan(10);
  });

  it('đặt rìu ngay trước cửa gỗ thì E nhặt lại chứ không báo cửa đóng', () => {
    const o = new Objectives(plan);
    const at = stand(axeDoor.cell, axeDoor.dir);
    o.take(o.tools[0]);
    o.drop(at.x, at.z);
    expect(o.actionAt(at)?.kind).toBe('take');
  });

  it('gợi ý dẫn tới chìa gần nhất, tới cửa gỗ khi cầm rìu, rồi tới lối đã mở', () => {
    const o = new Objectives(plan);
    const guide = (keys = plan.keys) => o.guide(plan.start, keys)!.path;
    const nearest = distancesFrom(maze, plan.start);
    expect(guide().length - 1).toBe(Math.min(...plan.keys.map((k) => nearest[k])));
    expect(guide()[0]).toBe(plan.start);
    o.take(o.tools[0]);
    expect(guide().at(-1)).toBe(axeDoor.cell);
    plan.keys.forEach(() => o.addKey());
    expect(guide([]).at(-1)).toBe(gate.cell);
  });
});

describe('cần gạt, giếng và lối bí mật', () => {
  const facing = (plan: LevelPlan, cell: number, dir: number, depth = 1): Stance => ({
    x: plan.maze.x(cell) * CELL + DX[dir] * depth, z: plan.maze.y(cell) * CELL + DY[dir] * depth, cell, yaw: -dir * (Math.PI / 2),
  });
  const level = (id: string) => LEVELS.find((l) => l.id === id)!;
  const planOf = (id: string) => createLevel(level(id).seed, level(id));

  it('gạt đúng thứ tự thì cửa đá mở, sai thì mọi cần bật lại', () => {
    const plan = planOf('vuon-tuong');
    const o = new Objectives(plan);
    const [a, b, c] = plan.levers;
    const at = (l: typeof a) => facing(plan, l.cell, l.dir, 0.4);
    expect(o.actionAt(at(a))).toMatchObject({ kind: 'pull', lever: a });
    expect(o.pull(a)).toBe('held');
    expect(o.actionAt(at(a))?.kind).not.toBe('pull');
    expect(o.pull(c)).toBe('reset');
    expect(o.down.size).toBe(0);
    expect(o.actionAt(at(a))?.kind).toBe('pull');
    expect([o.pull(a), o.pull(b), o.pull(c)]).toEqual(['held', 'held', 'opened']);
    expect(o.opened.has('levers')).toBe(true);
    expect(o.actionAt(at(c))?.kind).not.toBe('pull');
  });

  it('chỉ nói thứ tự sau khi đã thấy cửa đá', () => {
    const plan = planOf('vuon-tuong');
    const o = new Objectives(plan);
    const door = plan.routes.find((r) => r.kind === 'levers')!;
    o.notice(facing(plan, plan.levers[0].cell, plan.levers[0].dir, 0));
    const text = () => o.list.find((x) => x.route === 'levers')!.text;
    expect(text()).not.toContain('→');
    o.notice(facing(plan, door.cell, door.dir));
    expect(text()).toContain('→');
  });

  it('phải có dây mới xuống được giếng, buộc rồi thì lên xuống tùy ý', () => {
    const plan = planOf('gieng-co');
    const o = new Objectives(plan);
    const { well, maze } = plan;
    const at = { x: maze.x(well!.cell) * CELL, z: maze.y(well!.cell) * CELL + 1.5, cell: well!.cell, yaw: 0 };
    expect(o.actionAt(at)?.kind).toBe('blocked');
    expect(o.tie()).toBe(false);
    const rope = o.tools.find((t) => t.kind === 'rope')!;
    o.take(rope);
    expect(o.heavy).toBe(false);
    expect(o.actionAt(at)?.kind).toBe('tie');
    expect(o.tie()).toBe(true);
    expect(o.held).toBeNull();
    expect(o.tools).not.toContain(rope);
    expect(o.actionAt(at)?.kind).toBe('down');
  });

  it('đang cầm rìu thì phải đặt xuống mới leo được', () => {
    const plan = planOf('vuon-nua-dem');
    const o = new Objectives(plan);
    const at = { x: plan.maze.x(plan.well!.cell) * CELL, z: plan.maze.y(plan.well!.cell) * CELL + 1.5, cell: plan.well!.cell, yaw: 0 };
    o.take(o.tools.find((t) => t.kind === 'rope')!);
    o.tie();
    o.take(o.tools.find((t) => t.kind === 'axe')!);
    expect(o.actionAt(at)).toMatchObject({ kind: 'blocked' });
    // Đặt rìu ngay miệng giếng thì E vẫn ưu tiên leo dây.
    o.drop(at.x, at.z);
    expect(o.actionAt(at)?.kind).toBe('down');
  });

  it('hầm dưới giếng luôn có dây ở ô đầu để leo lên', () => {
    const plan = createLevel(5, level('gieng-co').below!);
    const rope = { x: plan.maze.x(plan.start) * CELL, z: plan.maze.y(plan.start) * CELL - 0.8 };
    const o = new Objectives(plan, rope);
    expect(o.actionAt(facing(plan, plan.start, 0, 0))?.kind).toBe('up');
    expect(o.well).toBe(plan.start);
  });

  it('lối bí mật không bao giờ được gợi ý hay hiện trước khi tới tận nơi', () => {
    const plan = planOf('hanh-lang-gio');
    const o = new Objectives(plan);
    const wall = plan.routes.find((r) => r.kind === 'secret')!;
    expect(o.guide(plan.start, [])!.path.at(-1)).not.toBe(wall.cell);
    for (let c = 0; c < plan.maze.size; c++) {
      if (c !== wall.cell) for (let d = 0; d < 4; d++) o.notice(facing(plan, c, d, 0));
    }
    expect(o.list.some((x) => x.route === 'secret')).toBe(false);
    expect(o.exits.some((x) => x.route === 'secret')).toBe(false);
    const at = facing(plan, wall.cell, wall.dir);
    expect(o.actionAt({ ...at, yaw: at.yaw + Math.PI })?.kind).not.toBe('push');
    expect(o.actionAt(at)?.kind).toBe('push');
    o.push();
    expect(o.exitAt(at)?.route).toBe(wall);
    expect(o.opened.has('secret')).toBe(true);
  });

  it('màn nào cũng có gợi ý cho bước tiếp theo, kể cả màn không có chìa', () => {
    for (const spec of LEVELS) {
      for (const s of spec.below ? [spec, spec.below] : [spec]) {
        const plan = createLevel(spec.seed, s);
        expect(new Objectives(plan).guide(plan.start, plan.keys), spec.id).not.toBeNull();
      }
    }
  });
});

describe('thời gian chuẩn khi có cửa then', () => {
  /** Mọi cách mở cửa then, tính lại từ đầu bằng cách đục thật trên bản sao. */
  function bruteForce(maze: Maze, bolts: Bolt[], from: number, to: number): number {
    const direct = distancesFrom(maze, from)[to];
    return Math.min(direct, ...bolts.map((b, i) => {
      const reach = distancesFrom(maze, from)[b.cell];
      const opened = new Maze(maze.width, maze.height);
      opened.walls.set(maze.walls);
      opened.carve(b.cell, b.dir);
      return reach + 2 + bruteForce(opened, bolts.filter((_, k) => k !== i), maze.neighbor(b.cell, b.dir), to);
    }));
  }

  it('khớp với cách tính vét cạn và không bao giờ lâu hơn khi bỏ qua cửa then', () => {
    const spec = LEVELS.find((l) => l.id === 'thanh-co')!;
    let faster = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const { maze, bolts, start, keys, routes } = createLevel(seed, spec);
      const end = routes[0].cell;
      expect(keyTour(maze, bolts, start, [], end)).toBe(bruteForce(maze, bolts, start, end));
      const plain = shortestTour(maze, start, keys, end);
      const best = keyTour(maze, bolts, start, keys, end);
      expect(keyTour(maze, [], start, keys, end)).toBe(plain);
      expect(best).toBeLessThanOrEqual(plain);
      if (best < plain) faster++;
    }
    expect(faster).toBeGreaterThan(0);
  });

  it('đi theo thứ tự cũng tận dụng được đường tắt đã mở ở chặng trước', () => {
    const spec = LEVELS.find((l) => l.id === 'hanh-lang-gio')!;
    let faster = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const { maze, bolts, start, levers, routes } = createLevel(seed, spec);
      const slab = routes.find((r) => r.kind === 'levers')!;
      const stops = [slab.cell, ...levers.map((l) => l.cell), slab.cell];
      const plain = stops.reduce((sum, c, i) => sum + distancesFrom(maze, i ? stops[i - 1] : start)[c], 0);
      const best = orderedTour(maze, bolts, start, stops);
      expect(orderedTour(maze, [], start, stops)).toBe(plain);
      expect(best).toBeLessThanOrEqual(plain);
      const two = carryTour(maze, bolts, start, stops[0], stops[1], 1);
      expect(orderedTour(maze, bolts, start, stops.slice(0, 2))).toBe(two.empty + two.loaded);
      if (best < plain) faster++;
    }
    expect(faster).toBeGreaterThan(0);
  });
});
