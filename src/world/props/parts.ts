import * as THREE from 'three';
import { glowTexture } from '../textures';

/** Quầng sáng để vật quan trọng còn thấy được trong bóng tối. */
export function halo(color: number, size: number, opacity: number) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color, opacity, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
  }));
  s.scale.setScalar(size);
  return s;
}

export function mesh(g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  return o;
}
