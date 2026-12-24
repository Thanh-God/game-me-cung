import * as THREE from 'three';
import { propParts } from '../models';
import { box } from '../MazeMesh';
import { glowTexture } from '../textures';
import { mesh } from './parts';

const ropeMaterial = () => new THREE.MeshStandardMaterial({ color: 0xd0a868, roughness: 0.95, emissive: 0x5a3c14, emissiveIntensity: 0.25 });
const wood = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.92 });

/** Cuộn dây nằm ngang, tâm ở gốc tọa độ. `tone` làm tối cho góc nhìn thứ nhất. */
export function ropeCoil(tone = 1) {
  const g = new THREE.Group();
  const paint = ropeMaterial();
  paint.color.multiplyScalar(tone);
  paint.emissive.multiplyScalar(tone);
  for (let i = 0; i < 6; i++) {
    const ring = mesh(new THREE.TorusGeometry(0.17 + Math.sin(i * 2.4) * 0.012, 0.021, 7, 26).rotateX(Math.PI / 2), paint, Math.sin(i * 4) * 0.012, i * 0.033 - 0.08, Math.cos(i * 3) * 0.012);
    ring.rotation.set(Math.sin(i * 2) * 0.05, i, Math.cos(i * 5) * 0.05);
    g.add(ring);
  }
  // Vòng buộc ngang và móc sắt ở đầu dây.
  g.add(mesh(new THREE.TorusGeometry(0.09, 0.019, 7, 16), paint, 0.17, 0, 0));
  const iron = new THREE.MeshStandardMaterial({ color: new THREE.Color(0x8d8f94).multiplyScalar(tone), metalness: 0.6, roughness: 0.4 });
  for (let i = 0; i < 3; i++) {
    const claw = mesh(new THREE.TorusGeometry(0.06, 0.012, 6, 12, Math.PI), iron, 0, 0.13, 0);
    claw.rotation.set(Math.PI, (i * Math.PI) / 3, 0, 'YXZ');
    g.add(claw);
  }
  return g;
}

/** Sợi dây buông thẳng xuống từ `top` tới `bottom`. */
function hanging(top: number, bottom: number) {
  const g = new THREE.CylinderGeometry(0.028, 0.028, top - bottom, 7, Math.ceil((top - bottom) * 8));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + Math.sin(p.getY(i) * 2.2) * 0.02);
  return mesh(g, ropeMaterial(), 0, (top + bottom) / 2, 0);
}

/** Giếng đá có mái che và trục quay; dây chỉ hiện sau khi người chơi buộc vào. */
export class Well {
  readonly group = new THREE.Group();
  private readonly rope = new THREE.Group();

  constructor(x: number, z: number, stone: THREE.Material) {
    this.group.position.set(x, 0, z);
    const blocks = 13;
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < blocks; i++) {
        const a = ((i + (row % 2) / 2) / blocks) * Math.PI * 2;
        const wide = 0.4 + Math.sin(i * 7 + row * 3) * 0.015;
        const block = mesh(box(wide, 0.265, 0.3 + Math.sin(i * 3 + row) * 0.02, 1.3), stone, Math.sin(a) * 0.8, 0.14 + row * 0.27, Math.cos(a) * 0.8);
        block.rotation.set(Math.sin(i * 5 + row) * 0.02, a, Math.sin(i * 2 + row * 7) * 0.02);
        block.receiveShadow = true;
        this.group.add(block);
      }
    }
    // Lòng giếng tối dần xuống đáy.
    const shaft = new THREE.CylinderGeometry(0.68, 0.68, 0.8, 26, 4, true);
    const shade: number[] = [];
    for (let i = 0; i < shaft.attributes.position.count; i++) {
      const s = Math.max(0, shaft.attributes.position.getY(i) + 0.1) * 0.3;
      shade.push(s, s * 0.95, s * 0.85);
    }
    shaft.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
    const inside = new THREE.Mesh(shaft, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
    inside.position.y = 0.42;
    const deep = new THREE.Mesh(new THREE.CircleGeometry(0.69, 26).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x020203 }));
    deep.position.y = 0.05;
    this.group.add(inside, deep);

    const [beam, plank, shingle] = [0x5b4029, 0x6e4f33, 0x7c4a34].map(wood);
    for (const s of [-1, 1]) {
      this.group.add(mesh(new THREE.BoxGeometry(0.13, 1.75, 0.13), beam, s * 0.86, 1.5, 0));
      for (let i = 0; i < 5; i++) {
        const slope = mesh(new THREE.BoxGeometry(2.3 - (i % 2) * 0.05, 0.035, 0.24), i % 2 ? shingle : plank, 0, 2.6 - i * 0.115, s * (0.08 + i * 0.165));
        slope.rotation.x = s * 0.62;
        this.group.add(slope);
      }
    }
    this.group.add(mesh(new THREE.BoxGeometry(2.1, 0.1, 0.1), beam, 0, 2.38, 0));
    this.group.add(mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.6, 12).rotateZ(Math.PI / 2), plank, 0, 1.55, 0));
    const iron = new THREE.MeshStandardMaterial({ color: 0x4d4744, metalness: 0.6, roughness: 0.45 });
    this.group.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.24, 7).rotateZ(Math.PI / 2), iron, 1.04, 1.55, 0));
    this.group.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 7), iron, 1.14, 1.42, 0));
    this.group.add(mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.18, 8).rotateZ(Math.PI / 2), plank, 1.21, 1.28, 0));
    for (const { geometry, material } of propParts('bucket')) this.group.add(mesh(geometry, material.clone(), 0.62, 0.81, 0.55));

    for (let i = 0; i < 7; i++) this.rope.add(mesh(new THREE.TorusGeometry(0.095, 0.026, 7, 16).rotateY(Math.PI / 2), ropeMaterial(), -0.17 + i * 0.05, 1.55, 0));
    const line = hanging(1.5, 0.06);
    line.position.z = 0.1;
    this.rope.add(line);
    this.rope.visible = false;
    this.group.add(this.rope);
  }

  update(tied: boolean) { this.rope.visible = tied; }
}

/** Dưới đáy giếng: miệng giếng sáng trên trần, tia sáng rọi xuống và sợi dây để leo lên. */
export class Shaft {
  readonly group = new THREE.Group();
  private readonly beam: THREE.ShaderMaterial;

  constructor(x: number, z: number, height: number, stone: THREE.Material, sky: THREE.Color) {
    this.group.position.set(x, 0, z);
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.62, 26).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: sky, fog: false }));
    mouth.position.y = height - 0.05;
    this.group.add(mouth);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const block = mesh(box(0.4, 0.16, 0.24, 1.3), stone, Math.sin(a) * 0.74, height - 0.06, Math.cos(a) * 0.74);
      block.rotation.y = a;
      this.group.add(block);
    }
    this.beam = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { color: { value: sky }, time: { value: 0 } },
      vertexShader: `varying vec2 at; varying vec3 n; varying vec3 v;
        void main() {
          at = uv;
          vec4 p = modelViewMatrix * vec4(position, 1.0);
          n = normalMatrix * normal; v = p.xyz;
          gl_Position = projectionMatrix * p;
        }`,
      // Mờ dần ở rìa hình nón để không lộ mép.
      fragmentShader: `uniform vec3 color; uniform float time; varying vec2 at; varying vec3 n; varying vec3 v;
        void main() {
          float rim = pow(abs(dot(normalize(n), normalize(v))), 1.6);
          float streak = 0.8 + 0.2 * sin(at.x * 44.0 + sin(time * 0.3) * 2.0) * sin(at.x * 17.0 - time * 0.2);
          gl_FragColor = vec4(color * rim * streak * (0.1 + 0.34 * at.y * at.y), 1.0);
        }`,
    });
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.15, height, 32, 1, true), this.beam);
    cone.position.y = height / 2;
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
      map: glowTexture(), color: sky.clone().multiplyScalar(0.5), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    pool.position.y = 0.03;
    const coil = ropeCoil();
    coil.position.set(0.12, 0.1, 0.08);
    coil.scale.setScalar(0.9);
    this.group.add(cone, pool, hanging(height, 0.05), coil);
  }

  update(dt: number) { this.beam.uniforms.time.value += dt; }
}
