import * as THREE from 'three';
import { PLAYER } from '../config';
import type { MazeCollider } from '../maze/collision';
import { explorerModel } from '../world/models';
import { BlockBody } from './BlockBody';
import type { Body } from './Body';
import { Explorer } from './Explorer';

/** Di chuyển, va chạm và hướng của người chơi; hình dáng do `body` lo. */
export class Player {
  readonly position = new THREE.Vector3();
  readonly body: Body;
  /** Hướng thân người; model nhìn về -Z khi bằng 0. */
  heading = 0;
  speed = 0;
  /** Quãng đường đã đi, dùng cho nhịp bước. */
  travelled = 0;
  /** Tiến độ nhát chém 0..1; 1 là đang nghỉ. */
  swing = 1;
  private readonly velocity = new THREE.Vector2();

  constructor(private readonly collider: MazeCollider) {
    const model = explorerModel();
    this.body = model ? new Explorer(model.scene, model.clips) : new BlockBody();
  }

  /** Đứng khựng lại, ví dụ khi vừa leo giếng sang mê cung khác. */
  stop() {
    this.velocity.set(0, 0);
    this.speed = 0;
  }

  /** `yaw` là hướng nhìn của camera; `turnToCamera` cho góc nhìn thứ nhất. */
  update(dt: number, move: { x: number; y: number }, running: boolean, yaw: number, turnToCamera: boolean, load = 1) {
    const top = (running ? PLAYER.runSpeed : PLAYER.walkSpeed) * load;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    const wantX = (move.x * cos - move.y * sin) * top;
    const wantZ = (-move.x * sin - move.y * cos) * top;
    const k = 1 - Math.exp(-dt * 12);
    this.velocity.x += (wantX - this.velocity.x) * k;
    this.velocity.y += (wantZ - this.velocity.y) * k;

    const { x, z } = this.position;
    this.collider.move(this.position, this.velocity.x * dt, this.velocity.y * dt, PLAYER.radius);
    const moved = Math.hypot(this.position.x - x, this.position.z - z);
    this.speed = dt > 0 ? moved / dt : 0;
    this.travelled += moved;

    let target = this.heading;
    if (turnToCamera) target = yaw;
    else if (move.x || move.y) target = Math.atan2(-wantX, -wantZ);
    const diff = Math.atan2(Math.sin(target - this.heading), Math.cos(target - this.heading));
    this.heading += diff * (turnToCamera ? 1 : 1 - Math.exp(-dt * 11));
    this.animate(dt);
  }

  get model() { return this.body.root; }

  private animate(dt: number) {
    this.model.position.copy(this.position);
    this.model.rotation.y = this.heading;
    this.body.animate(dt, this);
  }
}
