import { describe, expect, it } from 'vitest';
import { CELL, TOOLS } from '../src/config';
import { Objectives, type Stance } from '../src/core/Objectives';
import { LEVELS } from '../src/levels';
import { DX, DY, Maze } from '../src/maze/generate';
import { distancesFrom, shortestTour } from '../src/maze/path';
import { createLevel } from '../src/maze/placement';
import type { Bolt } from '../src/maze/rooms';
import { keyTour } from '../src/maze/solver';
import { checkLevels } from './levelRules';

checkLevels(LEVELS.map((l) => [l.id, l]));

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
});
