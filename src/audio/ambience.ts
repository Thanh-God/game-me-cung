import { Layer, rand } from './synth';
import { darkness } from './dark';
import { mix } from './schedule';
import { effect } from './effects';

export type Factory = () => Layer;

export function dungeon(make: Factory) {
  const wind = make(), flame = make();
  const roar = flame.noise(330, 1.32, 0, { low: true });
  const hiss = flame.noise(1720, .175, 0, { q: 1.6 });
  wind.noise(172, .54, 0, { low: true });
  const cracks = [242, 473, 821].map(hz => ({
    hz, ...wind.noise(hz, .3, 0, { q: 16, pan: rand(-.7, .7) }),
  }));
  let level = 1, flutter = .35, gust = .4, drip = rand(2, 6), pop = .3;
  let dark: Layer | undefined, beat: ReturnType<typeof darkness> | undefined;
  let elapsed = 0;
  return {
    fire(value: number) {
      if (value === level) return;
      if (!value) {
        flame.fade(0, .042);
        wind.fade(1.72, .92);
        effect(wind, 'torchOut');
        dark = make();
        beat = darkness(dark);
        elapsed = 0;
      } else if (!level) {
        dark?.close(1.5);
        dark = beat = undefined;
        wind.fade(1, .48);
        flame.fade(value, .09);
        flutter = pop = 0;
      }
      level = value;
    },
    tick(t: number, dt: number) {
      const now = wind.now;
      if (t >= gust) {
        const moan = Math.floor(rand(0, 7));
        cracks.forEach((c, i) => {
          c.frequency.setTargetAtTime(c.hz * rand(.78, 1.24), now, rand(.75, 1.85));
          c.amplitude.setTargetAtTime(i === moan ? .95 : rand(.16, .46), now, 1);
          c.pan.setTargetAtTime(rand(-.94, .94), now, 1.75);
        });
        gust = t + rand(1.4, 3.6);
      }
      if (t >= drip) {
        const pan = rand(-.87, .87), f = rand(460, 930);
        wind.tone(f, .055, .21, { end: f * 1.85, wet: 1.1, pan });
        wind.tone(f, .015, .24, { end: f * 1.8, delay: .18, pan: -pan });
        drip = t + rand(3, 11);
      }
      if (!level) {
        elapsed += dt;
        beat?.(elapsed);
        return;
      }
      if (t >= flutter) {
        const gap = Math.random() < (1 - level) ** 2 * .76;
        flame.fade(gap ? .018 : level * rand(.84, 1.14), .054);
        roar.frequency.setTargetAtTime(rand(235, 395), now, .24);
        hiss.amplitude.setTargetAtTime(rand(.11, .21), now, .14);
        flutter = t + rand(.1, .42);
      }
      if (t >= pop) {
        const cluster = Math.random() > level * .66 ? Math.floor(rand(2, 6)) : 1;
        for (let i = 0; i < cluster; i++) {
          const big = Math.random() < .095;
          flame.noise(big ? rand(600, 1450) : rand(1700, 4900), big ? .63 : rand(.13, .31),
            big ? .14 : rand(.018, .072), { attack: .003, pan: rand(-.28, .42), delay: i * rand(.027, .063) });
        }
        pop = t + rand(.11, .56) * (.5 + level * .5);
      }
    },
    stop() { flame.close(); wind.close(); dark?.close(); },
  };
}

export function garden(make: Factory) {
  const day = make(), night = make();
  night.bus.gain.value = 0;
  const leaves = day.noise(850, .48, 0, { low: true });
  day.noise(2650, .09, 0, { pan: -.45 });
  night.noise(340, .37, 0, { low: true });
  let level = 0, breeze = .36, bird = 1;
  const crickets = [-.78, .63].map((pan, i) => ({ pan, next: i * .38, hz: 3170 + i * 630 }));
  return {
    night(value: number) {
      if (value === level || (value > 0 && value < 1 && Math.abs(value - level) < .002)) return;
      level = value;
      const gains = mix(level);
      day.fade(gains.day, .17);
      night.fade(gains.night * 1.7, .17);
    },
    tick(t: number) {
      if (t >= breeze) {
        leaves.frequency.setTargetAtTime(rand(470, 1350), day.now, 1);
        leaves.pan.setTargetAtTime(rand(-.65, .65), day.now, 1.4);
        breeze = t + rand(1.3, 3);
      }
      if (level < 1 && t >= bird) {
        const pan = rand(-.8, .8), f = rand(1340, 2410);
        const count = Math.floor(rand(2, 6));
        for (let i = 0; i < count; i++) {
          day.tone(f * rand(.9, 1.18), rand(.023, .05), rand(.16, .32),
            { pan, end: f * rand(.78, 1.6), delay: i * .2, attack: .038 });
        }
        bird = t + rand(3, 9);
      }
      if (level <= 0) return;
      for (const c of crickets) {
        if (t < c.next) continue;
        const f = c.hz * rand(.98, 1.02);
        for (let i = 0; i < 5; i++) {
          night.tone(f, .012 * Math.sin((i + 1) * Math.PI / 6), .063,
            { pan: c.pan, delay: i * .051, end: f * 1.025 });
        }
        c.next = t + rand(.38, .98);
      }
    },
    stop() { day.close(); night.close(); },
  };
}
