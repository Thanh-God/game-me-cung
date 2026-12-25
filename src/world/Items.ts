import * as THREE from 'three';
import { CELL } from '../config';
import type { FuelKind, LevelPlan } from '../maze/placement';
import { canvasTexture } from './textures';
import { halo, mesh } from './props/parts';

export type ItemKind = 'key' | 'page' | FuelKind;
export interface Item { kind: ItemKind; cell: number; mesh: THREE.Group; taken: boolean }

const PICKUP_RADIUS = 1.1;

function createKey() {
  const gold = new THREE.MeshStandardMaterial({ color: 0xffc342, metalness: 0.55, roughness: 0.3, emissive: 0xb86a00, emissiveIntensity: 0.55 });
  const g = new THREE.Group();
  g.add(mesh(new THREE.TorusGeometry(0.13, 0.035, 10, 24), gold, 0, 0.24));
  g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.44, 10), gold, 0, -0.1));
  g.add(mesh(new THREE.TorusGeometry(0.04, 0.018, 8, 16).rotateX(Math.PI / 2), gold, 0, 0.09));
  g.add(mesh(new THREE.BoxGeometry(0.14, 0.05, 0.04), gold, 0.08, -0.29));
  g.add(mesh(new THREE.BoxGeometry(0.1, 0.05, 0.04), gold, 0.06, -0.19));
  g.rotation.z = 0.35;
  return g;
}

function createWood() {
  const bark = new THREE.MeshStandardMaterial({ color: 0x7a4b28, roughness: 0.95, emissive: 0xff5a14, emissiveIntensity: 0.16 });
  const rope = new THREE.MeshStandardMaterial({ color: 0xd2b37a, roughness: 1, emissive: 0xff8a30, emissiveIntensity: 0.12 });
  const g = new THREE.Group();
  for (const [x, y] of [[-0.075, -0.05], [0.075, -0.05], [0, 0.08]]) {
    g.add(mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.55, 8).rotateX(Math.PI / 2), bark, x, y));
  }
  for (const z of [-0.14, 0.14]) g.add(mesh(new THREE.TorusGeometry(0.155, 0.016, 6, 18), rope, 0, -0.01, z));
  return g;
}

function createOil() {
  const glass = new THREE.MeshStandardMaterial({ color: 0xff9a2e, roughness: 0.12, metalness: 0.1, emissive: 0xff6a00, emissiveIntensity: 0.7 });
  const cork = new THREE.MeshStandardMaterial({ color: 0x9c7648, roughness: 1 });
  const profile = [[0, -0.2], [0.15, -0.2], [0.18, -0.12], [0.17, 0], [0.07, 0.12], [0.055, 0.24], [0.075, 0.26]];
  const g = new THREE.Group();
  g.add(mesh(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 20), glass));
  g.add(mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.1, 10), cork, 0, 0.29));
  return g;
}

let ink: THREE.Texture | undefined;
const inkTexture = () => (ink ??= canvasTexture(128, (c) => {
  c.fillStyle = '#ead9b0';
  c.fillRect(0, 0, 128, 128);
  c.strokeStyle = '#5a3d25';
  c.lineWidth = 3;
  c.beginPath();
  c.arc(64, 42, 20, 0, Math.PI * 2);
  c.moveTo(64, 12);
  c.lineTo(64, 72);
  for (let i = 0; i < 4; i++) {
    c.moveTo(22, 84 + i * 11);
    for (let x = 22; x <= (i === 3 ? 70 : 106); x += 7) c.lineTo(x, 84 + i * 11 + Math.sin(x * 1.7 + i) * 2);
  }
  c.stroke();
}));

/** Trang giấy hơi cong, hai mặt đều nhìn thấy. */
function createPage() {
  const paper = new THREE.PlaneGeometry(0.42, 0.56, 8, 8);
  const { position } = paper.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i);
    position.setZ(i, x * x * 0.7 + Math.max(0, y - 0.1) ** 2 * 0.9);
  }
  paper.computeVertexNormals();
  const g = new THREE.Group();
  g.add(mesh(paper, new THREE.MeshStandardMaterial({ map: inkTexture(), roughness: 0.95, side: THREE.DoubleSide, emissive: 0xbfa878, emissiveMap: inkTexture(), emissiveIntensity: 0.45 })));
  g.rotation.x = -0.15;
  return g;
}

const MODELS: Record<ItemKind, () => THREE.Group> = { key: createKey, page: createPage, wood: createWood, oil: createOil };
const HALOS: Record<ItemKind, [number, number, number]> = {
  key: [0xffc04a, 1.5, 0.5], page: [0x9cc4ff, 1.5, 0.35], wood: [0xff6a1e, 1.0, 0.32], oil: [0xff8a1e, 1.4, 0.5],
};

export class Items {
  readonly group = new THREE.Group();
  readonly list: Item[] = [];

  /** `page`: ô có trang sổ tay, nếu còn chưa nhặt. */
  constructor(plan: LevelPlan, page: number | null = null) {
    const { maze } = plan;
    const add = (kind: ItemKind, cell: number) => {
      const g = new THREE.Group();
      g.add(MODELS[kind](), halo(...HALOS[kind]));
      g.position.set(maze.x(cell) * CELL, 0.9, maze.y(cell) * CELL);
      this.group.add(g);
      this.list.push({ kind, cell, mesh: g, taken: false });
    };
    plan.keys.forEach((c) => add('key', c));
    plan.fuel.forEach((f) => add(f.kind, f.cell));
    if (page !== null) add('page', page);
  }

  /** Cập nhật chuyển động và trả về các vật phẩm vừa nhặt; `accepts` quyết định có nhặt hay để lại. */
  update(time: number, player: THREE.Vector3, accepts: (kind: ItemKind) => boolean): Item[] {
    const picked: Item[] = [];
    this.list.forEach((item, i) => {
      if (item.taken) return;
      item.mesh.children[0].rotation.y = time * 1.4 + i;
      item.mesh.position.y = 0.9 + Math.sin(time * 2 + i) * 0.07;
      if (Math.hypot(player.x - item.mesh.position.x, player.z - item.mesh.position.z) < PICKUP_RADIUS && accepts(item.kind)) {
        item.taken = true;
        item.mesh.visible = false;
        picked.push(item);
      }
    });
    return picked;
  }
}
