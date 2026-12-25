import { describe, expect, it } from 'vitest';
import { CELL } from '../src/config';
import { freeSpec } from '../src/levels';
import { MazeCollider } from '../src/maze/collision';
import { Maze } from '../src/maze/generate';
import { distancesFrom, inSight } from '../src/maze/path';
import { createLevel } from '../src/maze/placement';
import { createRng } from '../src/maze/rng';
import { Roamer, type Habits, type Prey } from '../src/world/creatures/Roamer';

const RAT: Habits = { walk: 1.5, run: 4.8, shyRadius: 4.2, rest: [0.6, 4], spread: 1.3 };

function setup(seed: number) {
  const { maze } = createLevel(seed, freeSpec('easy', 'dungeon'));
  const preyAt = (cell: number): Prey => ({ x: maze.x(cell) * CELL, z: maze.y(cell) * CELL, cell, distance: distancesFrom(maze, cell) });
  return { maze, preyAt, rng: createRng(seed) };
}

describe('con vật chạy dưới đất', () => {
  it('không bao giờ đi xuyên tường, kể cả khi bị đuổi', () => {
    // Gom lỗi rồi kiểm tra một lần: gọi expect cho từng bước rất chậm.
    const wrong: number[][] = [];
    for (let seed = 1; seed <= 12; seed++) {
      const { maze, preyAt, rng } = setup(seed);
      const collider = new MazeCollider(maze);
      const rat = new Roamer(maze, 55, RAT, rng);
      let prey = preyAt(0);
      for (let i = 0; i < 6000; i++) {
        // Người chơi nhảy tới sát con chuột đều đặn để ép nó đổi hướng giữa chừng.
        if (i % 90 === 0) prey = preyAt(rng() < 0.5 ? rat.cell : Math.floor(rng() * maze.size));
        const before = { x: rat.x, z: rat.z };
        rat.update(1 / 30, prey, i % 1500 > 1000);
        if (collider.clearFraction(before, rat, 0.05) !== 1) wrong.push([seed, i]);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('giật mình rồi chạy ra xa', () => {
    const { maze, preyAt, rng } = setup(3);
    const cell = Array.from({ length: maze.size }, (_, c) => c).find((c) => maze.exits(c).length === 3)!;
    const rat = new Roamer(maze, cell, RAT, rng);
    const prey = preyAt(cell);
    expect(rat.update(1 / 30, prey, false)).toBe(true);
    for (let i = 0; i < 90; i++) rat.update(1 / 30, prey, false);
    expect(Math.hypot(rat.x - prey.x, rat.z - prey.z)).toBeGreaterThan(RAT.shyRadius);
  });

  it('con vật bị dồn vào ngõ cụt đi lại được khi người chơi đã đi xa', () => {
    const maze = new Maze(12, 1);
    for (let c = 0; c < 11; c++) maze.carve(c, 1);
    let stuck = 0;
    for (let seed = 0; seed < 20; seed++) {
      const r = new Roamer(maze, 0, { walk: 1.5, run: 5, shyRadius: 5, rest: [1, 3], spread: 1 }, createRng(seed));
      const at = (cell: number) => ({ x: cell * CELL, z: 0, cell, distance: distancesFrom(maze, cell) });
      for (let i = 0; i < 60; i++) r.update(0.05, at(1), false);
      const seen = new Set<number>();
      for (let i = 0; i < 1200; i++) { r.update(0.05, at(11), false); seen.add(r.cell); }
      if (seen.size < 2) stuck++;
    }
    expect(stuck).toBe(0);
  });

  it('khi tối thì kéo lại gần người chơi', () => {
    const { maze, preyAt, rng } = setup(5);
    const prey = preyAt(44);
    const start = prey.distance.findIndex((d) => d === 6);
    const rat = new Roamer(maze, start, RAT, rng);
    for (let i = 0; i < 1200; i++) rat.update(1 / 30, prey, true);
    expect(prey.distance[rat.cell]).toBeLessThanOrEqual(2);
  });

  it('tường chắn tầm nhìn', () => {
    const { maze } = setup(2);
    for (let c = 0; c < maze.size; c++) {
      for (let d = 0; d < 4; d++) {
        const n = maze.neighbor(c, d);
        if (n >= 0) expect(inSight(maze, c, n)).toBe(!maze.hasWall(c, d));
      }
    }
  });
});
