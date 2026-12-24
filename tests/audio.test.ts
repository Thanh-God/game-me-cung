import { effect } from '../src/audio/effects';
import type { Layer } from '../src/audio/synth';
import { expect, it } from 'vitest';
import { bpm, events, mix, muffle, pickEvent, WATER_REACH, waterLevel } from '../src/audio/schedule';
import { createSound } from '../src/audio/Sound';

it('không lặp âm thanh vừa phát và vẫn chọn được mọi âm khác', () => {
  for (const prev of [undefined, ...events]) {
    const found = new Set(Array.from({ length: 100 }, (_, i) => pickEvent(prev, i / 100)));
    expect(found).toEqual(new Set(events.filter(e => e !== prev)));
  }
});

it('nhịp tim tăng dần và có giới hạn', () => {
  expect(bpm(0)).toBe(54);
  expect(bpm(10)).toBeGreaterThan(bpm(0));
  expect(bpm(60)).toBeGreaterThan(bpm(10));
  expect(bpm(600)).toBeLessThanOrEqual(78);
});

it('chuyển ngày đêm giữ tổng công suất', () => {
  expect(mix(-1)).toEqual({ day: 1, night: 0 });
  expect(mix(2)).toEqual({ day: 0, night: 1 });
  for (const t of [.1, .5, .8]) {
    const { day, night } = mix(t);
    expect(day ** 2 + night ** 2).toBeCloseTo(1);
  }
});

it('tiếng nước nhỏ dần theo khoảng cách rồi tắt hẳn', () => {
  expect(waterLevel(0)).toBe(1);
  const heard = Array.from({ length: 40 }, (_, i) => waterLevel(i / 2));
  for (let i = 1; i < heard.length; i++) expect(heard[i]).toBeLessThanOrEqual(heard[i - 1]);
  expect(waterLevel(5)).toBeGreaterThan(.4);
  expect(waterLevel(WATER_REACH)).toBe(0);
  expect(waterLevel(100)).toBe(0);
});

it('càng nhiều hàng rào chắn thì tiếng nước càng nhỏ và đục, nhưng không mất hẳn', () => {
  expect(muffle(0).gain).toBe(1);
  for (const n of [1, 2, 3]) {
    expect(muffle(n).gain).toBeLessThan(muffle(n - 1).gain);
    expect(muffle(n).cutoff).toBeLessThanOrEqual(muffle(n - 1).cutoff);
  }
  expect(muffle(1).cutoff).toBeLessThan(muffle(0).cutoff / 2);
  expect(muffle(9)).toEqual(muffle(3));
  expect(muffle(9).gain).toBeGreaterThan(.1);
});

it('hoạt động an toàn khi thiếu Web Audio', () => {
  const s = createSound();
  s.startAmbience('garden');
  s.unlock();
  s.setVolume(.7);
  s.startAmbience('dungeon');
  s.setNight(1);
  s.setFire(0);
  s.setDraft(.6, -.5);
  s.setDraft(0, 0);
  s.setWater({ distance: 3, pan: .4, walls: 1 });
  s.setWater(null);
  s.play('torchOut');
  s.footstep('garden', true);
  s.setPaused(true);
  s.stopAmbience();
});

it.each(['pickup', 'drop', 'chop', 'doorBreak', 'bolt', 'lever', 'leverReset', 'stone', 'climb'] as const)('lên lịch hiệu ứng %s có cả âm sắc và tiếng động', id => {
  const events: number[] = [];
  function voice(hz: number, volume: number, duration: number, { delay = 0 } = {}) {
    expect(hz).toBeGreaterThan(0);
    expect(volume).toBeGreaterThan(0);
    expect(duration).toBeGreaterThan(0);
    expect(delay).toBeGreaterThanOrEqual(0);
    events.push(delay);
  }
  let notes = 0, noises = 0;
  const layer = {
    tone(...args: Parameters<typeof voice>) { notes++; voice(...args); },
    noise(...args: Parameters<typeof voice>) { noises++; voice(...args); },
  };
  effect(layer as unknown as Layer, id);
  expect(notes).toBeGreaterThan(0);
  expect(noises).toBeGreaterThan(0);
  expect(Math.min(...events)).toBe(0);
  expect(Math.max(...events)).toBeGreaterThan(id === 'bolt' ? 1.5 : id === 'doorBreak' ? .9 : .05);
});
