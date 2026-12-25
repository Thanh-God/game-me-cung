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

/** Ổ đĩa có `length` lần đọc liền nhau bị lỗi, từ lần thứ `bad` (tính từ 0, sau khi gọi `arm`); các lần khác bình thường. */
function flaky(bad: number, length: number) {
  const disk = backing();
  let count = -Infinity;
  return {
    disk, arm: () => { count = 0; },
    store: { setItem: disk.setItem, getItem: (key: string) => { const n = count++; if (n >= bad && n < bad + length) throw new Error(); return disk.getItem(key); } },
  };
}

it.each([0, 1, 2, 3].flatMap(bad => [1, 2, 3].map(length => [bad, length])))('đọc lỗi từ lần thứ %i, liền %i lần, không làm mất tiến trình hay kỷ lục cũ', (bad, length) => {
  const { disk, arm, store } = flaky(bad, length);
  const old = createStorage(disk);
  old.submitLevel('kho-cui', 'keys', best);
  old.submitLevel('kho-cui', 'axe', best);
  old.submit('garden', 'easy', { seconds: 20, stars: 3 });

  const s = createStorage(store);
  arm();
  s.submitLevel('thanh-co', 'keys', best);
  // Menu đọc lại ngay sau khi thắng nên bản tạm cũng xuống đĩa.
  s.loadJourney();
  s.loadJourney();
  const saved = createStorage(disk).loadJourney();
  expect(saved['kho-cui']).toEqual({ keys: best, axe: best });
  expect(saved['thanh-co']).toEqual({ keys: best });

  arm();
  s.submit('garden', 'easy', best);
  s.getRecord('garden', 'easy');
  s.getRecord('garden', 'easy');
  expect(createStorage(disk).getRecord('garden', 'easy')).toEqual({ seconds: 20, stars: 3 });
});

it('đọc cài đặt lỗi một lần lúc mở game thì không quay về mặc định', () => {
  const { disk, arm, store } = flaky(0, 1);
  const mine = { ...DEFAULT_SETTINGS, theme: 'garden', view: 'first', sensitivity: 1.7 } as const;
  createStorage(disk).saveSettings(mine);
  const s = createStorage(store);
  arm();
  const loaded = s.loadSettings();
  expect(loaded).toEqual(mine);
  // Chỉnh một mục thì các mục khác còn nguyên.
  s.saveSettings({ ...loaded, volume: 0.1 });
  expect(createStorage(disk).loadSettings()).toEqual({ ...mine, volume: 0.1 });
});

it('giữ các trang sổ đã nhặt, không ghi trùng và bỏ qua dữ liệu hỏng', () => {
  const disk = backing(), s = createStorage(disk);
  expect(s.loadFinds().size).toBe(0);
  expect(s.addFind('kho-cui')).toBe(true);
  expect(s.addFind('kho-cui')).toBe(false);
  expect(createStorage(disk).addFind('thanh-co')).toBe(true);
  expect([...s.loadFinds()]).toEqual(['kho-cui', 'thanh-co']);
  disk.setItem('mecung.v1.finds', JSON.stringify(['a', 3, null, 'a', { b: 1 }]));
  expect([...s.loadFinds()]).toEqual(['a']);
  disk.setItem('mecung.v1.finds', '{"a":1}');
  expect([...s.loadFinds()]).toEqual([]);
});

it.each([0, 1, 2, 3].flatMap(bad => [1, 2, 3].map(length => [bad, length])))('đọc lỗi từ lần thứ %i, liền %i lần, không làm mất trang sổ cũ', (bad, length) => {
  const { disk, arm, store } = flaky(bad, length);
  createStorage(disk).addFind('kho-cui');
  const s = createStorage(store);
  arm();
  s.addFind('thanh-co');
  s.loadFinds();
  s.loadFinds();
  expect([...createStorage(disk).loadFinds()].sort()).toEqual(['kho-cui', 'thanh-co']);
});

const lap = (seconds: number, seed = 1) => ({ seed, seconds, path: 'p' + seconds });

it('giữ bóng nhanh nhất của từng lối, đổi mê cung thì bỏ bóng cũ', () => {
  const disk = backing(), s = createStorage(disk);
  expect(s.loadGhost('kho-cui', 'keys')).toBeNull();
  s.saveGhost('kho-cui', 'keys', lap(50));
  s.saveGhost('kho-cui', 'keys', lap(60));
  expect(createStorage(disk).loadGhost('kho-cui', 'keys')).toEqual(lap(50));
  s.saveGhost('kho-cui', 'keys', lap(40));
  expect(s.loadGhost('kho-cui', 'keys')).toEqual(lap(40));
  expect(s.loadGhost('kho-cui', 'axe')).toBeNull();
  s.saveGhost('kho-cui', 'keys', lap(70, 2));
  expect(s.loadGhost('kho-cui', 'keys')).toEqual(lap(70, 2));
  disk.setItem('mecung.v1.ghost.kho-cui.keys', '{"seed":1,"seconds":-3,"path":"x"}');
  expect(s.loadGhost('kho-cui', 'keys')).toBeNull();
});

it('hết chỗ lưu bóng thì vẫn đua được trong phiên, tiến trình không mất', () => {
  const disk = backing();
  const s = createStorage({ getItem: disk.getItem, setItem: (k, v) => { if (k.includes('ghost')) throw new Error(); disk.setItem(k, v); } });
  s.submitLevel('kho-cui', 'keys', best);
  s.saveGhost('kho-cui', 'keys', lap(50));
  expect(s.loadGhost('kho-cui', 'keys')).toEqual(lap(50));
  expect(createStorage(disk).loadJourney()['kho-cui']).toEqual({ keys: best });
});

it('huy chương đã đạt thì giữ mãi, kể cả khi lượt sau nhanh hơn mà không có', () => {
  const s = createStorage(backing());
  s.submitLevel('kho-cui', 'keys', { seconds: 30, stars: 3, medal: true });
  s.submitLevel('kho-cui', 'keys', { seconds: 25, stars: 2 });
  expect(s.loadJourney()['kho-cui']).toEqual({ keys: { seconds: 25, stars: 3, medal: true } });
  s.submitLevel('kho-cui', 'axe', best);
  expect(s.loadJourney()['kho-cui'].axe).toEqual(best);
});
