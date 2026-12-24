import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Một bản sao của hình khối dùng chung, đặt tại một chỗ. */
export interface Copy { geometry: THREE.BufferGeometry; material: THREE.Material; matrix: THREE.Matrix4; tint: THREE.Color }

/** Hình khối đã đặt vào chỗ và nhân sẵn màu. */
function baked({ geometry, matrix, tint }: Copy) {
  const solid = geometry.clone().applyMatrix4(matrix);
  const { color } = solid.attributes;
  for (let i = 0; i < color.count; i++) color.setXYZ(i, color.getX(i) * tint.r, color.getY(i) * tint.g, color.getZ(i) * tint.b);
  return solid;
}

/**
 * Gom các bản sao gần nhau thành từng mảng vuông cạnh `size`, để mảng ngoài khung hình
 * hoặc xa hơn `see` mét thì khỏi vẽ. Mảng gần vẽ trước để phần bị che ở mảng xa khỏi phải tô.
 * `fuse` đúc mỗi mảng thành một khối: tốn bộ nhớ hơn nhưng chỉ còn một lượt vẽ, hợp với hình ít mặt.
 */
export function chunked(copies: Copy[], size: number, see: number, fuse = false) {
  const group = new THREE.Group();
  const areas = new Map<string, { x: number; z: number; group: THREE.Group; lots: Map<string, Copy[]> }>();
  for (const copy of copies) {
    const cx = Math.floor(copy.matrix.elements[12] / size);
    const cz = Math.floor(copy.matrix.elements[14] / size);
    let area = areas.get(`${cx},${cz}`);
    if (!area) areas.set(`${cx},${cz}`, area = { x: (cx + 0.5) * size, z: (cz + 0.5) * size, group: new THREE.Group(), lots: new Map() });
    const key = fuse ? copy.material.uuid : `${copy.geometry.uuid}${copy.material.uuid}`;
    const lot = area.lots.get(key);
    if (lot) lot.push(copy);
    else area.lots.set(key, [copy]);
  }
  for (const area of areas.values()) {
    for (const lot of area.lots.values()) {
      if (fuse) {
        const solid = new THREE.Mesh(mergeGeometries(lot.map(baked)), lot[0].material);
        solid.receiveShadow = true;
        area.group.add(solid);
        continue;
      }
      const mesh = new THREE.InstancedMesh(lot[0].geometry, lot[0].material, lot.length);
      lot.forEach((c, i) => {
        mesh.setMatrixAt(i, c.matrix);
        mesh.setColorAt(i, c.tint);
      });
      mesh.receiveShadow = true;
      area.group.add(mesh);
    }
    group.add(area.group);
  }
  const reach = see + size * Math.SQRT1_2;
  return {
    group,
    update(focus: THREE.Vector3) {
      for (const a of areas.values()) {
        const distance = Math.hypot(a.x - focus.x, a.z - focus.z);
        a.group.visible = distance < reach;
        a.group.renderOrder = distance;
      }
    },
  };
}
