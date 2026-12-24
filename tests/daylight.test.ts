import { describe, expect, it } from 'vitest';
import { DAY } from '../src/config';
import { daylightAt, discStrength } from '../src/world/daylight';

/** Số giây chơi để tới một giờ trong ngày. */
const at = (hour: number) => daylightAt((((hour - DAY.startHour + 24) % 24) / 24) * DAY.seconds);

describe('ngày đêm', () => {
  it('bắt đầu ban ngày và lặp lại sau một ngày', () => {
    expect(daylightAt(0).night).toBe(0);
    expect(daylightAt(DAY.seconds).hour).toBeCloseTo(DAY.startHour);
  });

  it('trưa sáng, nửa đêm tối, hoàng hôn ở giữa', () => {
    expect(at(12)).toMatchObject({ night: 0, dusk: 0 });
    expect(at(0)).toMatchObject({ night: 1, dusk: 0 });
    expect(at(18).dusk).toBeCloseTo(1);
    expect(at(18).night).toBeGreaterThan(0.1);
    expect(at(18).night).toBeLessThan(0.9);
  });

  it('chuyển sáng tối mượt, không nhảy bậc', () => {
    for (let t = 0; t < DAY.seconds * 1.5; t += 1 / 30) {
      expect(Math.abs(daylightAt(t + 1 / 30).night - daylightAt(t).night)).toBeLessThan(0.01);
    }
  });

  it('mặt trời và mặt trăng đổi vai khi cả hai đều tắt', () => {
    expect(discStrength(at(18).sunHeight)).toBeCloseTo(0);
    expect(discStrength(0)).toBe(0);
    expect(discStrength(1)).toBe(1);
  });
});
