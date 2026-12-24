import * as THREE from 'three';
import { PLAYER } from '../config';
import { chopAngle, type Body, type Motion } from './Body';

const STRIDE = 1.9;

function limb(radius: number, length: number, material: THREE.Material) {
  const pivot = new THREE.Group();
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length - radius * 2, 4, 10), material);
  m.position.y = -length / 2;
  m.castShadow = true;
  pivot.add(m);
  return pivot;
}

/** Nhà thám hiểm dựng từ các khối đơn giản, cao khoảng 1.75 m; dùng khi không tải được mô hình. */
export class BlockBody implements Body {
  readonly root = new THREE.Group();
  readonly hand = new THREE.Group();
  readonly offhand = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly legs: THREE.Group[];
  private readonly shins: THREE.Group[] = [];
  private readonly arms: THREE.Group[];
  private readonly forearms: THREE.Group[] = [];

  constructor() {
    const cloth = new THREE.MeshStandardMaterial({ color: 0x9c3f2c, roughness: 0.95 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x4a3b30, roughness: 0.9 });
    const leather = new THREE.MeshStandardMaterial({ color: 0x7b5230, roughness: 0.8 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xd9a07a, roughness: 0.8 });
    const hair = new THREE.MeshStandardMaterial({ color: 0x33231b, roughness: 0.9 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.4, metalness: 0.6 });
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = this.body) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };

    add(new THREE.CapsuleGeometry(0.19, 0.3, 6, 14), cloth, 0, 1.17, 0).scale.set(1.1, 1, 0.78);
    add(new THREE.CylinderGeometry(0.2, 0.28, 0.32, 14, 1, true), cloth, 0, 0.83, 0).scale.z = 0.8;
    add(new THREE.CylinderGeometry(0.212, 0.218, 0.075, 14), leather, 0, 0.97, 0).scale.z = 0.82;
    add(new THREE.BoxGeometry(0.08, 0.07, 0.03), brass, 0, 0.97, -0.175);
    add(new THREE.TorusGeometry(0.12, 0.05, 8, 16).rotateX(Math.PI / 2), dark, 0, 1.44, 0);
    add(new THREE.SphereGeometry(0.135, 18, 14), skin, 0, 1.6, -0.01).scale.set(0.95, 1.08, 1);
    add(new THREE.SphereGeometry(0.15, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), hair, 0, 1.625, 0.018);
    add(new THREE.BoxGeometry(0.035, 0.04, 0.04), skin, 0, 1.585, -0.145);
    for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.017, 8, 6), hair, s * 0.05, 1.62, -0.132);
    // Ba lô và chăn cuộn, phần người chơi nhìn thấy nhiều nhất ở góc nhìn thứ ba.
    add(new THREE.BoxGeometry(0.3, 0.36, 0.15), leather, 0, 1.2, 0.22);
    add(new THREE.BoxGeometry(0.31, 0.12, 0.17), dark, 0, 1.33, 0.22);
    add(new THREE.BoxGeometry(0.06, 0.05, 0.03), brass, 0, 1.25, 0.31);
    add(new THREE.CapsuleGeometry(0.065, 0.3, 4, 10).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6d7f5a, roughness: 1 }), 0, 1.45, 0.22);

    this.legs = [-1, 1].map((s) => {
      const thigh = limb(0.085, 0.42, dark);
      thigh.position.set(s * 0.1, 0.84, 0);
      const shin = limb(0.075, 0.42, leather);
      shin.position.y = -0.37;
      add(new THREE.CapsuleGeometry(0.065, 0.12, 4, 8).rotateX(Math.PI / 2), leather, 0, -0.41, -0.05, shin);
      thigh.add(shin);
      this.shins.push(shin);
      this.root.add(thigh);
      return thigh;
    });
    this.arms = [-1, 1].map((s) => {
      const upper = limb(0.06, 0.32, cloth);
      upper.position.set(s * 0.26, 1.36, 0);
      const fore = limb(0.05, 0.3, skin);
      fore.position.y = -0.27;
      fore.rotation.x = s > 0 ? 1.25 : 0.35;
      upper.add(fore);
      this.forearms.push(fore);
      if (s > 0) {
        this.hand.position.y = -0.28;
        // Triệt tiêu góc cánh tay để đuốc đứng thẳng.
        this.hand.rotation.x = -1.95;
        fore.add(this.hand);
      } else {
        this.offhand.position.y = -0.28;
        this.offhand.rotation.x = -1.75;
        fore.add(this.offhand);
      }
      this.body.add(upper);
      return upper;
    });
    this.root.add(this.body);
  }

  animate(dt: number, { travelled, speed, swing }: Motion) {
    const phase = (travelled / STRIDE) * Math.PI * 2 * 0.75;
    const effort = Math.min(1, speed / PLAYER.walkSpeed);
    const run = THREE.MathUtils.clamp((speed - PLAYER.walkSpeed) / (PLAYER.runSpeed - PLAYER.walkSpeed), 0, 1);
    const ease = 1 - Math.exp(-dt * 14);
    const to = (o: THREE.Object3D, v: number) => { o.rotation.x += (v - o.rotation.x) * ease; };
    [0, Math.PI].forEach((offset, i) => {
      const s = Math.sin(phase + offset);
      to(this.legs[i], s * (0.5 + run * 0.3) * effort);
      to(this.shins[i], -Math.max(0, Math.cos(phase + offset)) * (0.7 + run * 0.6) * effort);
      if (i === 1) to(this.arms[1], 0.7 + s * 0.05 * effort);
      else if (!this.offhand.children.length) to(this.arms[i], -s * (0.5 + run * 0.4) * effort);
      else this.arms[0].rotation.x = 0.5 + s * 0.05 * effort + chopAngle(swing);
    });
    to(this.forearms[0], this.offhand.children.length ? 1.25 : 0.35);
    this.body.rotation.x = -0.05 * effort - 0.13 * run;
    this.body.position.y = Math.abs(Math.cos(phase)) * 0.035 * effort;
  }
}
