import { Layer, rand } from './synth';
import { bpm, pickEvent, type EventName } from './schedule';

function distant(a: Layer, event: EventName) {
  const pan = (Math.random() < .5 ? -1 : 1) * rand(.38, .88);
  const distance = Math.random();
  const space = { pan, cutoff: 3900 - 3100 * distance, wet: .55 + distance };
  const v = .95 - distance * .5;
  switch (event) {
    case 'steps':
      for (let i = 0; i < 4; i++) {
        const delay = i * .76 + rand(0, .1);
        a.noise(rand(300, 500), .21 * v, .32, { ...space, delay, low: true, attack: .04 });
        a.tone(rand(82, 94), .032 * v, .26, { ...space, delay, end: 55 });
      }
      break;
    case 'scrape':
      a.noise(340, .26 * v, 2, { ...space, end: 790, q: 2, attack: .72 });
      a.noise(1300, .093 * v, 1.4, { ...space, delay: .25, end: 530, attack: .54 });
      break;
    case 'chain':
      for (let i = 0; i < 7; i++) {
        const delay = i * rand(.095, .14);
        for (const hz of [730, 1420, 2170]) {
          a.tone(hz * rand(.94, 1.06), .011 * v, rand(.12, .4), { ...space, delay });
        }
      }
      break;
    case 'breath':
      for (const hz of [510, 1400, 2650]) {
        a.noise(hz, .115 * v, 2.4, { ...space, attack: .88, end: hz * .7, q: 5 });
      }
      break;
    case 'groan':
      for (const hz of [95, 96.4, 190]) {
        a.tone(hz, .017 * v, 3.1, { ...space, wave: 'triangle', attack: 1.15, end: hz * .66 });
      }
      break;
    case 'skitter':
      for (let i = 0; i < 13; i++) {
        a.noise(rand(1100, 2800), .082 * v, .09,
          { ...space, pan: pan * (1 - i / 6), delay: i * .071 + rand(0, .035) });
      }
  }
}

export function darkness(a: Layer) {
  a.cap(.085);
  a.bus.gain.value = 0;
  a.fade(1, 1.55);
  for (const hz of [49, 51.1, 73]) a.tone(hz, .011, 0, { pan: rand(-.55, .55) });
  let nextBeat = .7, nextEvent = rand(4, 10);
  let previous: EventName | undefined;
  return (elapsed: number) => {
    if (elapsed >= nextBeat) {
      a.tone(79, .053, .29, { attack: .035, end: 42 });
      a.tone(70, .035, .25, { attack: .027, end: 48, delay: .19 });
      nextBeat = elapsed + 60 / bpm(elapsed);
    }
    if (elapsed >= nextEvent) {
      previous = pickEvent(previous, Math.random());
      distant(a, previous);
      nextEvent = elapsed + rand(4, 10);
    }
  };
}
