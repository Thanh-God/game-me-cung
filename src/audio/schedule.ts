export const events = ['steps', 'scrape', 'chain', 'breath', 'groan', 'skitter'] as const;
export type EventName = typeof events[number];

export function pickEvent(previous: EventName | undefined, roll: number) {
  const choices = events.filter(e => e !== previous);
  return choices[Math.floor(roll * choices.length)];
}

export function bpm(seconds: number) {
  return 54 + 24 * (1 - Math.exp(-Math.max(0, seconds) / 45));
}

export function mix(level: number) {
  const t = Math.max(0, Math.min(1, level));
  return { day: Math.sqrt(1 - t), night: Math.sqrt(t) };
}

/** Xa hơn chừng này mét thì không còn nghe đài nước. */
export const WATER_REACH = 16;
/** Độ to của đài nước theo khoảng cách: 1 khi đứng sát bể, giảm nhanh rồi tắt hẳn. */
export const waterLevel = (distance: number) => Math.max(0, Math.min(1, 1 - (distance - 1.4) / (WATER_REACH - 1.4))) ** 2;

/** Tường chắn làm tiếng nhỏ đi và mất dần âm cao; từ lớp thứ ba thì không giảm thêm. */
export function muffle(walls: number) {
  const n = Math.max(0, Math.min(3, walls));
  return { gain: .55 ** n, cutoff: Math.max(600, 9000 * .25 ** n) };
}
