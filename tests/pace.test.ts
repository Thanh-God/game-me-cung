import { describe, expect, it } from 'vitest';
import { Pace } from '../src/core/Pace';

describe('tự chỉnh độ nét', () => {
  const run = (pace: Pace, ms: number, seconds: number) => {
    let changes = 0;
    for (let t = 0; t < seconds; t += ms / 1000) if (pace.frame(ms / 1000)) changes++;
    return changes;
  };

  it('máy đủ nhanh thì luôn nét nhất, giật lẻ không ảnh hưởng', () => {
    const pace = new Pace();
    for (let i = 0; i < 3000; i++) pace.frame(i % 50 ? 1 / 60 : 0.1);
    expect(pace.scale).toBe(1);
  });

  it('trễ kéo dài thì hạ từng nấc và có đáy', () => {
    const pace = new Pace();
    expect(run(pace, 30, 1)).toBe(0);
    expect(run(pace, 30, 30)).toBe(2);
    expect(pace.scale).toBeGreaterThan(0.7);
  });

  it('mượt trở lại thì nâng lên, nâng hỏng thì lần sau chờ lâu hơn', () => {
    const pace = new Pace();
    run(pace, 30, 3);
    const low = pace.scale;
    expect(low).toBeLessThan(1);
    expect(run(pace, 16.7, 10)).toBe(0);
    expect(run(pace, 16.7, 10)).toBe(1);
    const high = pace.scale;
    expect(high).toBeGreaterThan(low);
    run(pace, 30, 3);
    expect(pace.scale).toBe(low);
    expect(run(pace, 16.7, 20)).toBe(0);
    expect(run(pace, 16.7, 20)).toBe(1);
  });

  it('mức nét đã trụ được lâu thì lần trễ sau không bị tính là nâng hỏng', () => {
    const pace = new Pace();
    run(pace, 30, 3);
    run(pace, 16.7, 20);
    run(pace, 20, 30);
    run(pace, 30, 3);
    expect(run(pace, 16.7, 20)).toBe(1);
  });
});
