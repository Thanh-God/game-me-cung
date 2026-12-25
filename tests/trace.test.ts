import { expect, it } from 'vitest';
import { MAX_SECONDS, Recorder, Trace } from '../src/core/Trace';

const pose = (x: number, z: number, heading = 0, below = false) => ({ x, z, heading, below });
/** Ghi `pathAt` trong `seconds` giây ở 60 khung hình mỗi giây rồi đọc lại. */
function replay(seconds: number, pathAt: (t: number) => ReturnType<typeof pose>) {
  const r = new Recorder();
  for (let t = 1 / 60; t <= seconds; t += 1 / 60) r.sample(t, pathAt(t));
  return Trace.decode(r.encode(seconds)!)!;
}

it('phát lại đúng chỗ đã đi, sai không quá vài phân', () => {
  const at = (t: number) => pose(-40 + t * 5.8, 60 - t * 2, t * 0.7);
  const trace = replay(12, at);
  let worst = 0;
  for (let t = 0.3; t < 11.7; t += 0.07) {
    const [a, b] = [trace.at(t), at(t)];
    // Mẫu lấy ở khung hình đầu tiên sau mỗi nhịp, nên trễ tối đa một khung hình.
    worst = Math.max(worst, Math.hypot(a.x - b.x, a.z - b.z));
    expect(Math.cos(a.heading - b.heading)).toBeGreaterThan(0.99);
  }
  expect(worst).toBeLessThan(0.15);
});

it('quay qua mốc 360 độ theo chiều ngắn', () => {
  const trace = replay(4, (t) => pose(0, 0, t < 2 ? -0.2 : 0.2));
  for (let t = 0; t < 4; t += 0.03) expect(Math.cos(trace.at(t).heading)).toBeGreaterThan(0.97);
});

it('leo giếng thì đổi chỗ ngay, không trượt ngang qua mê cung', () => {
  const trace = replay(8, (t) => (t < 4 ? pose(20, 20) : pose(-8, 0, 0, true)));
  for (let t = 0; t < 8; t += 0.03) {
    const p = trace.at(t);
    expect([p.x, p.z]).toEqual(p.below ? [-8, 0] : [20, 20]);
  }
  expect(trace.at(3.9).below).toBe(false);
  expect(trace.at(4.3).below).toBe(true);
});

it('đồng hồ nhảy 3 giây lúc leo thì bóng vẫn đúng nhịp về sau', () => {
  const r = new Recorder();
  r.sample(0.01, pose(0, 0));
  r.sample(1, pose(1, 0));
  r.sample(4.1, pose(9, 9, 0, true));
  r.sample(5, pose(10, 9, 0, true));
  const trace = Trace.decode(r.encode(5)!)!;
  expect(trace.at(5)).toMatchObject({ x: 10, z: 9, below: true });
  expect(trace.at(3)).toMatchObject({ x: 9, z: 9, below: true });
});

it('quá cuối bản ghi thì đứng yên ở mẫu cuối', () => {
  expect(replay(2, () => pose(3, 4)).at(99)).toMatchObject({ x: 3, z: 4 });
});

it('không giữ lượt quá dài, và bản dài nhất vẫn gọn', () => {
  const r = new Recorder();
  expect(r.encode(1)).toBeNull();
  for (let t = 0; t <= MAX_SECONDS + 60; t += 0.1) r.sample(t, pose(100, -100));
  expect(r.encode(MAX_SECONDS + 1)).toBeNull();
  expect(r.encode(MAX_SECONDS)!.length).toBeLessThan(40_000);
});

it.each(['', '###', 'QUJD'])('bản ghi hỏng %j thì coi như không có', (path) => {
  expect(Trace.decode(path)).toBeNull();
});
