import { createSound } from './audio/Sound';
import type { Sound } from './contracts';
import { Game } from './core/Game';
import { createStorage } from './storage';
import { createUi } from './ui/ui';

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const root = document.querySelector<HTMLElement>('#ui')!;

/** `?mute` tắt hẳn âm thanh, dùng khi chạy thử. */
const silent = (sound: Sound): Sound => ({ ...sound, unlock() {} });

function fail(error: unknown) {
  console.error(error);
  root.textContent = 'Không khởi động được đồ họa 3D. Hãy bật tăng tốc phần cứng (WebGL 2) trong trình duyệt rồi tải lại trang.';
}

try {
  const sound = createSound();
  const muted = new URLSearchParams(location.search).has('mute');
  const game = new Game(canvas, (callbacks) => createUi(root, callbacks), muted ? silent(sound) : sound, createStorage());
  if (import.meta.env.DEV) Object.assign(window, { game });
  game.run().catch(fail);
} catch (error) {
  fail(error);
}
