import { describe, expect, it } from 'vitest';
import { CELL } from '../src/config';
import type { LevelSpec } from '../src/levels';
import { MazeCollider } from '../src/maze/collision';
import { opposite } from '../src/maze/generate';
import { distancesFrom } from '../src/maze/path';
import { createLevel } from '../src/maze/placement';

const SEEDS = 500;

/** Những điều phải đúng với mọi màn; tách ra để các file test chạy song song. Màn lâu thì chia seed cho `parts` file, mỗi file một `part`. */
export function checkLevels(specs: [string, LevelSpec][], part = 0, parts = 1) {
  describe.each(specs)('màn chơi %s', (_, spec) => {
    const levels = Array.from({ length: SEEDS / parts }, (_, i) => createLevel((i * parts + part) * 7919 + 1, spec));

    it('mọi ô đều tới được và tường hai phía khớp nhau', () => {
      for (const { maze, start } of levels) {
        expect(distancesFrom(maze, start).every((d) => d >= 0)).toBe(true);
        // Gom lỗi rồi kiểm tra một lần: gọi expect cho từng bức tường rất chậm.
        const wrong: number[][] = [];
        for (let c = 0; c < maze.size; c++) {
          for (let d = 0; d < 4; d++) {
            const n = maze.neighbor(c, d);
            if (maze.hasWall(c, d) !== (n < 0 || maze.hasWall(n, opposite(d)))) wrong.push([c, d]);
          }
        }
        expect(wrong).toEqual([]);
      }
    });

    it('đủ mọi cách thoát, vật phẩm không trùng ô, cửa ra nằm ở biên', () => {
      for (const { maze, start, routes, keys, fuel, tools, levers, well } of levels) {
        const cells = [start, ...routes.map((r) => r.cell), ...keys, ...fuel.map((f) => f.cell), ...tools.map((t) => t.cell),
          ...levers.map((l) => l.cell), ...(well ? [well.cell] : [])];
        // Giếng không phải cửa trên biên nên nằm riêng.
        expect(routes.map((r) => r.kind)).toEqual(spec.routes.filter((k) => k !== 'rope'));
        expect(well !== null).toBe(spec.routes.includes('rope'));
        expect(Boolean(spec.below)).toBe(well !== null);
        expect(levers).toHaveLength(spec.routes.includes('levers') ? spec.levers! : 0);
        expect(new Set(levers.map((l) => l.symbol)).size).toBe(levers.length);
        expect(keys).toHaveLength(spec.keys);
        for (const { cell, dir } of [...tools, ...levers]) expect(maze.hasWall(cell, dir)).toBe(true);
        expect(tools.map((t) => t.kind)).toEqual(['rope', 'axe'].filter((k) => spec.routes.includes(k as 'axe' | 'rope')));
        expect(fuel.length > 2).toBe(spec.fuel);
        expect(new Set(cells).size).toBe(cells.length);
        expect(cells.every((c) => c >= 0 && c < maze.size)).toBe(true);
        for (const { cell, dir, seconds } of routes) {
          expect(maze.neighbor(cell, dir)).toBe(-1);
          expect(seconds > 0 && Number.isFinite(seconds)).toBe(true);
        }
      }
    });

    it('các cách thoát dài ngang nhau', () => {
      const fair = levels.filter(({ routes }) => {
        const t = routes.filter((r) => r.kind !== 'secret').map((r) => r.seconds);
        return Math.max(...t) / Math.min(...t) <= 1.4;
      });
      expect(fair.length / levels.length).toBeGreaterThan(0.98);
    });

    it('cần gạt và giếng không bịt lối đi, giếng nằm giữa phòng trống', () => {
      for (const { maze, levers, well, start } of levels) {
        for (const l of levers) expect(l.cell).not.toBe(start);
        if (!well) continue;
        expect([maze.x(well.cell), maze.y(well.cell)]).toEqual([maze.width >> 1, maze.height >> 1]);
        for (let d = 0; d < 4; d++) expect(maze.hasWall(well.cell, d)).toBe(false);
        // Bỏ hẳn ô giếng đi thì mọi ô khác vẫn thông nhau.
        const seen = new Set([start]);
        for (const c of seen) for (const d of maze.exits(c)) if (maze.neighbor(c, d) !== well.cell) seen.add(maze.neighbor(c, d));
        expect(seen.size).toBe(maze.size - 1);
      }
    });

    it('cửa then đóng như tường, mở ra thành đường tắt cho cả người lẫn con vật', () => {
      for (const { maze, start, bolts } of levels) {
        for (const { cell, dir } of bolts) {
          const next = maze.neighbor(cell, dir);
          const collider = new MazeCollider(maze);
          const at = (c: number) => ({ x: maze.x(c) * CELL, z: maze.y(c) * CELL });
          const before = distancesFrom(maze, start)[cell];
          expect(collider.clearFraction(at(cell), at(next), 0.4)).toBeLessThan(1);
          maze.carve(cell, dir);
          collider.open(cell, dir);
          expect(collider.clearFraction(at(cell), at(next), 0.4)).toBe(1);
          expect(distancesFrom(maze, start)[cell]).toBeLessThan(before);
        }
      }
    });

    it('cùng seed cho cùng mê cung', () => {
      const a = createLevel(42, spec);
      expect(createLevel(42, spec)).toEqual(a);
      expect(createLevel(43, spec).maze.walls).not.toEqual(a.maze.walls);
    });
  });
}
