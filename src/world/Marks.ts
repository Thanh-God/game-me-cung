import * as THREE from 'three';
import { canvasTexture } from './textures';

export interface Mark { x: number; z: number; yaw: number }

/** Hết phấn thì dấu cũ nhất tự phai. */
const MAX = 60;
const ERASE_RADIUS = 0.9;

let arrow: THREE.Texture | undefined;
const arrowTexture = () => (arrow ??= canvasTexture(128, (c) => {
  c.strokeStyle = 'white';
  c.lineCap = 'round';
  // Nhiều nét mảnh lệch nhau cho ra vẻ vạch phấn tay.
  for (let i = 0; i < 9; i++) {
    const j = () => (Math.random() - 0.5) * 7;
    c.globalAlpha = 0.35 + Math.random() * 0.35;
    c.lineWidth = 2 + Math.random() * 4;
    c.beginPath();
    c.moveTo(64 + j(), 112 + j());
    c.lineTo(64 + j(), 20 + j());
    c.moveTo(30 + j(), 54 + j());
    c.lineTo(64 + j(), 18 + j());
    c.lineTo(98 + j(), 54 + j());
    c.stroke();
  }
}));

/** Mũi tên phấn người chơi vẽ trên nền để nhớ đường. */
export class Marks {
  readonly list: Mark[] = [];
  readonly mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.85, 0.85).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: arrowTexture(), color: 0xf4f1e6, transparent: true, opacity: 0.8, depthWrite: false }), MAX);

  constructor() {
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
  }

  /** Vẽ dấu mới, hoặc xóa dấu đang ở ngay đó. Trả về true khi vừa vẽ. */
  toggle(mark: Mark) {
    const away = this.list.map((m) => Math.hypot(m.x - mark.x, m.z - mark.z));
    const nearest = Math.min(...away);
    const old = nearest < ERASE_RADIUS ? away.indexOf(nearest) : -1;
    if (old >= 0) this.list.splice(old, 1);
    else if (this.list.push(mark) > MAX) this.list.shift();
    const m = new THREE.Matrix4();
    this.list.forEach(({ x, z, yaw }, i) => this.mesh.setMatrixAt(i, m.makeRotationY(yaw).setPosition(x, 0.03, z)));
    this.mesh.count = this.list.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    return old < 0;
  }
}
