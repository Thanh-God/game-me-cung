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
  function gain() {
    master.gain.setTargetAtTime(paused ? 0 : volume, ctx.currentTime, .015);
  }
  function stop() {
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
      scene.tick(elapsed, dt);
    }, 48);
  }
  return {
    start, stop,
    volume(v: number) { volume = v; gain(); },
    pause(v: boolean) { paused = v; last = ctx.currentTime; gain(); },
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
    setNight: v => audio?.night(v),
    setPaused: v => audio?.pause(v),
    startAmbience: theme => audio?.start(theme),
    stopAmbience: () => audio?.stop(),
    footstep: (theme, running) => audio?.step(theme, running),
    play: effect => audio?.play(effect),
    creature: (...args) => audio?.creature(...args),
  };
}
