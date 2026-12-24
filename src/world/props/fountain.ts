import * as THREE from 'three';
import { surfaces } from '../textures';
import { mesh } from './parts';

/** Nửa bề rộng vùng chặn bước chân quanh bể nước. */
export const FOUNTAIN_RADIUS = 1;
const POOL = 0.4;
const BOWL = 1.2;
const TOP = 1.62;
const DROPS = 44;
const G = 5;

const turned = (profile: [number, number][], sides = 28) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides);

/** Vệt nước dọc, lặp lại được theo cả hai chiều. */
let shared: THREE.DataTexture | null = null;
function streaks() {
  if (shared) return shared;
  const w = 64, h = 64;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = (x / w) * Math.PI * 2, b = (y / h) * Math.PI * 2;
      const v = 0.5 + 0.28 * Math.sin(a * 9 + Math.sin(b) * 0.8) + 0.22 * Math.sin(a * 17 + Math.sin(b * 2 + a * 3) * 1.4);
      data.set([255, 255, 255, 40 + Math.max(0, Math.min(1, v)) * 190], (y * w + x) * 4);
    }
  }
  const map = new THREE.DataTexture(data, w, h);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  // Dùng chung cho mọi ván, như các ảnh bề mặt khác.
  return shared = map;
}

/** Đài phun nước hai tầng giữa phòng trống trong vườn. */
export class Fountain {
  readonly group = new THREE.Group();
  private time = 0;
  private readonly pool: THREE.Mesh<THREE.RingGeometry>;
  private readonly sheet: THREE.DataTexture;
  private readonly drops: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();

  constructor(x: number, z: number) {
    this.group.position.set(x, 0, z);
    const stone = new THREE.MeshStandardMaterial({ ...surfaces.rock(), color: 0xd8d2c2, roughness: 0.85, side: THREE.DoubleSide });
    const water = new THREE.MeshStandardMaterial({ color: 0x3f8fa3, roughness: 0.12, metalness: 0.15, transparent: true, opacity: 0.86 });
    const solid = (g: THREE.BufferGeometry, y = 0) => {
      const o = mesh(g, stone, 0, y);
      o.receiveShadow = true;
      this.group.add(o);
    };
    // Bể tám cạnh, chân đế, chậu trên và chóp.
    solid(turned([[1, 0], [1, 0.08], [0.94, 0.12], [0.92, 0.4], [1, 0.44], [1, 0.52], [0.84, 0.52], [0.82, 0.12], [0, 0.12]], 8));
    solid(turned([[0.3, 0.1], [0.28, 0.42], [0.15, 0.54], [0.12, 0.8], [0.18, 0.98], [0.42, 1.1], [0.5, 1.22], [0.45, 1.23], [0.36, 1.14], [0, 1.1]]));
    solid(turned([[0.12, 1.1], [0.07, 1.26], [0.1, 1.4], [0.13, 1.48], [0.05, 1.56], [0.03, TOP], [0, TOP]], 14));

    this.pool = new THREE.Mesh(new THREE.RingGeometry(0.02, 0.86, 32, 9).rotateX(-Math.PI / 2), water);
    this.pool.position.y = POOL;
    this.pool.receiveShadow = true;
    const small = new THREE.Mesh(new THREE.CircleGeometry(0.44, 26).rotateX(-Math.PI / 2), water);
    small.position.y = BOWL;
    this.sheet = streaks();
    // Màn nước tràn quanh miệng chậu trên.
    const fall = new THREE.Mesh(
      turned([[0.62, POOL], [0.6, 0.7], [0.56, 0.98], [0.5, 1.21]], 32),
      new THREE.MeshStandardMaterial({ color: 0xcfeaf0, map: this.sheet, roughness: 0.25, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
    this.drops = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.017), new THREE.MeshStandardMaterial({ color: 0xe4f6fa, roughness: 0.15 }), DROPS);
    this.drops.frustumCulled = false;
    this.group.add(this.pool, small, fall, this.drops);
    this.update(0);
  }

  update(dt: number) {
    this.time += dt;
    const t = this.time;
    this.sheet.offset.y = (t * 0.9) % 1;
    // Sóng tròn lan ra từ chỗ màn nước rơi xuống.
    const { position } = this.pool.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), z = position.getZ(i);
      const r = Math.hypot(x, z);
      position.setY(i, Math.sin(Math.abs(r - 0.62) * 34 - t * 7) * 0.007 + Math.sin(x * 9 + t * 2.1) * Math.sin(z * 8 - t * 1.7) * 0.005);
    }
    position.needsUpdate = true;
    this.pool.geometry.computeVertexNormals();
    // Tia nước vọt lên từ chóp rồi rơi vào chậu trên.
    for (let i = 0; i < DROPS; i++) {
      const life = (t * 1.05 + i * 0.618) % 1;
      const angle = i * 2.4;
      const out = (0.16 + (i % 5) * 0.045) * life;
      const up = 1.75 + (i % 3) * 0.12;
      const y = TOP + up * life - 0.5 * G * life * life;
      this.m.makeScale(1, 1.8 - life, 1).setPosition(Math.cos(angle) * out, Math.max(BOWL, y), Math.sin(angle) * out);
      this.drops.setMatrixAt(i, this.m);
    }
    this.drops.instanceMatrix.needsUpdate = true;
  }
}
