import { describe, expect, it } from 'vitest';
import { CELL, PLAYER, WALL_THICKNESS } from '../src/config';
import { freeSpec } from '../src/levels';
import { MazeCollider } from '../src/maze/collision';
import { createLevel } from '../src/maze/placement';
import { createRng } from '../src/maze/rng';
import { TorchFuel } from '../src/player/TorchFuel';

describe('va chạm', () => {
  // Chia 40 mê cung thành bốn phần để máy bận cũng không quá giờ.
  it.each([0, 10, 20, 30])('đi lung tung rất nhanh vẫn không xuyên tường (10 mê cung từ seed %i)', (first) => {
    for (let seed = first; seed < first + 10; seed++) {
      const { maze, start } = createLevel(seed, freeSpec('easy', 'garden'));
      const collider = new MazeCollider(maze);
      const rng = createRng(seed);
      const pos = { x: maze.x(start) * CELL, z: maze.y(start) * CELL };
      let cell = start;
      let angle = 0;
      // Gom lỗi rồi kiểm tra một lần: gọi expect ở từng bước rất chậm.
      const wrong: string[] = [];
      for (let i = 0; i < 3000; i++) {
        if (i % 25 === 0) angle = rng() * Math.PI * 2;
        const step = i % 100 === 0 ? 3 : 0.3;
        collider.move(pos, Math.cos(angle) * step, Math.sin(angle) * step, PLAYER.radius);
        const next = collider.cellAt(pos.x, pos.z);
        const path = [cell, ...maze.exits(cell).map((d) => maze.neighbor(cell, d))];
        const reach = new Set(path.flatMap((c) => [c, ...maze.exits(c).map((d) => maze.neighbor(c, d))]));
        if (!reach.has(next)) wrong.push(`bước ${i}: nhảy từ ô ${cell} sang ${next}`);
        cell = next;
        for (let d = 0; d < 4; d++) {
          if (!maze.hasWall(cell, d)) continue;
          const local = d % 2 ? (pos.x - maze.x(cell) * CELL) * (d === 1 ? 1 : -1) : (pos.z - maze.y(cell) * CELL) * (d === 2 ? 1 : -1);
          if (!(local <= CELL / 2 - WALL_THICKNESS / 2 - PLAYER.radius + 0.01)) wrong.push(`bước ${i}: lấn tường ${d} tới ${local}`);
        }
      }
      expect(wrong).toEqual([]);
    }
  });

  it('đếm đúng số lớp tường chắn giữa hai điểm, cửa mở thì thôi chắn', () => {
    const { maze } = createLevel(3, freeSpec('easy', 'garden'));
    const at = (c: number) => ({ x: maze.x(c) * CELL + 0.3, z: maze.y(c) * CELL - 0.2 });
    const closed = new MazeCollider(maze);
    // Hai ô bất kỳ cùng hàng hoặc cùng cột: đối chiếu với số tường đếm trực tiếp.
    for (const dir of [1, 2]) {
      for (let first = 0; first < maze.size; first++) {
        let walls = 0;
        for (let c = first, next = maze.neighbor(c, dir); next >= 0; c = next, next = maze.neighbor(c, dir)) {
          if (maze.hasWall(c, dir)) walls++;
          expect(closed.wallsBetween(at(first), at(next))).toBe(walls);
          expect(closed.wallsBetween(at(next), at(first))).toBe(walls);
        }
      }
    }
    const collider = new MazeCollider(maze);
    const cell = Array.from({ length: maze.size }, (_, c) => c).find((c) => maze.neighbor(c, 1) >= 0 && maze.hasWall(c, 1))!;
    const next = maze.neighbor(cell, 1);
    expect(collider.wallsBetween(at(cell), at(next))).toBe(1);
    collider.open(cell, 1);
    expect(collider.wallsBetween(at(cell), at(next))).toBe(0);
    expect(collider.wallsBetween(at(next), at(cell))).toBe(0);
  });

  it('tia camera dừng trước tường', () => {
    const { maze, start } = createLevel(3, freeSpec('easy', 'garden'));
    const collider = new MazeCollider(maze);
    const x = maze.x(start) * CELL;
    const z = maze.y(start) * CELL;
    for (let d = 0; d < 4; d++) {
      const to = { x: x + [0, 3, 0, -3][d], z: z + [-3, 0, 3, 0][d] };
      const f = collider.clearFraction({ x, z }, to, 0.2);
      if (maze.hasWall(start, d)) expect(f * 3).toBeCloseTo(CELL / 2 - WALL_THICKNESS / 2 - 0.2);
      else expect(f).toBe(1);
    }
  });
});

describe('đuốc', () => {
  it('cháy hết đúng thời gian và dừng ở 0', () => {
    const t = new TorchFuel(60);
    t.burn(30);
    expect(t.level).toBeCloseTo(0.5);
    t.burn(100);
    expect(t.level).toBe(0);
    expect(t.brightness).toBe(0);
  });

  it('để dành nhiên liệu khi đuốc còn gần đầy', () => {
    const t = new TorchFuel(100);
    expect(t.accepts('wood')).toBe(false);
    t.burn(20);
    expect(t.accepts('wood')).toBe(true);
    expect(t.accepts('oil')).toBe(false);
    t.burn(35);
    expect(t.accepts('oil')).toBe(true);
  });

  it('nạp nhiên liệu, không vượt quá đầy', () => {
    const t = new TorchFuel(60);
    t.burn(60);
    t.add('wood');
    expect(t.level).toBeCloseTo(0.35);
    t.add('oil');
    expect(t.level).toBe(1);
  });
});
