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
