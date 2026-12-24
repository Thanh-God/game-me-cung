import * as THREE from 'three';
import { glowTexture } from './textures';

const BOX = 14;

/** Bụi hoặc phấn hoa lơ lửng, luôn quấn quanh người chơi. */
export class Motes {
  readonly points: THREE.Points;
  readonly material: THREE.PointsMaterial;
  private readonly base: Float32Array;

  constructor(count: number, color: number, size: number, opacity: number) {
    this.base = Float32Array.from({ length: count * 3 }, () => Math.random() * BOX);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    this.material = new THREE.PointsMaterial({
      map: glowTexture(), color, size, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(g, this.material);
    this.points.frustumCulled = false;
  }

  update(time: number, focus: THREE.Vector3) {
    const p = this.points.geometry.attributes.position as THREE.BufferAttribute;
    const wrap = (v: number, center: number) => center - BOX / 2 + ((((v - center) % BOX) + BOX) % BOX);
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [this.base[i * 3], this.base[i * 3 + 1], this.base[i * 3 + 2]];
      p.setXYZ(i,
        wrap(x + Math.sin(time * 0.3 + i) * 0.5 + time * 0.12, focus.x),
        0.2 + ((y / BOX) * 2.8 + Math.sin(time * 0.5 + i * 2) * 0.2),
        wrap(z + Math.cos(time * 0.25 + i) * 0.5, focus.z));
    }
    p.needsUpdate = true;
  }
}
