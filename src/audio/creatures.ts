import type { CreatureSound } from '../contracts';
import { Layer, rand } from './synth';

/** Bù cho những tiếng vốn nhỏ để không chìm dưới tiếng lửa và gió. */
const LOUDNESS: Partial<Record<CreatureSound, number>> = { rat: 4, spider: 5.5, fox: 3.2, bats: 2.8 };

/** Càng xa càng nhỏ và đục; trong hầm còn vang hơn. */
export function creature(a: Layer, stone: boolean, id: CreatureSound, pan: number, distance: number) {
  const v = (LOUDNESS[id] ?? 2.3) / (1 + (distance / 7) ** 1.6);
  const space = {
    pan: Math.max(-.95, Math.min(.95, pan)),
    cutoff: Math.max(900, 9000 / (1 + distance / 5)),
    wet: stone ? .2 + distance * .045 : distance * .012,
  };
  const squeak = (hz: number, volume: number, length: number, delay: number, end = hz * 1.25) =>
    a.tone(hz, volume * v, length, { ...space, delay, end, attack: length * .25, wave: 'triangle' });
  const flaps = (count: number, gap: number, hz: number, volume: number) => {
    for (let i = 0; i < count; i++) {
      a.noise(hz * rand(.8, 1.25), volume * v * rand(.6, 1), gap * .85, { ...space, low: true, delay: i * gap + rand(0, gap * .3), attack: gap * .25 });
    }
  };
  switch (id) {
    case 'rat':
      for (let i = 0, n = Math.floor(rand(2, 5)); i < n; i++) squeak(rand(2700, 3700), .06, rand(.05, .1), i * rand(.1, .17));
      break;
    case 'ratRun':
      squeak(3300, .1, .13, 0, 4300);
      squeak(3900, .08, .09, .15, 3100);
      for (let i = 0; i < 18; i++) {
        a.noise(rand(1800, 3600), .26 * v * (1 - i / 22), .028, { ...space, delay: .04 + i * rand(.048, .06) });
      }
      break;
    case 'bats':
      flaps(26, .047, 620, 1);
      for (let i = 0; i < 14; i++) squeak(rand(4300, 6800), .045, rand(.03, .07), rand(0, 1.1), rand(3600, 7400));
      break;
    case 'wings':
      flaps(7, .085, 480, .6);
      break;
    case 'spider':
      for (let i = 0; i < 16; i++) a.noise(rand(2600, 5200), .22 * v, .016, { ...space, q: 5, delay: i * .037 + rand(0, .018) });
      break;
    case 'spiderDrop':
      a.noise(5200, .3 * v, .55, { ...space, end: 1500, attack: .02 });
      a.tone(174, .13 * v, 1.3, { ...space, end: 82, wave: 'triangle' });
      a.tone(185, .11 * v, 1.2, { ...space, end: 87, wave: 'triangle' });
      break;
    case 'crow':
      for (let i = 0, n = Math.floor(rand(2, 4)); i < n; i++) {
        const delay = i * .42, hz = rand(430, 520);
        a.tone(hz, .075 * v, .29, { ...space, delay, end: hz * .74, wave: 'sawtooth', attack: .03, cutoff: 2300 });
        a.noise(1250, .75 * v, .27, { ...space, delay, end: 900, q: 2.5, attack: .03 });
      }
      break;
    case 'owl': {
      const hz = rand(310, 370);
      [[0, .24], [.42, .16], [.64, .62]].forEach(([delay, length]) =>
        a.tone(hz, .16 * v, length, { ...space, delay, end: hz * .88, attack: length * .3 }));
      break;
    }
    case 'rabbit':
      a.tone(105, .2 * v, .1, { ...space, end: 60 });
      for (let i = 0; i < 9; i++) a.noise(rand(900, 3200), .24 * v, .07, { ...space, delay: .06 + i * .075 });
      break;
    case 'fox':
      for (let i = 0; i < 3; i++) {
        const hz = rand(690, 800), delay = i * .47;
        a.tone(hz, .06 * v, .31, { ...space, delay, end: hz * .62, wave: 'sawtooth', attack: .06, cutoff: 2600 });
        a.noise(1700, .3 * v, .28, { ...space, delay, end: 950, q: 3, attack: .06 });
      }
  }
}
