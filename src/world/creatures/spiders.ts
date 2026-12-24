import * as THREE from 'three';
import { CELL } from '../../config';
import { DX, DY } from '../../maze/generate';
import type { Rng } from '../../maze/rng';
import type { WallFace } from '../MazeMesh';
import { SEE, type Animal, type Surroundings } from './Creatures';
import type { Spider } from './models';

const wiggle = (spider: Spider, amount: number, phase: number) =>
  spider.legs.forEach((l, i) => {
    l.rotation.y = Math.sin(phase + i * Math.PI) * 0.22 * amount;
    l.position.y = Math.max(0, Math.cos(phase + i * Math.PI)) * 0.02 * amount;
  });

/** Nhện bò trên mặt tường; có người tới gần thì vọt lên cao. */
export class WallSpider implements Animal {
  /** Vị trí trên tường: ngang và cao. */
  private side: number;
  private height: number;
  private goal: [number, number];
  private wait: number;
  private scared = 0;
  private readonly basis = new THREE.Matrix4();
  private readonly forward = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly normal: THREE.Vector3;
  private angle = 0;

  constructor(private readonly spider: Spider, private readonly face: WallFace, private readonly rng: Rng, private readonly ceiling: number) {
    this.side = (rng() - 0.5) * 2.4;
    this.height = 0.6 + rng() * 1.8;
    this.goal = [this.side, this.height];
    this.wait = rng() * 6;
    this.normal = new THREE.Vector3(-DX[face.dir], 0, -DY[face.dir]);
  }

  update({ dt, player, cry }: Surroundings) {
    const { face, rng, normal } = this;
    const { group } = this.spider;
    // Người chơi ở phía bên kia tường thì không tính.
    const front = (player.x - face.x) * normal.x + (player.z - face.z) * normal.z;
    const distance = Math.hypot(player.x - face.x, player.z - face.z);
    group.visible = front > 0 && distance < SEE;
    this.scared -= dt;
    if (front > 0 && distance < 2.9 && this.scared <= 0) {
      this.scared = 6;
      this.wait = 0;
      this.goal = [this.side > 0 ? 1.35 : -1.35, this.ceiling - 0.3];
      cry('spider', face);
    }
    const dx = this.goal[0] - this.side;
    const dy = this.goal[1] - this.height;
    const left = Math.hypot(dx, dy);
    const speed = this.scared > 3 ? 2.6 : 0.45;
    if (left < 0.02) {
      this.wait -= dt;
      if (this.wait <= 0 && this.scared <= 0) {
        this.goal = [(rng() - 0.5) * 2.6, 0.4 + rng() * (this.ceiling - 0.9)];
        this.wait = 1 + rng() * 6;
      }
    } else {
      const move = Math.min(left, speed * dt);
      this.side += (dx / left) * move;
      this.height += (dy / left) * move;
      this.angle = Math.atan2(dx, dy);
    }
    if (!group.visible) return;
    wiggle(this.spider, left < 0.02 ? 0 : 1, (this.side + this.height) * 34);
    // Trục ngang của tường.
    this.right.set(-normal.z, 0, normal.x);
    this.forward.copy(this.right).multiplyScalar(-Math.sin(this.angle)).setY(-Math.cos(this.angle));
    group.position.set(face.x, this.height, face.z).addScaledVector(this.right, this.side).addScaledVector(normal, 0.015);
    this.basis.makeBasis(new THREE.Vector3().crossVectors(normal, this.forward), normal, this.forward);
    group.quaternion.setFromRotationMatrix(this.basis);
  }
}

/** Nhện rình trên trần, thả tơ rơi xuống ngang tầm mắt khi có người đi ngang. */
export class DropSpider implements Animal {
  readonly thread: THREE.Mesh;
  private drop = 0;
  private speed = 0;
  private state: 'wait' | 'fall' | 'hang' | 'climb' = 'wait';
  private timer = 0;

  constructor(private readonly spider: Spider, readonly x: number, readonly z: number, private readonly ceiling: number) {
    this.thread = new THREE.Mesh(
      new THREE.CylinderGeometry(0.004, 0.004, 1, 4).translate(0, -0.5, 0),
      new THREE.MeshBasicMaterial({ color: 0x8d8a92, transparent: true, opacity: 0.55 }));
    this.thread.position.set(x, ceiling, z);
    spider.group.rotation.order = 'YXZ';
  }

  update({ dt, time, player, prey, cry }: Surroundings) {
    const { group } = this.spider;
    const distance = Math.hypot(player.x - this.x, player.z - this.z);
    const sameCell = Math.round(this.x / CELL) === Math.round(prey.x / CELL) && Math.round(this.z / CELL) === Math.round(prey.z / CELL);
    const rest = this.ceiling - 1.75;
    this.timer -= dt;
    if (this.state === 'wait' && this.timer <= 0 && sameCell && distance < 2.6) {
      this.state = 'fall';
      this.speed = 0;
      cry('spiderDrop', this);
    } else if (this.state === 'fall') {
      this.speed += 14 * dt;
      this.drop += this.speed * dt;
      if (this.drop >= rest) {
        this.state = 'hang';
        this.timer = 4;
      }
    } else if (this.state === 'hang') {
      // Nhún như lò xo quanh điểm dừng.
      this.speed += (-60 * (this.drop - rest) - 5 * this.speed) * dt;
      this.drop += this.speed * dt;
      if (this.timer <= 0 && distance > 3) this.state = 'climb';
    } else if (this.state === 'climb') {
      this.drop -= 0.7 * dt;
      if (this.drop <= 0) {
        this.drop = 0;
        this.state = 'wait';
        this.timer = 15;
      }
    }
    group.visible = distance < SEE;
    this.thread.visible = group.visible && this.drop > 0.05;
    this.thread.scale.y = Math.max(0.01, this.drop);
    group.position.set(this.x, this.ceiling - 0.02 - this.drop, this.z);
    const hanging = this.drop > 0.05;
    // Trên trần thì bụng áp trần; khi treo tơ thì chúc đầu xuống.
    group.rotation.set(hanging ? -Math.PI / 2 : Math.PI, hanging ? Math.atan2(player.x - this.x, player.z - this.z) + Math.sin(time * 1.4) * 0.3 : this.x, 0);
    wiggle(this.spider, hanging ? 0.9 : 0.1, time * (this.state === 'hang' ? 5 : 16));
  }
}

/** Mạng nhện ở góc trần, gộp thành một lần vẽ. */
export function cobwebs(faces: WallFace[], ceiling: number, rng: Rng) {
  const points: number[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  for (const f of faces) {
    const s = rng() < 0.5 ? -1 : 1;
    const size = 0.6 + rng() * 0.5;
    // Gốc ở góc giữa hai tường và trần; mạng căng chéo ra ngoài.
    const at = (ray: number, r: number, out: THREE.Vector3) => {
      const t = (ray / 5) * (Math.PI / 2);
      const along = 1.6 - Math.cos(t) * r * size;
      const depth = 0.03 + Math.sin(t) * Math.cos(t) * r * size * 0.7;
      return out.set(
        f.x - DX[f.dir] * depth + DY[f.dir] * along * s,
        ceiling - 0.02 - Math.sin(t) * r * size,
        f.z - DY[f.dir] * depth + DX[f.dir] * along * s);
    };
    for (let ray = 0; ray <= 5; ray++) {
      points.push(...at(ray, 0, a).toArray(), ...at(ray, 1, b).toArray());
      if (ray === 5) continue;
      for (let ring = 1; ring <= 5; ring++) {
        const r = ring / 5.4;
        points.push(...at(ray, r, a).toArray(), ...at(ray + 0.5, r * 0.9, b).toArray());
        points.push(...b.toArray(), ...at(ray + 1, r, a).toArray());
      }
    }
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  const webs = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x8a8790, transparent: true, opacity: 0.5 }));
  webs.frustumCulled = false;
  return webs;
}
