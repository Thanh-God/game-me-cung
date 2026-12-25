import { expect, it } from 'vitest';
import { freeSpec } from '../src/levels';
import { distancesFrom, pathBetween, shortestTour, stepsBetween } from '../src/maze/path';
import { createLevel, earnsMedal, starsFor } from '../src/maze/placement';
import { checkLevels } from './levelRules';

checkLevels([['easy', freeSpec('easy', 'dungeon')], ['medium', freeSpec('medium', 'dungeon')]]);

it('lộ trình ngắn nhất không ngắn hơn đường thẳng tới cổng', () => {
  const l = createLevel(5, freeSpec('easy', 'garden'));
  const exit = l.routes[0].cell;
  const direct = distancesFrom(l.maze, l.start)[exit];
  expect(shortestTour(l.maze, l.start, [], exit)).toBe(direct);
  expect(shortestTour(l.maze, l.start, l.keys, exit)).toBeGreaterThanOrEqual(direct);
  expect(pathBetween(l.maze, l.start, exit)).toHaveLength(direct + 1);
  expect(l.fuel).toHaveLength(0);
});

it('đếm bước giữa hai ô khớp với bản đồ khoảng cách', () => {
  for (const id of ['easy', 'hard', 'medium'] as const) {
    const { maze, start } = createLevel(9, freeSpec(id, 'dungeon'));
    const all = distancesFrom(maze, start);
    expect([...all.keys()].map((c) => stepsBetween(maze, start, c))).toEqual([...all]);
  }
});

it('xếp sao theo mốc thời gian', () => {
  expect([100, 220, 221, 350, 351].map((t) => starsFor(t, 100))).toEqual([3, 3, 2, 2, 1]);
  // Hiện cùng một phần trăm giây với mốc thì được tính là đạt mốc.
  expect(starsFor(146.669, 146.666 / 2.2)).toBe(3);
  expect([99, 100, 100.004, 100.01].map((t) => earnsMedal(t, 100))).toEqual([true, true, true, false]);
});
