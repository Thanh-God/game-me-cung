import { expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/contracts';
import { createStorage } from '../src/storage';

function backing() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  };
}
const best = { seconds: 32.5, stars: 2 } as const;

it('lưu cài đặt và giới hạn hai thanh trượt', () => {
  const disk = backing();
  const s = createStorage(disk);
  s.saveSettings({ theme: 'garden', difficulty: 'hard', quality: 'high', view: 'first', sensitivity: 5, volume: -1, motion: 'calm' });
  expect(createStorage(disk).loadSettings()).toEqual({
    theme: 'garden', difficulty: 'hard', quality: 'high', view: 'first', sensitivity: 2.5, volume: 0, motion: 'calm',
  });
  s.saveSettings({ ...DEFAULT_SETTINGS, sensitivity: -2, volume: 3 });
  expect(s.loadSettings()).toEqual({ ...DEFAULT_SETTINGS, sensitivity: 0.3, volume: 1 });
});

it.each(['{', 'null', '[]', '{"theme":"x","difficulty":"x","view":0,"quality":false,"volume":"1","sensitivity":1e999}',
  '{"seconds":-1,"stars":3}', '{"seconds":3,"stars":4}'])('bỏ qua dữ liệu hỏng %s', raw => {
  const s = createStorage({ ...backing(), getItem: () => raw });
  expect(s.loadJourney()).toEqual({});
  expect(s.loadSettings()).toEqual(DEFAULT_SETTINGS);
  expect(s.getRecord('garden', 'easy')).toBeNull();
});

it('chỉ giữ thời gian nhanh nhất theo bối cảnh và độ khó', () => {
  const disk = backing();
  const s = createStorage(disk);
  for (const seconds of [0, -1, Infinity, NaN]) expect(s.submit('garden', 'easy', { ...best, seconds })).toBe(false);
  expect(s.submit('garden', 'easy', { seconds: 45, stars: 3 })).toBe(true);
  expect(s.submit('garden', 'easy', best)).toBe(true);
  for (const seconds of [32.5, 40]) expect(s.submit('garden', 'easy', { seconds, stars: 3 })).toBe(false);
  expect(createStorage(disk).getRecord('garden', 'easy')).toEqual(best);
  expect(s.getRecord('garden', 'hard')).toBeNull();
  expect(s.getRecord('dungeon', 'easy')).toBeNull();
});

const fail = () => { throw new Error(); };
it.each([null, { getItem: fail, setItem: fail }, { getItem: () => JSON.stringify({ ...best, seconds: 55 }), setItem: fail }])
('dùng bộ nhớ khi không lưu được', disk => {
  const s = createStorage(disk);
  s.saveSettings({ ...DEFAULT_SETTINGS, volume: 0 });
  expect(s.loadSettings().volume).toBe(0);
  expect(s.submit('garden', 'easy', best)).toBe(true);
  expect(s.getRecord('garden', 'easy')).toEqual(best);
});

it('kỷ lục tạm được ghi xuống đĩa khi có chỗ trở lại, dù ván mới không nhanh hơn', () => {
  const disk = backing();
  let full = false;
  const s = createStorage({ getItem: disk.getItem, setItem: (k, v) => { if (full) throw new Error(); disk.setItem(k, v); } });
  s.submit('garden', 'easy', { seconds: 100, stars: 1 });
  full = true;
  expect(s.submit('garden', 'easy', { seconds: 80, stars: 2 })).toBe(true);
  full = false;
  expect(s.submit('garden', 'easy', { seconds: 90, stars: 2 })).toBe(false);
  expect(createStorage(disk).getRecord('garden', 'easy')).toEqual({ seconds: 80, stars: 2 });
});

it('giữ từng kỷ lục theo màn và lối thoát qua nhiều lần lưu', () => {
  const disk = backing(), s = createStorage(disk);
  s.saveSettings({ ...DEFAULT_SETTINGS, volume: .25 });
  s.submit('garden', 'easy', best);
  const faster = { seconds: 21, stars: 3 } as const;
  expect(s.submitLevel('__proto__', 'keys', best)).toBe(true);
  expect(createStorage(disk).submitLevel('constructor', 'axe', best)).toBe(true);
  expect(s.submitLevel('__proto__', 'secret', best)).toBe(true);
  expect(s.submitLevel('__proto__', 'keys', faster)).toBe(true);
  for (const value of [best, faster]) expect(s.submitLevel('__proto__', 'keys', value)).toBe(false);
  expect(createStorage(disk).loadJourney()).toEqual({
    ['__proto__']: { keys: faster, secret: best }, constructor: { axe: best },
  });
  expect(s.loadSettings().volume).toBe(.25);
  expect(s.getRecord('garden', 'easy')).toEqual(best);
});

it('lọc từng mục hỏng và giữ các lối hợp lệ của màn bất kỳ', () => {
  const disk = backing(), s = createStorage(disk);
  disk.setItem('mecung.v1.journey', JSON.stringify({
    a: null, b: [best], c: { keys: { ...best, seconds: 0 } },
    d: { levers: best, rope: best, toString: best, fake: best, keys: { ...best, stars: 4 } },
  }));
  expect(s.loadJourney()).toEqual({ d: { levers: best, rope: best } });
  expect(s.submitLevel('d', 'constructor' as never, best)).toBe(false);
  expect(s.submitLevel('d', 'axe', { ...best, seconds: Infinity })).toBe(false);
  expect(s.submitLevel('x', 'axe', best)).toBe(true);
  expect(s.loadJourney()).toEqual({ d: { levers: best, rope: best }, x: { axe: best } });
});

it('giữ hành trình trong bộ nhớ khi bị chặn ghi', () => {
  const s = createStorage({ getItem: fail, setItem: fail });
  s.submitLevel('a', 'keys', best);
  s.submitLevel('b', 'axe', best);
  expect(s.loadJourney()).toEqual({ a: { keys: best }, b: { axe: best } });
});

it.each(['đọc và ghi', 'chỉ đọc'])('không mất tiến trình cũ khi trình duyệt tạm chặn %s', (kind) => {
  const disk = backing();
  let blocked = false;
  const s = createStorage({
    getItem: (k) => (blocked ? fail() : disk.getItem(k)),
    setItem: (k, v) => (blocked && kind !== 'chỉ đọc' ? fail() : disk.setItem(k, v)),
  });
  s.submitLevel('a', 'keys', best);
  s.submit('garden', 'easy', best);
  blocked = true;
  s.submitLevel('b', 'keys', best);
  s.submit('garden', 'easy', { seconds: 90, stars: 1 });
  blocked = false;
  expect(s.getRecord('garden', 'easy')).toEqual(best);
  s.submitLevel('c', 'axe', best);
  expect(Object.keys(createStorage(disk).loadJourney()).sort()).toEqual(['a', 'b', 'c']);
});

it('hành trình giữ thời gian nhanh nhất và số sao cao nhất', () => {
  const s = createStorage(backing());
  s.submitLevel('a', 'keys', { seconds: 80, stars: 2 });
  expect(s.submitLevel('a', 'keys', { seconds: 90, stars: 3 })).toBe(false);
  expect(s.loadJourney()).toEqual({ a: { keys: { seconds: 80, stars: 3 } } });
});
