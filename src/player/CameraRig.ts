import * as THREE from 'three';
import { CAMERA, PLAYER, type ViewMode } from '../config';
import type { MazeCollider } from '../maze/collision';

const MAX_PITCH = 1.25;
const PAD = 0.22;

export class CameraRig {
  yaw = 0;
  pitch = 0;
  view: ViewMode = 'third';
  /** 0 = góc nhìn thứ nhất, 1 = góc nhìn thứ ba; chuyển mượt khi bấm V. */
  private blend = 1;
  private distance = 0;
  /** Giảm chuyển động: không lắc đầu, không rung, không đổi tầm nhìn khi chạy. */
  calm = false;
  private trauma = 0;
  private readonly pivot = new THREE.Vector3();
  private readonly back = new THREE.Vector3();

  constructor(
    readonly camera: THREE.PerspectiveCamera,
    private readonly collider: MazeCollider,
    private readonly ceiling: number,
  ) {
    camera.rotation.order = 'YXZ';
  }

  setView(view: ViewMode, instant = false) {
    this.view = view;
    if (instant) this.blend = view === 'third' ? 1 : 0;
  }

  look(dx: number, dy: number) {
    this.yaw -= dx;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy, -MAX_PITCH, MAX_PITCH);
  }

  /** Thân người chỉ hiện khi camera đủ xa để không nhìn vào bên trong. */
  get bodyVisible() { return this.distance > 0.75; }
  get firstPerson() { return this.view === 'first' && this.blend < 0.05; }

  /** Rung nhẹ khi có va chạm mạnh, 0..1. */
  shake(amount: number) { this.trauma = Math.max(this.trauma, amount); }

  update(dt: number, player: THREE.Vector3, bob: number, running: boolean) {
    if (this.calm) bob = this.trauma = 0;
    this.trauma = Math.max(0, this.trauma - dt * 2.6);
    // Mở rộng tầm nhìn một chút khi chạy để có cảm giác tốc độ.
    const fov = running && !this.calm ? CAMERA.runFov : CAMERA.fov;
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov += (fov - this.camera.fov) * (1 - Math.exp(-dt * 6));
      this.camera.updateProjectionMatrix();
    }

    const goal = this.view === 'third' ? 1 : 0;
    this.blend += THREE.MathUtils.clamp(goal - this.blend, -dt * 4, dt * 4);
    const t = this.blend * this.blend * (3 - 2 * this.blend);

    this.pivot.set(player.x, PLAYER.eyeHeight + t * 0.2 + bob * (1 - t), player.z);
    // Ở góc thứ ba, camera đặt cao hơn một chút và nhìn hơi chúi xuống.
    const pitch = this.pitch - t * 0.16;
    this.back.set(Math.sin(this.yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(this.yaw) * Math.cos(pitch));

    let want = CAMERA.distance * t;
    if (want > 0.001) {
      const end = { x: this.pivot.x + this.back.x * want, z: this.pivot.z + this.back.z * want };
      let free = want * this.collider.clearFraction(this.pivot, end, PAD);
      if (this.back.y > 0.01) free = Math.min(free, (this.ceiling - 0.2 - this.pivot.y) / this.back.y);
      if (this.back.y < -0.01) free = Math.min(free, (0.2 - this.pivot.y) / this.back.y);
      want = Math.max(0, free);
    }
    // Tiến gần ngay lập tức để không xuyên tường, lùi ra từ từ cho êm.
    this.distance = want < this.distance ? want : this.distance + (want - this.distance) * (1 - Math.exp(-dt * 7));

    this.camera.position.copy(this.pivot).addScaledVector(this.back, this.distance);
    const jolt = this.trauma * this.trauma * 0.045;
    this.camera.rotation.set(
      pitch + Math.sin(this.trauma * 47) * jolt, this.yaw + Math.sin(this.trauma * 61) * jolt, Math.sin(this.trauma * 53) * jolt);
  }
}
