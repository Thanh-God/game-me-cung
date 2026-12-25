import * as THREE from 'three';
import type { Pose, Trace } from '../core/Trace';
import { explorerModel } from '../world/models';
import { BlockBody } from './BlockBody';
import type { Body } from './Body';
import { Explorer } from './Explorer';

const OPACITY = 0.55;
/** Vẽ sau mọi khối đá và cây, vốn được xếp thứ tự theo khoảng cách tính bằng mét. */
const LAST = 1e5;
/** Bóng mờ hẳn khi sát người chơi để không che mắt. */
const [HIDDEN_AT, CLEAR_AT] = [0.7, 2.4];

/** Hình mờ chạy lại một lượt cũ; không va chạm, không đổ bóng. */
export class Ghost {
  private readonly body: Body;
  /** `LessDepth`: hai lớp lưới trùng nhau ở bàn tay chỉ được tô một lần. */
  private readonly skin = new THREE.MeshBasicMaterial({ color: 0x4aa8ff, transparent: true, opacity: 0, depthFunc: THREE.LessDepth });
  private travelled = 0;
  private last: Pose | null = null;
  private fade = 1;

  constructor(private readonly trace: Trace, readonly seconds: number) {
    const model = explorerModel();
    this.body = model ? new Explorer(model.scene, model.clips) : new BlockBody();
    // Ghi độ sâu trước để không nhìn thấy tay chân chồng lên nhau qua lớp mờ.
    const depth = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    const meshes: THREE.Mesh[] = [];
    this.body.root.traverse((o) => {
      if (o instanceof THREE.Mesh) meshes.push(o);
      // Nhóm con đặt lại thứ tự vẽ của nhóm cha, nên phải đặt cho từng nhóm.
      else if (o instanceof THREE.Group) o.renderOrder = LAST;
    });
    for (const m of meshes) {
      const mask = m.clone(false);
      if (m instanceof THREE.SkinnedMesh) (mask as THREE.SkinnedMesh).bind(m.skeleton, m.bindMatrix);
      mask.material = depth;
      m.material = this.skin;
      mask.castShadow = m.castShadow = mask.receiveShadow = m.receiveShadow = false;
      mask.renderOrder = 1;
      m.renderOrder = 2;
      m.parent!.add(mask);
    }
  }

  get root() { return this.body.root; }

  /** Bóng đang ở đâu lúc này; null khi đã ra khỏi mê cung hoặc ở mê cung bên kia. */
  spot(seconds: number, below: boolean): Pose | null {
    if (seconds > this.seconds) return null;
    const pose = this.trace.at(seconds);
    return pose.below === below ? pose : null;
  }

  /** `below`: người chơi đang ở hầm dưới giếng. */
  update(dt: number, seconds: number, below: boolean, eye: { x: number; z: number }) {
    const pose = this.trace.at(seconds);
    const done = seconds > this.seconds;
    this.fade = Math.max(0, Math.min(1, this.fade + (done ? -dt : dt) * 2));
    const { root } = this;
    root.visible = pose.below === below && this.fade > 0;
    const step = this.last && this.last.below === pose.below ? Math.hypot(pose.x - this.last.x, pose.z - this.last.z) : 0;
    this.last = pose;
    this.travelled += step;
    if (!root.visible) return;
    root.position.set(pose.x, 0, pose.z);
    root.rotation.y = pose.heading;
    this.skin.opacity = OPACITY * this.fade * THREE.MathUtils.smoothstep(Math.hypot(pose.x - eye.x, pose.z - eye.z), HIDDEN_AT, CLEAR_AT);
    root.visible = this.skin.opacity > 0;
    this.body.animate(dt, { travelled: this.travelled, speed: dt > 0 ? step / dt : 0, swing: 1 });
  }
}
