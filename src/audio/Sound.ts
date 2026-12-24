import type { Sound } from '../contracts';
import type { ThemeId } from '../config';
import { Layer, rand, samples } from './synth';
import { dungeon, garden } from './ambience';
import { step, effect } from './effects';
import { creature } from './creatures';
import { muffle, waterLevel } from './schedule';

function mixer(ctx: AudioContext) {
  const buffers = samples(ctx);
  const master = ctx.createGain();
  master.gain.value = 0;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.knee.value = 8;
  limiter.ratio.value = 8;
  limiter.attack.value = .004;
  limiter.release.value = .19;
  master.connect(limiter).connect(ctx.destination);
  const make = () => new Layer(ctx, buffers, master);
  let fx = make();
  let scene: ReturnType<typeof dungeon | typeof garden> | undefined;
  let paused = false, volume = .7, timer: number | undefined;
  let last = 0, elapsed = 0;
  let wind: Layer | undefined;
  let slit: ReturnType<Layer['noise']> | undefined;
  function draft(level: number, pan: number) {
    if (!scene || paused || level <= 0) {
      wind?.close(.035);
      wind = slit = undefined;
      return;
    }
    if (!wind || !slit) {
      wind = make();
      wind.bus.gain.value = 0;
      slit = wind.noise(740, .32, 0, { q: 8, pan });
    }
    slit.pan.setTargetAtTime(pan, ctx.currentTime, .09);
    wind.fade(level, .16);
  }
  // Hàng rào chắn thì lọc bớt âm cao của riêng tiếng nước.
  const hedge = ctx.createBiquadFilter();
  hedge.connect(master);
  let brook: Layer | undefined;
  let flow: ReturnType<Layer['noise']>[] = [];
  let side = 0, nextDrop = 0;
  function water(at: Parameters<Sound['setWater']>[0]) {
    const { gain, cutoff } = muffle(at?.walls ?? 0);
    const level = at ? waterLevel(at.distance) * gain : 0;
    if (!at || !scene || paused || level <= 0) {
      brook?.close(.12);
      brook = undefined;
      flow = [];
      return;
    }
    if (!brook) {
      brook = new Layer(ctx, buffers, hedge);
      hedge.frequency.cancelScheduledValues(ctx.currentTime);
      hedge.frequency.setValueAtTime(cutoff, ctx.currentTime);
      brook.bus.gain.value = 0;
      // Ba dải: nước dồn trong bể, màn nước đổ và tia nước lao xao.
      flow = [brook.noise(260, .3, 0, { low: true }), brook.noise(850, .26, 0, { q: .6 }), brook.noise(2900, .1, 0, { q: .7 })];
      nextDrop = 0;
    }
    // Đứng sát thì tiếng ở khắp quanh mình, ra xa mới rõ hướng.
    side = at.pan * Math.min(.8, at.distance / 6);
    for (const voice of flow) voice.pan.setTargetAtTime(side, ctx.currentTime, .09);
    hedge.frequency.setTargetAtTime(cutoff, ctx.currentTime, .16);
    brook.fade(level, .16);
  }
  function drip() {
    if (!brook || elapsed < nextDrop) return;
    nextDrop = elapsed + rand(.05, .24);
    const hz = rand(520, 1500);
    brook.tone(hz, rand(.02, .06), rand(.04, .09), { end: hz * rand(1.15, 1.6), pan: Math.max(-1, Math.min(1, side + rand(-.2, .2))) });
  }
  function gain() {
    master.gain.setTargetAtTime(paused ? 0 : volume, ctx.currentTime, .015);
  }
  function stop() {
    draft(0, 0);
    water(null);
    window.clearInterval(timer);
    timer = undefined;
    scene?.stop();
    scene = undefined;
    fx.close();
    fx = make();
  }
  function start(theme: ThemeId) {
    if (scene) stop();
    scene = theme === 'dungeon' ? dungeon(make) : garden(make);
    elapsed = 0;
    last = ctx.currentTime;
    timer = window.setInterval(() => {
      if (!scene || paused || ctx.state !== 'running') return;
      const dt = ctx.currentTime - last;
      last = ctx.currentTime;
      elapsed += dt;
      slit?.frequency.setTargetAtTime(740 + 75 * Math.sin(elapsed * .93) + 32 * Math.sin(elapsed * 1.7), last, .28);
      flow[1]?.frequency.setTargetAtTime(850 + 110 * Math.sin(elapsed * 1.3) + 60 * Math.sin(elapsed * 3.1), last, .2);
      drip();
      scene.tick(elapsed, dt);
    }, 48);
  }
  return {
    start, stop, draft, water,
    volume(v: number) { volume = v; gain(); },
    pause(v: boolean) {
      paused = v;
      if (v) { draft(0, 0); water(null); }
      last = ctx.currentTime;
      gain();
    },
    fire(v: number) { if (scene && 'fire' in scene) scene.fire(v); },
    night(v: number) { if (scene && 'night' in scene) scene.night(v); },
    step(theme: ThemeId, running: boolean) {
      if (!paused) step(fx, theme === 'dungeon', running);
    },
    creature(...args: Parameters<Sound['creature']>) {
      if (!paused && scene) creature(fx, 'fire' in scene, ...args);
    },
    play(id: Parameters<Sound['play']>[0]) {
      // Lõi dừng môi trường ngay sau khi gọi nhạc thắng.
      if (id === 'win') {
        const music = make();
        effect(music, id);
        music.retire(2.9);
      } else if (id !== 'torchOut' || !scene || !('fire' in scene)) {
        effect(fx, id);
      }
    },
  };
}

export function createSound(): Sound {
  let ctx: AudioContext | undefined;
  let audio: ReturnType<typeof mixer> | undefined;
  let volume = .7;
  return {
    unlock() {
      if (typeof AudioContext === 'undefined') return;
      try {
        ctx ??= new AudioContext();
        audio ??= mixer(ctx);
        audio.volume(volume);
        if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
      } catch { /* Trình duyệt chặn âm thanh. */ }
    },
    setVolume(v) { volume = v; audio?.volume(v); },
    setFire: v => audio?.fire(v),
    setDraft: (level, pan) => audio?.draft(level, pan),
    setWater: at => audio?.water(at),
    setNight: v => audio?.night(v),
    setPaused: v => audio?.pause(v),
    startAmbience: theme => audio?.start(theme),
    stopAmbience: () => audio?.stop(),
    footstep: (theme, running) => audio?.step(theme, running),
    play: effect => audio?.play(effect),
    creature: (...args) => audio?.creature(...args),
  };
}
