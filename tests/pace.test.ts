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
    // Máy yếu: bớt nét thì nhanh hơn, nhưng vẫn trễ.
    const weak = (seconds: number) => {
      let changes = 0;
      for (let t = 0; t < seconds; t += 0.04 * pace.scale) if (pace.frame(0.04 * pace.scale)) changes++;
      return changes;
    };
    expect(weak(1)).toBe(0);
    expect(weak(30)).toBe(2);
    expect(pace.scale).toBeGreaterThan(0.7);
    expect(pace.scale).toBeLessThan(0.8);
    expect(weak(300)).toBe(0);
  });

  it('giảm nét không giúp nhanh hơn thì trả lại đủ nét và thôi thử', () => {
    const pace = new Pace();
    run(pace, 33.3, 15);
    expect(pace.scale).toBe(1);
    expect(run(pace, 33.3, 600)).toBe(0);
  });

  it('sau khi thôi thử, trễ hơn hẳn hoặc từng mượt lại thì vẫn được giảm nét', () => {
    const worse = new Pace();
    run(worse, 33.3, 15);
    run(worse, 50, 5);
    expect(worse.scale).toBeLessThan(1);
    const back = new Pace();
    run(back, 33.3, 15);
    run(back, 16.7, 2);
    run(back, 33.3, 3);
    expect(back.scale).toBeLessThan(1);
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
