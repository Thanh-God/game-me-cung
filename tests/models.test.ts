import { describe, expect, it } from 'vitest';
import { CELL, PLAYER, WALL_THICKNESS } from '../src/config';
import { freeSpec, LEVELS } from '../src/levels';
import { MazeCollider } from '../src/maze/collision';
import { createLevel } from '../src/maze/placement';
import explorer from '../src/assets/explorer.glb?inline';
import nature from '../src/assets/nature.glb?inline';
import props from '../src/assets/props.glb?inline';
import { wallFaces } from '../src/world/MazeMesh';
import { PLANT_IDS } from '../src/world/models';
import { PLANT_REACH, placeGround, placeTrees } from '../src/world/plants/nature';
import { DECOR_RADIUS, placeDecor } from '../src/world/props/decor';

/** Phần mô tả JSON ở đầu file .glb. */
function readGlb(dataUrl: string) {
  const raw = Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  const length = new DataView(raw.buffer).getUint32(12, true);
  return JSON.parse(new TextDecoder().decode(raw.subarray(20, 20 + length))) as {
    nodes: { name: string }[]; animations?: { name: string }[];
  };
}

describe('file mô hình', () => {
  it('nhân vật có đủ khớp và động tác mà mã dùng tới', () => {
    const { nodes, animations } = readGlb(explorer);
    expect(nodes.map((n) => n.name)).toEqual(expect.arrayContaining(['hand_r', 'hand_l', 'upperarm_l']));
    expect(animations?.map((a) => a.name).sort()).toEqual(['holdLeft', 'holdRight', 'idle', 'jog', 'sprint', 'walk']);
  });

  it('có đủ các loại cây', () => {
    expect(readGlb(nature).nodes.map((n) => n.name).sort()).toEqual([...PLANT_IDS].sort());
  });

  it('có đủ đồ vật', () => {
    expect(readGlb(props).nodes.map((n) => n.name).sort()).toEqual(['axe', ...Object.keys(DECOR_RADIUS)].sort());
  });
});

describe('đồ trang trí', () => {
  // Mê cung lớn dựng lâu nên chia seed thành nhiều lượt.
  const cases = [...LEVELS, { id: 'tự do khó', ...freeSpec('hard', 'dungeon') }]
    .flatMap((spec) => [1, 11, 21].map((from) => [spec.id, from, spec] as const));

  it.each(cases)('không chặn lối đi ở %s, từ seed %i', (_, from, spec) => {
    let placed = 0;
    for (let seed = from; seed < from + 10; seed++) {
      const plan = createLevel(seed, spec);
      const { maze } = plan;
      const collider = new MazeCollider(maze);
      const decor = placeDecor(plan);
      placed += decor.length;
      for (const d of decor) collider.block(d.x, d.z, DECOR_RADIUS[d.id]);
      const stuck: string[] = [];
      // Chỉ những ô có đồ vật mới khác trước; thử cả chiều vào lẫn chiều ra.
      for (const here of new Set(decor.map((d) => collider.cellAt(d.x, d.z)))) {
        const steps = maze.exits(here).map((dir) => maze.neighbor(here, dir));
        for (const [cell, next] of steps.flatMap((n) => [[here, n], [n, here]])) {
          const pos = { x: maze.x(cell) * CELL, z: maze.y(cell) * CELL };
          const goal = { x: maze.x(next) * CELL, z: maze.y(next) * CELL };
          for (let i = 0; i < 40; i++) collider.move(pos, (goal.x - pos.x) * 0.2, (goal.z - pos.z) * 0.2, PLAYER.radius);
          if (Math.hypot(goal.x - pos.x, goal.z - pos.z) > 0.05) stuck.push(`${seed}: ${cell} → ${next}`);
        }
      }
      expect(stuck).toEqual([]);
      expect(placeDecor(plan)).toEqual(decor);
    }
    expect(placed).toBeGreaterThan(10);
  });
});

describe('cây cỏ trong vườn', () => {
  it.each(['easy', 'medium', 'hard'] as const)('cỏ hoa nép chân hàng rào, cây to ở ngoài vườn, độ khó %s', (difficulty) => {
    const wrong: string[] = [];
    for (let seed = 1; seed <= 4; seed++) {
      const plan = createLevel(seed, freeSpec(difficulty, 'garden'));
      const { maze } = plan;
      const walls = new Set(wallFaces(plan).map((f) => `${Math.round(f.x / CELL)},${Math.round(f.z / CELL)}`));
      const ground = placeGround(plan);
      for (const p of ground) {
        const cx = Math.round(p.x / CELL);
        const cz = Math.round(p.z / CELL);
        const fromCenter = Math.max(Math.abs(p.x - cx * CELL), Math.abs(p.z - cz * CELL));
        if (!walls.has(`${cx},${cz}`) || fromCenter < CELL / 2 - WALL_THICKNESS / 2 - PLANT_REACH) wrong.push(`${seed} ${p.id} ${p.x},${p.z}`);
      }
      const trees = placeTrees(plan);
      for (const p of trees) {
        const out = Math.max(-CELL / 2 - p.x, p.x - (maze.width - 0.5) * CELL, -CELL / 2 - p.z, p.z - (maze.height - 0.5) * CELL);
        if (out < 3) wrong.push(`${seed} ${p.id} ${p.x},${p.z}`);
      }
      expect(trees.filter((t) => t.id === 'maple')).toHaveLength(2);
      expect(placeGround(plan)).toEqual(ground);
      expect(placeTrees(plan)).toEqual(trees);
    }
    expect(wrong).toEqual([]);
  });
});
