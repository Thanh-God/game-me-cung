import { describe, expect, it } from 'vitest';
import { CELL } from '../src/config';
import { Objectives } from '../src/core/Objectives';
import { Pool, surrounded } from '../src/core/Pool';
import { journeyStage, wellStage } from '../src/core/stage';
import { HIDDEN_DOOR, HIDDEN_LEVEL, LEVELS } from '../src/levels';
import { DX, DY } from '../src/maze/generate';
import { placePage } from '../src/maze/pages';
import { distancesFrom } from '../src/maze/path';
import { createLevel } from '../src/maze/placement';
import { pageAt, PAGES } from '../src/notebook';
import { statueSpots } from '../src/world/props/statues';

const stageOf = (levelId: string, below = false) => {
  const top = journeyStage(levelId)!;
  return below ? wellStage(top)! : top;
};
const planOf = (levelId: string, below = false) => {
  const { seed, spec } = stageOf(levelId, below);
  return createLevel(seed, spec);
};

describe('trang sổ tay', () => {
  it('mỗi màn hành trình một trang, thêm một trang dưới mỗi cái giếng', () => {
    const places = LEVELS.flatMap((l) => [`${l.id}`, ...(l.below ? [`${l.id}/gieng`] : [])]);
    expect(PAGES.map((p) => p.id).sort()).toEqual(places.sort());
    expect(pageAt(null, false)).toBeNull();
    expect(pageAt(HIDDEN_LEVEL.id, false)).toBeNull();
    expect(pageAt('kho-cui', true)).toBeNull();
  });

  it.each(PAGES)('trang $id nằm ở ngõ cụt trống, không trùng thứ gì khác', ({ levelId, below }) => {
    const plan = planOf(levelId, below);
    const { maze, start, routes, keys, fuel, tools, levers, well } = plan;
    const cell = placePage(plan);
    expect(maze.isDeadEnd(cell)).toBe(true);
    expect([start, well?.cell, ...keys, ...[...routes, ...fuel, ...tools, ...levers].map((o) => o.cell)]).not.toContain(cell);
    expect(distancesFrom(maze, start)[cell]).toBeGreaterThan(3);
    expect(placePage(planOf(levelId, below))).toBe(cell);
  });

  it('bốn góc trang ghi đúng thứ tự gạt cần ở màn ẩn', () => {
    const order = PAGES.flatMap((p) => p.corner ?? []).sort((a, b) => a.strokes - b.strokes);
    expect(order.map((c) => c.strokes)).toEqual([1, 2, 3, 4]);
    expect(order.map((c) => c.symbol)).toEqual(planOf(HIDDEN_LEVEL.id).levers.map((l) => l.symbol));
  });
});

describe('đài nước ở khu vườn đầu tiên', () => {
  /** Mũi tên ở góc `a` quanh gốc tọa độ, chỉ vào tâm rồi lệch đi `off`. */
  const mark = (a: number, off = 0, away = 2) => ({ x: Math.cos(a) * away, z: Math.sin(a) * away, yaw: Math.atan2(Math.cos(a), Math.sin(a)) + off });
  const ring = (shift = 0) => [0, 1, 2, 3].map((i) => mark(shift + (i * Math.PI) / 2));

  it('màn đó có đài nước', () => {
    expect(statueSpots(planOf(HIDDEN_DOOR))[0].kind).toBe(0);
  });

  it('vẽ ở bốn cạnh hay bốn góc đều được, thừa mũi tên không sao', () => {
    expect(surrounded(ring(), 0, 0)).toBe(true);
    expect(surrounded(ring(Math.PI / 4), 0, 0)).toBe(true);
    expect(surrounded([...ring(), mark(0.3, 2), mark(1, 0, 9)], 0, 0)).toBe(true);
  });

  it('thiếu, quay sai hướng, ở quá xa hoặc dồn một phía thì không tính', () => {
    expect(surrounded(ring().slice(1), 0, 0)).toBe(false);
    expect(surrounded([...ring().slice(1), mark(0, Math.PI)], 0, 0)).toBe(false);
    expect(surrounded([...ring().slice(1), mark(0, 0, 5)], 0, 0)).toBe(false);
    expect(surrounded([0, 0.5, 1, 1.5].map((a) => mark(a)), 0, 0)).toBe(false);
  });

  it('ban ngày chỉ rung một lần, tối trời mới mở, và chỉ mở một lần', () => {
    const pool = new Pool(0, 0);
    expect(pool.check([], 1)).toBeNull();
    expect(pool.check(ring(), 0)).toBe('stir');
    expect(pool.check(ring(), 0.2)).toBeNull();
    expect(pool.open).toBe(false);
    expect(pool.check(ring(), 0.9)).toBe('open');
    expect(pool.check(ring(), 0.9)).toBeNull();
    // Xóa dấu phấn rồi vẽ lại thì nước lại rung.
    const again = new Pool(0, 0);
    expect([ring(), [], ring()].map((m) => again.check(m, 0))).toEqual(['stir', null, 'stir']);
  });

  it('nước chưa rút thì không bước xuống được', () => {
    const plan = planOf(HIDDEN_DOOR);
    const o = new Objectives(plan);
    const [{ x, z }] = statueSpots(plan);
    const at = { x, z: z + 1.5, cell: plan.maze.index(Math.round(x / CELL), Math.round((z + 1.5) / CELL)), yaw: 0 };
    expect(o.actionAt(at)?.kind).not.toBe('dive');
    o.pool = { x, z };
    expect(o.actionAt(at)?.kind).toBe('dive');
    expect(o.actionAt({ ...at, yaw: Math.PI })?.kind).not.toBe('dive');
  });
});

describe('cửa đá mòn ở màn ẩn', () => {
  it('không chỗ nào để lộ thứ tự, nhưng vẫn có gợi ý và gạt đúng thì mở', () => {
    const plan = planOf(HIDDEN_LEVEL.id);
    const { maze, levers, routes, start } = plan;
    const o = new Objectives(plan);
    const slab = routes.find((r) => r.kind === 'levers')!;
    const text = () => o.list.find((x) => x.route === 'levers')!.text;
    o.notice({ x: maze.x(slab.cell) * CELL + DX[slab.dir], z: maze.y(slab.cell) * CELL + DY[slab.dir], cell: slab.cell, yaw: -slab.dir * (Math.PI / 2) });
    expect(text()).not.toContain('→');
    levers.forEach((lever, i) => {
      // Gợi ý dẫn tới cần gần nhất còn lại, không phải cần kế tiếp.
      const left = levers.slice(i).map((l) => distancesFrom(maze, start)[l.cell]);
      const guide = o.guide(start, [])!;
      expect(guide.what).toBe('Cần gạt gần nhất');
      expect(guide.path.length - 1).toBe(Math.min(...left));
      expect(o.pull(lever)).toBe(i === 3 ? 'opened' : 'held');
      expect(text()).not.toContain('→');
    });
  });
});
