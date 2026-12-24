import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { PLAYER } from '../config';
import { chopAngle, type Body, type Motion } from './Body';

/** Quãng đường (m) đi được trong một vòng động tác, tức hai bước chân. */
const GAITS = { walk: 1.7, jog: 2.8, sprint: 3.8 };
type Gait = keyof typeof GAITS;

type Pose = { bone: THREE.Object3D; q: THREE.Quaternion }[];

/** Người thợ săn từ mô hình có khung xương; hai tay cầm đồ được chỉnh riêng khỏi động tác chân. */
export class Explorer implements Body {
  readonly root = new THREE.Group();
  readonly hand = new THREE.Group();
  readonly offhand = new THREE.Group();
  private readonly mixer: THREE.AnimationMixer;
  private readonly idle: THREE.AnimationAction;
  private readonly gaits: Record<Gait, THREE.AnimationAction>;
  private readonly holdRight: Pose;
  private readonly holdLeft: Pose;
  private readonly bones: Record<'rightHand' | 'leftHand' | 'leftArm', THREE.Object3D>;
  private pace = 0;
  private grip = 0;
  private clock = 0;
  /** Vị trí trong vòng bước 0..1 và quãng đường ở khung hình trước. */
  private phase = 0;
  private last = 0;
  private readonly q = new THREE.Quaternion();
  private readonly turn = new THREE.Quaternion();

  constructor(source: THREE.Group, clips: Map<string, THREE.AnimationClip>) {
    const figure = clone(source);
    // Mô hình gốc nhìn về +Z.
    figure.rotation.y = Math.PI;
    figure.traverse((o) => {
      if (!(o instanceof THREE.SkinnedMesh)) return;
      o.castShadow = true;
      // Khung bao tính theo tư thế nghỉ nên có thể bị cắt nhầm.
      o.frustumCulled = false;
      // Vật liệu riêng để dọn màn cũ không đụng tới bản gốc.
      o.material = (o.material as THREE.Material).clone();
    });
    this.root.add(figure);
    const bone = (name: string) => figure.getObjectByName(name)!;
    this.bones = { rightHand: bone('hand_r'), leftHand: bone('hand_l'), leftArm: bone('upperarm_l') };

    this.mixer = new THREE.AnimationMixer(figure);
    const play = (name: string) => {
      const action = this.mixer.clipAction(clips.get(name)!);
      action.play();
      action.paused = true;
      action.setEffectiveWeight(name === 'idle' ? 1 : 0);
      return action;
    };
    this.idle = play('idle');
    this.gaits = { walk: play('walk'), jog: play('jog'), sprint: play('sprint') };
    const pose = (name: string): Pose => clips.get(name)!.tracks.map((t) => ({
      bone: bone(t.name.slice(0, t.name.lastIndexOf('.'))), q: new THREE.Quaternion().fromArray(t.values),
    }));
    this.holdRight = pose('holdRight');
    this.holdLeft = pose('holdLeft');

    for (const [holder, parent] of [[this.hand, this.bones.rightHand], [this.offhand, this.bones.leftHand]] as const) {
      // Giữa lòng bàn tay.
      holder.position.set(0, 0.085, 0.03);
      parent.add(holder);
    }
  }

  animate(dt: number, { travelled, speed, swing }: Motion) {
    this.clock += dt;
    const ease = 1 - Math.exp(-dt * 10);
    this.pace += (speed - this.pace) * ease;
    const { walkSpeed, runSpeed } = PLAYER;
    const moving = Math.min(1, this.pace / 1.2);
    const jog = THREE.MathUtils.smoothstep(this.pace, 1.4, walkSpeed * 0.8);
    const sprint = THREE.MathUtils.smoothstep(this.pace, walkSpeed * 1.05, runSpeed * 0.95);
    this.idle.time = this.clock % this.idle.getClip().duration;
    this.idle.setEffectiveWeight(1 - moving);
    const weights: Record<Gait, number> = { walk: 1 - jog, jog: jog * (1 - sprint), sprint: jog * sprint };
    // Mọi dáng đi chung một nhịp để chân không rối khi chuyển từ đi sang chạy.
    const stride = GAITS.walk * weights.walk + GAITS.jog * weights.jog + GAITS.sprint * weights.sprint;
    this.phase = (this.phase + (travelled - this.last) / stride) % 1;
    this.last = travelled;
    for (const id of Object.keys(GAITS) as Gait[]) {
      const action = this.gaits[id];
      action.time = this.phase * action.getClip().duration;
      action.setEffectiveWeight(weights[id] * moving);
    }
    this.mixer.update(0);

    // Tay phải luôn cầm đèn; tay trái chỉ giơ lên khi mang đồ.
    this.grip += ((this.offhand.children.length ? 1 : 0) - this.grip) * ease;
    for (const { bone, q } of this.holdRight) bone.quaternion.slerp(q, 0.88);
    for (const { bone, q } of this.holdLeft) bone.quaternion.slerp(q, 0.9 * this.grip);
    this.root.updateWorldMatrix(true, true);
    this.pitch(this.bones.leftArm, chopAngle(swing));
    this.level(this.hand, 0);
    this.level(this.offhand, chopAngle(swing) * 0.9);
  }

  /** Xoay một khớp quanh trục ngang của thân người. */
  private pitch(bone: THREE.Object3D, angle: number) {
    if (!angle) return;
    this.root.getWorldQuaternion(this.q);
    const axis = new THREE.Vector3(1, 0, 0).applyQuaternion(this.q);
    bone.getWorldQuaternion(this.turn).premultiply(this.q.setFromAxisAngle(axis, angle));
    bone.parent!.getWorldQuaternion(this.q).invert();
    bone.quaternion.copy(this.q.multiply(this.turn));
    bone.updateWorldMatrix(false, true);
  }

  /** Giữ đồ cầm trên tay đứng thẳng theo thân người dù cổ tay xoay thế nào. */
  private level(holder: THREE.Object3D, tilt: number) {
    holder.parent!.getWorldQuaternion(this.q).invert();
    this.root.getWorldQuaternion(this.turn);
    holder.quaternion.copy(this.q.multiply(this.turn)).multiply(this.turn.setFromAxisAngle(X, tilt));
  }
}

const X = new THREE.Vector3(1, 0, 0);
