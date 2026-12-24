import * as THREE from 'three';
import type { ToolKind } from '../../levels';
import { propParts } from '../models';
import { mesh } from './parts';
import { ropeCoil } from './well';

/** Rìu từ mô hình tải sẵn; null nếu chưa có. */
function axeModel(tone: number) {
  const parts = propParts('axe');
  if (!parts.length) return null;
  const g = new THREE.Group();
  for (const { geometry, material } of parts) {
    const paint = material.clone();
    paint.color.multiplyScalar(tone);
    g.add(mesh(geometry, paint));
  }
  return g;
}

/** Rìu dựng đứng: gốc tọa độ ở chỗ tay nắm, lưỡi hướng về -Z. `tone` làm tối cho góc nhìn thứ nhất. */
function axe(tone: number) {
  const paint = (color: number, more: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(tone), roughness: 0.85, ...more });
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.74, 9), paint(0x8a5c34), 0, 0.2));
  g.add(mesh(new THREE.CylinderGeometry(0.029, 0.029, 0.16, 9), paint(0x3f2a1d), 0, -0.02));
  const outline = new THREE.Shape([[0.05, 0.05], [-0.06, 0.045], [-0.2, 0.12], [-0.235, 0], [-0.2, -0.13], [-0.06, -0.045], [0.05, -0.05]].map(([x, y]) => new THREE.Vector2(x, y)));
  const head = new THREE.ExtrudeGeometry(outline, { depth: 0.034, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.01, bevelSegments: 1 });
  // Mài mỏng dần về phía lưỡi.
  const p = head.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, (p.getZ(i) - 0.017) * Math.min(1, Math.max(0.12, (p.getX(i) + 0.24) / 0.17)));
  head.computeVertexNormals();
  head.rotateY(-Math.PI / 2);
  g.add(mesh(head, paint(0xa9b0b6, { metalness: 0.55, roughness: 0.35, emissive: 0x39424a, emissiveIntensity: 0.35 * tone }), 0, 0.5));
  return g;
}

const TOOL_MODELS: Record<ToolKind, (tone: number) => THREE.Group> = { axe: (tone) => axeModel(tone) ?? axe(tone), rope: ropeCoil };

export const createTool = (kind: ToolKind, tone = 1) => TOOL_MODELS[kind](tone);
