import * as THREE from 'three';
import type { SymbolId } from '../../levels';

/** Hình ký hiệu phẳng, rộng chừng 1 đơn vị, mặt trước hướng về +Z. */
export function symbolGeometry(id: SymbolId) {
  const shape = new THREE.Shape();
  if (id === 'moon') {
    shape.absarc(0, 0, 0.45, 0.7, Math.PI * 2 - 0.7, false);
    shape.absarc(0.24, 0, 0.31, Math.PI * 2 - 1.2, 1.2, true);
  } else if (id === 'wave') {
    const top: THREE.Vector2[] = [];
    for (let i = 0; i <= 24; i++) top.push(new THREE.Vector2(-0.48 + i * 0.04, Math.sin((i / 24) * Math.PI * 4) * 0.13));
    // Ba dải sóng xếp chồng.
    return new THREE.ShapeGeometry([0.24, 0, -0.24].map((y) => new THREE.Shape([
      ...top.map((p) => new THREE.Vector2(p.x, p.y + y + 0.055)), ...[...top].reverse().map((p) => new THREE.Vector2(p.x, p.y + y - 0.055)),
    ])));
  } else {
    const [points, inner] = id === 'star' ? [5, 0.2] : [12, 0.31];
    for (let i = 0; i < points * 2; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / points;
      const r = i % 2 ? inner : 0.48;
      if (i) shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      else shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    if (id === 'sun') shape.holes.push(new THREE.Path().absarc(0, 0, 0.17, 0, Math.PI * 2, true));
  }
  return new THREE.ShapeGeometry(shape, 20);
}

/** Ký hiệu khắc: mờ khi chưa gạt, sáng rực khi cần đã xuống. */
export class Carving {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private light = 0;

  constructor(id: SymbolId, size: number) {
    this.mesh = new THREE.Mesh(symbolGeometry(id), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    this.mesh.scale.setScalar(size);
    this.update(0, false);
  }

  update(dt: number, lit: boolean) {
    this.light += ((lit ? 1 : 0) - this.light) * (1 - Math.exp(-dt * 6));
    this.mesh.material.color.setRGB(0.32 + this.light * 1.1, 0.6 + this.light * 0.2, 0.68 - this.light * 0.45);
  }
}
