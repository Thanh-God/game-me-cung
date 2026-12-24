import type { Sound } from '../contracts';
import type { ThemeId } from '../config';
import { Layer, samples } from './synth';
import { dungeon, garden } from './ambience';
import { step, effect } from './effects';
import { creature } from './creatures';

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
  function gain() {
    master.gain.setTargetAtTime(paused ? 0 : volume, ctx.currentTime, .015);
  }
  function stop() {
    draft(0, 0);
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
      scene.tick(elapsed, dt);
    }, 48);
  }
  return {
    start, stop, draft,
    volume(v: number) { volume = v; gain(); },
    pause(v: boolean) {
      paused = v;
      if (v) draft(0, 0);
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
    setNight: v => audio?.night(v),
    setPaused: v => audio?.pause(v),
    startAmbience: theme => audio?.start(theme),
    stopAmbience: () => audio?.stop(),
    footstep: (theme, running) => audio?.step(theme, running),
    play: effect => audio?.play(effect),
    creature: (...args) => audio?.creature(...args),
  };
}
