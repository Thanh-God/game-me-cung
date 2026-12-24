import * as THREE from 'three';
import { singleFlame } from '../world/flames';

export type HeldLight = 'torch' | 'lantern';

interface Style { power: number; range: number; color: number; flicker: number; flame: number; viewFlame: number; viewHeight: number }
const STYLES: Record<HeldLight, Style> = {
  torch: { power: 21, range: 17, color: 0xffa766, flicker: 1, flame: 0.42, viewFlame: 0.13, viewHeight: -0.17 },
  lantern: { power: 15, range: 14, color: 0xffbd78, flicker: 0.25, flame: 0.13, viewFlame: 0.06, viewHeight: -0.045 },
};

/** `tone` làm tối màu cho mô hình ở góc nhìn thứ nhất, vì nó nằm sát đèn. */
const matte = (color: number, tone: number) =>
  new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(tone), roughness: 0.9 });

function torchMesh(tone: number) {
  const group = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.02, 0.46, 10), matte(0x7a5030, tone));
  stick.position.y = 0.08;
  const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.034, 0.13, 10), matte(0x3a2a1f, tone));
  wrap.position.y = 0.32;
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.041, 0.008, 6, 14).rotateX(Math.PI / 2), matte(0xb08a4a, tone));
  band.position.y = 0.27;
  const flame = singleFlame(0.42);
  flame.position.y = 0.36;
  group.add(stick, wrap, band, flame);
  return { group, flame };
}

/** Đèn lồng treo dưới bàn tay. */
function lanternMesh(tone: number) {
  const group = new THREE.Group();
  const metal = matte(0x8a6a38, tone);
  const glass = new THREE.MeshStandardMaterial({
    color: 0xffe2a8, transparent: true, opacity: 0.28, roughness: 0.2, depthWrite: false,
  });
  const part = (g: THREE.BufferGeometry, m: THREE.Material, y: number) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.y = y;
    group.add(mesh);
  };
  part(new THREE.TorusGeometry(0.06, 0.007, 6, 18), metal, -0.055);
  part(new THREE.ConeGeometry(0.085, 0.06, 8), metal, -0.135);
  part(new THREE.CylinderGeometry(0.066, 0.066, 0.15, 8, 1, true), glass, -0.24);
  part(new THREE.CylinderGeometry(0.078, 0.085, 0.035, 8), metal, -0.33);
  for (let i = 0; i < 4; i++) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.16, 5), metal);
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    bar.position.set(Math.cos(a) * 0.07, -0.24, Math.sin(a) * 0.07);
    group.add(bar);
  }
  const flame = singleFlame(0.13);
  flame.position.y = -0.3;
  group.add(flame);
  return { group, flame };
}

/** Bàn tay phải nắm cán đuốc, nhìn từ phía sau. */
export function createHand(tone: number) {
  const hand = new THREE.Group();
  const skin = matte(0xc98f68, tone);
  const part = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    hand.add(mesh);
    return mesh;
  };
  part(new THREE.SphereGeometry(0.05, 16, 12), skin, 0.042, -0.005, 0.012).scale.set(0.72, 1.12, 0.95);
  for (let i = 0; i < 4; i++) {
    part(new THREE.CapsuleGeometry(0.0155, 0.05, 4, 8).rotateZ(Math.PI / 2), skin, 0.004, 0.04 - i * 0.029, -0.036);
    part(new THREE.SphereGeometry(0.0155, 8, 6), skin, -0.031, 0.04 - i * 0.029, -0.022);
  }
  part(new THREE.CapsuleGeometry(0.016, 0.055, 4, 8), skin, 0.008, 0.028, 0.034).rotation.z = 1.05;
  const wrist = part(new THREE.CylinderGeometry(0.033, 0.04, 0.12, 12), skin, 0.075, -0.075, 0.05);
  const sleeve = part(new THREE.CylinderGeometry(0.056, 0.085, 0.46, 14), matte(0x6b4326, tone), 0.2, -0.27, 0.17);
  wrist.rotation.set(-0.55, 0, 0.5);
  sleeve.rotation.set(-0.55, 0, 0.5);
  return hand;
}

/** Đuốc hoặc đèn lồng của người chơi: ánh sáng, ngọn lửa và mô hình ở cả hai góc nhìn. */
export class Torch {
  readonly light: THREE.PointLight;
  /** Gắn vào tay nhân vật. */
  readonly held: ReturnType<typeof torchMesh>;
  /** Gắn vào camera ở góc nhìn thứ nhất. */
  readonly viewModel = new THREE.Group();
  private readonly viewTorch: ReturnType<typeof torchMesh>;
  private readonly style: Style;
  /** Phần sáng hắt lại lên tay và cán đuốc, vì đèn thật nằm phía trước chúng. */
  private readonly bounce: THREE.MeshStandardMaterial[] = [];
  private shown: number;
  /** Gió lùa đang thổi ngọn lửa về phía nào. */
  readonly wind = new THREE.Vector2();

  constructor(kind: HeldLight) {
    this.style = STYLES[kind];
    this.shown = kind === 'torch' ? 1 : 0;
    this.light = new THREE.PointLight(this.style.color, 0, this.style.range, 1.55);
    const build = kind === 'torch' ? torchMesh : lanternMesh;
    this.held = build(1);
    this.viewTorch = build(0.3);
    this.light.shadow.bias = -0.004;
    this.light.shadow.normalBias = 0.04;
    this.light.shadow.camera.near = 0.08;
    this.light.shadow.camera.far = 16;

    this.viewModel.add(this.viewTorch.group, createHand(0.3));
    this.viewModel.scale.setScalar(0.5);
    this.viewModel.traverse((o) => {
      const material = (o as THREE.Mesh).material;
      if (!(material instanceof THREE.MeshStandardMaterial)) return;
      material.emissive.copy(material.color);
      this.bounce.push(material);
    });
  }

  setShadows(on: boolean, size: number) {
    this.light.castShadow = on;
    if (this.light.shadow.mapSize.x !== size) {
      this.light.shadow.mapSize.setScalar(size);
      this.light.shadow.map?.dispose();
      this.light.shadow.map = null;
    }
  }

  update(time: number, dt: number, brightness: number, swing: number) {
    this.shown += (brightness - this.shown) * (1 - Math.exp(-dt * 5));
    const b = this.shown < 0.004 ? 0 : this.shown;
    // Đuốc càng yếu càng chập chờn.
    const wobble = Math.sin(time * 11) * Math.sin(time * 7.3) * 0.6 + Math.sin(time * 23.7) * 0.4;
    const { power, range, flicker, viewHeight } = this.style;
    this.light.intensity = power * b * (1 + wobble * flicker * (0.05 + 0.13 * (1 - b)));
    this.light.distance = 4 + (range - 4) * b;
    // Đèn tắt thì khỏi vẽ lại bóng.
    this.light.shadow.autoUpdate = b > 0;
    for (const { flame } of [this.held, this.viewTorch]) {
      flame.visible = b > 0;
      flame.material.uniforms.time.value = time;
      flame.material.uniforms.lean.value.copy(this.wind).multiplyScalar(0.85 + 0.25 * Math.sin(time * 6.1));
      flame.material.uniforms.size.value = (flame === this.viewTorch.flame ? this.style.viewFlame : this.style.flame) * (0.35 + 0.65 * b);
      flame.material.uniforms.power.value = (flame === this.viewTorch.flame ? 0.45 : 1) * (0.5 + 0.5 * b);
    }
    for (const material of this.bounce) material.emissiveIntensity = 0.55 * b;
    // Cửa sổ hẹp thì đưa tay vào gần giữa để không bị cắt mất.
    const camera = this.viewModel.parent;
    const x = camera instanceof THREE.PerspectiveCamera ? Math.min(0.18, 0.13 * camera.aspect) : 0.18;
    this.viewModel.position.set(x + Math.sin(swing) * 0.006, viewHeight + Math.abs(Math.cos(swing)) * 0.007, -0.3);
    this.viewModel.rotation.set(-0.12, 0, -0.1);
  }
}
