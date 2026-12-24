import type { SoundEffect } from '../contracts';
import { Layer, rand } from './synth';

export function step(a: Layer, stone: boolean, running: boolean) {
  const v = running ? 1.28 : 1;
  const pan = rand(-.18, .18);
  const wet = stone ? .34 : 0;
  a.tone(rand(100, 130), .18 * v, .2, { end: 49, pan, wet, attack: .018 });
  a.noise(rand(380, 610), .76 * v, .18, { low: true, pan, wet });
  if (stone) {
    a.noise(rand(900, 1250), .29 * v, .16, { delay: .033, pan, wet });
  } else {
    for (let i = 0; i < 10; i++) {
      a.noise(rand(850, 3400), rand(.09, .24) * v, rand(.04, .13), { delay: rand(0, .125), pan });
    }
  }
}

export function effect(a: Layer, id: SoundEffect) {
  function ring(hz: number, delay: number, length: number, v = .17) {
    a.tone(hz, v, length, { delay, wet: .28, wave: 'triangle' });
    a.tone(hz * 2.016, v * .32, length * .73, { delay, wet: .32 });
  }
  switch (id) {
    case 'pickup':
      a.noise(720, .65, .26, { end: 1900, attack: .035 });
      ring(340, .035, .25, .16);
      ring(510, .105, .32, .13);
      break;
    case 'drop':
      a.noise(680, .92, .29, { low: true, end: 210, wet: .26 });
      ring(142, 0, .26);
      ring(320, .104, .16, .074);
      break;
    case 'chop':
      a.noise(460, .54, .19, { end: 1600, attack: .073 });
      a.noise(1650, .59, .12, { delay: .08, attack: .002, wet: .32 });
      a.tone(154, .29, .39, { delay: .081, attack: .003, end: 63, wet: .38 });
      a.noise(430, 1.04, .36, { low: true, delay: .085, end: 120 });
      ring(292, .096, .23, .105);
      break;
    case 'doorBreak':
      a.tone(110, .16, .65, { end: 39, wet: .5 });
      a.noise(540, .77, .67, { low: true, end: 125, wet: .45 });
      for (let i = 0; i < 7; i++) {
        a.noise(rand(900, 2900), .30, .18, { delay: i * .038, attack: .002, pan: rand(-.45, .45) });
      }
      for (let i = 0; i < 12; i++) {
        const delay = .26 + i * rand(.071, .095), pan = rand(-.7, .7);
        const v = .105 * (1 - i / 15);
        a.tone(rand(155, 470), v, .18, { wave: 'triangle', delay, pan, wet: .3 });
        a.noise(1260, v * 3, .13, { delay, pan, low: true });
        a.noise(1750, v, .09, { delay: delay + .075, pan });
      }
      break;
    case 'lever':
      a.noise(960, .32, .26, { end: 320, attack: .07 });
      a.tone(156, .13, .18, { delay: .14, end: 73 });
      ring(510, .15, .32, .075);
      break;
    case 'leverReset':
      for (const delay of [0, .12, .21]) {
        a.noise(640, .26, .14, { delay, end: 1900 });
        ring(820, delay + .07, .16, .06);
      }
      break;
    case 'stone':
      a.noise(240, .65, 1.5, { low: true, attack: .36, end: 85 });
      for (let i = 0; i < 10; i++)
        a.noise(rand(380, 850), .19, .26, { delay: i * .095, attack: .04 });
      a.tone(94, .14, .33, { delay: .98, end: 46 });
      break;
    case 'climb':
      for (const delay of [0, .34, .7]) {
        a.noise(1450, .16, .32, { delay, attack: .06, end: 540 });
        a.tone(215, .034, .21, { delay: delay + .05, end: 152, wave: 'triangle' });
      }
      break;
    case 'bolt':
      ring(635, 0, .19, .12);
      a.noise(2200, .46, .38, { q: 3, end: 750, attack: .11 });
      ring(390, .23, .48);
      ring(971, .23, .34, .078);
      for (let i = 0; i < 11; i++) {
        const delay = .35 + i * .112, hz = 172 + 54 * Math.sin(i * .44);
        a.tone(hz, .092, .34, { wave: 'sawtooth', cutoff: 950, delay, end: hz * .8, attack: .044, wet: .4 });
        a.noise(285, .82, .41, { low: true, delay, attack: .05 });
      }
      a.noise(410, 1, .44, { low: true, delay: 1.61, wet: .4 });
      ring(87, 1.61, .39);
      break;
    case 'chalk':
      for (const [delay, hz] of [[0, 2600], [.13, 3100], [.24, 2800]]) {
        a.noise(hz, .3, .1, { q: 2, end: hz * 1.3, delay, attack: .02 });
        a.noise(700, .22, .07, { low: true, delay });
      }
      break;
    case 'hint':
      [784, 1175, 1568].forEach((hz, i) => ring(hz, i * .11, .7, .07));
      break;
    case 'torchOut':
      a.noise(630, .84, .72, { low: true, end: 130, attack: .09 });
      a.noise(3200, .25, 1.28, { end: 780, attack: .12, delay: .06, wet: .45 });
      break;
    case 'gate':
      for (let i = 0; i < 16; i++) {
        const delay = i * .121;
        a.noise(rand(210, 400), .97, .39, { low: true, attack: .074, delay, wet: .45 });
        a.tone(rand(64, 76), .115, .34, { wave: 'triangle', end: 53, delay });
        if (i % 3 === 0) ring(rand(245, 280), delay, .38, .064);
      }
      a.noise(460, 1.3, .32, { low: true, delay: 2, wet: .72 });
      ring(82, 2, .4);
      break;
    case 'locked':
      ring(162, 0, .24);
      ring(119, .115, .31);
      a.noise(1380, .28, .18, { wet: .4 });
      break;
    case 'wood':
    case 'oil':
      a.noise(260, 1.14, .85, { low: true, end: 1050, attack: .13 });
      a.noise(2100, .22, .68, { attack: .11 });
      ring(id === 'oil' ? 524 : 260, 0, .4);
      if (id === 'oil') ring(786, .12, .65);
      break;
    case 'key':
      ring(880, 0, .52);
      ring(1320, .095, .75);
      break;
    case 'win':
      [392, 494, 587, 784, 988, 1175].forEach((hz, i) => ring(hz, i * .145, .98));
      ring(196, .43, 1.5, .125);
      break;
    case 'click':
      a.noise(1300, .26, .058);
      ring(470, 0, .09, .08);
  }
}
