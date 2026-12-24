import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { limb, lump, sculpt } from './sculpt';

/** Mọi con vật nhìn về -Z. Mỗi bộ phận chuyển động là một mesh, phần còn lại gộp chung. */
type Triple = [number, number, number];

function part(g: THREE.BufferGeometry, color: number, at: Triple, scale: Triple = [1, 1, 1], turn: Triple = [0, 0, 0]) {
  g.applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...scale)));
  g.deleteAttribute('uv');
  const c = new THREE.Color(color);
  const colors = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

const ball = (color: number, at: Triple, size: Triple, turn?: Triple) => part(new THREE.SphereGeometry(1, 12, 9), color, at, size, turn);
const cone = (color: number, at: Triple, r: number, h: number, turn?: Triple, scale?: Triple) => part(new THREE.ConeGeometry(r, h, 9), color, at, scale, turn);
const rod = (color: number, a: Triple, b: Triple, r0: number, r1 = r0) => {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...b);
  const g = new THREE.CylinderGeometry(r1, r0, from.distanceTo(to), 7);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()));
  return part(g, color, from.add(to).multiplyScalar(0.5).toArray());
};
/** Hình phẳng nằm ngang: x sang phải, y của hình là hướng tới trước. */
const flat = (color: number, points: [number, number][], y = 0) =>
  part(new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, z)))), color, [0, y, 0], [1, 1, 1], [-Math.PI / 2, 0, 0]);
/** Một chiếc lông dài từ `from`, hướng `angle` (0 = sang phải, dương = về trước). */
const feather = (color: number, from: [number, number], angle: number, length: number, width: number, y: number) => {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const at = (l: number, w: number): [number, number] => [from[0] + c * l * length - s * w * width, from[1] + s * l * length + c * w * width];
  return flat(color, [at(0, -0.3), at(0.35, -0.5), at(0.85, -0.4), at(1, 0), at(0.85, 0.35), at(0.35, 0.5), at(0, 0.3)], y);
};
const both = <T>(make: (side: number) => T) => [-1, 1].map(make);

export interface Paint { skin: THREE.Material; eyes: THREE.MeshBasicMaterial }

export const createPaint = (eyeColor: number): Paint => ({
  skin: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }),
  eyes: new THREE.MeshBasicMaterial({ color: eyeColor }),
});

/** Hình khối nặn một lần rồi dùng chung cho cả bầy. */
const shapes = new Map<string, THREE.BufferGeometry>();
function solid(material: THREE.Material, key: string, make: () => THREE.BufferGeometry[]) {
  let geometry = shapes.get(key);
  if (!geometry) shapes.set(key, geometry = mergeGeometries(make()));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  return mesh;
}

function eyes(paint: Paint, x: number, y: number, z: number, r: number) {
  const mesh = solid(paint.eyes, `eyes ${x} ${y} ${z} ${r}`, () => both((s) => ball(0xffffff, [s * x, y, z], [r, r, r])));
  mesh.castShadow = false;
  return mesh;
}

export interface Beast { group: THREE.Group; legs: THREE.Mesh[]; tail?: THREE.Mesh }

function beast(parts: THREE.Object3D[], legs: THREE.Mesh[], tail?: THREE.Mesh): Beast {
  const group = new THREE.Group();
  group.add(...parts, ...legs);
  if (tail) group.add(tail);
  return { group, legs, tail };
}

/** Hai cặp chân chéo nhau, đung đưa ngược pha quanh hông; `make` nặn một chân có gốc ở hông. */
const legPairs = (paint: Paint, key: string, hip: number, make: (side: number, back: boolean) => THREE.BufferGeometry) => both((s) => {
  const mesh = solid(paint.skin, `${key} ${s}`, () => [make(-s, false), make(s, true)]);
  mesh.position.y = hip;
  return mesh;
});

export function rat(paint: Paint, fur: number): Beast {
  const pink = 0x9a6258;
  const body = solid(paint.skin, `rat ${fur}`, () => [
    sculpt([
      lump(fur, [0, 0.09, 0.075], [0.07, 0.075, 0.115]),
      lump(fur, [0, 0.085, -0.03], [0.053, 0.058, 0.1]),
      lump(fur, [0, 0.1, -0.125], [0.042, 0.043, 0.06]),
      limb(fur, [0, 0.094, -0.15], [0, 0.082, -0.215], 0.03, 0.013),
      lump(pink, [0, 0.082, -0.23], [0.011, 0.01, 0.01]),
    ], 0.015, 0.04),
    ...both((s) => ball(pink, [s * 0.038, 0.142, -0.1], [0.024, 0.027, 0.007], [-0.35, -s * 0.5, 0])),
    // Râu.
    ...both((s) => [0, 1, 2].map((i) => rod(0x8a7f76, [s * 0.012, 0.084, -0.205], [s * 0.065, 0.075 + i * 0.016, -0.215 + i * 0.012], 0.0013, 0.0006))).flat(),
  ]);
  const tail = solid(paint.skin, 'rat tail', () => [sculpt([
    limb(pink, [0, 0, 0], [0.03, -0.035, 0.12], 0.014, 0.011),
    limb(pink, [0.03, -0.035, 0.12], [-0.02, -0.055, 0.25], 0.011, 0.008),
    limb(pink, [-0.02, -0.055, 0.25], [0.03, -0.058, 0.38], 0.008, 0.005),
  ], 0.009, 0.01)]);
  tail.position.set(0, 0.075, 0.17);
  const legs = legPairs(paint, `rat leg ${fur}`, 0.055, (s, back) => sculpt(back ? [
    lump(fur, [s * 0.05, 0.005, 0.11], [0.022, 0.036, 0.04]),
    limb(pink, [s * 0.052, -0.03, 0.125], [s * 0.054, -0.047, 0.085], 0.009, 0.008),
  ] : [
    limb(fur, [s * 0.036, 0.01, -0.065], [s * 0.04, -0.03, -0.07], 0.016, 0.009),
    limb(pink, [s * 0.04, -0.035, -0.07], [s * 0.041, -0.048, -0.095], 0.008, 0.007),
  ], 0.011, 0.015));
  return beast([body, eyes(paint, 0.031, 0.114, -0.152, 0.0095)], legs, tail);
}

export function rabbit(paint: Paint, fur: number): Beast {
  const inner = 0xd8a59a;
  const white = 0xf4efe6;
  const body = solid(paint.skin, `rabbit ${fur}`, () => [
    sculpt([
      lump(fur, [0, 0.165, 0.09], [0.105, 0.125, 0.145]),
      lump(fur, [0, 0.16, -0.05], [0.08, 0.09, 0.11]),
      lump(white, [0, 0.14, -0.12], [0.05, 0.06, 0.045]),
      lump(fur, [0, 0.275, -0.15], [0.062, 0.066, 0.078]),
      lump(white, [0, 0.25, -0.205], [0.034, 0.03, 0.032]),
      lump(white, [0, 0.19, 0.245], [0.042, 0.045, 0.04]),
      ...both((s) => limb(fur, [s * 0.026, 0.32, -0.125], [s * 0.058, 0.47, -0.085], 0.021, 0.017)),
    ], 0.02, 0.05),
    ball(0x6a3a38, [0, 0.262, -0.238], [0.011, 0.008, 0.007]),
    ...both((s) => ball(inner, [s * 0.044, 0.405, -0.121], [0.012, 0.06, 0.006], [0.26, 0, -s * 0.21])),
  ]);
  const legs = legPairs(paint, `rabbit leg ${fur}`, 0.1, (s, back) => sculpt(back ? [
    lump(fur, [s * 0.082, 0.015, 0.12], [0.04, 0.07, 0.075]),
    limb(fur, [s * 0.082, -0.075, 0.16], [s * 0.084, -0.08, 0.02], 0.022, 0.02),
  ] : [
    limb(fur, [s * 0.045, 0.02, -0.09], [s * 0.045, -0.075, -0.1], 0.027, 0.017),
    lump(white, [s * 0.045, -0.083, -0.115], [0.018, 0.015, 0.027]),
  ], 0.014, 0.03));
  return beast([body, eyes(paint, 0.055, 0.29, -0.178, 0.0125)], legs);
}

export function fox(paint: Paint): Beast {
  const coat = 0xb8551f;
  const dark = 0x2a1c18;
  const cream = 0xeee2d2;
  const body = solid(paint.skin, 'fox', () => [
    sculpt([
      lump(coat, [0, 0.365, 0.16], [0.095, 0.11, 0.15]),
      lump(coat, [0, 0.36, -0.06], [0.1, 0.125, 0.17]),
      lump(cream, [0, 0.325, -0.19], [0.066, 0.095, 0.07]),
      limb(coat, [0, 0.41, -0.17], [0, 0.49, -0.27], 0.075, 0.06),
      lump(coat, [0, 0.51, -0.31], [0.078, 0.066, 0.08]),
      ...both((s) => lump(cream, [s * 0.047, 0.483, -0.335], [0.034, 0.03, 0.05])),
      limb(coat, [0, 0.497, -0.36], [0, 0.476, -0.47], 0.036, 0.018),
      limb(cream, [0, 0.472, -0.37], [0, 0.462, -0.45], 0.026, 0.014),
    ], 0.022, 0.055),
    ball(dark, [0, 0.482, -0.488], [0.014, 0.012, 0.012]),
    ...both((s) => cone(coat, [s * 0.052, 0.607, -0.285], 0.036, 0.115, [0.1, 0, -s * 0.18], [1, 1, 0.5])),
    ...both((s) => cone(dark, [s * 0.052, 0.601, -0.297], 0.024, 0.085, [0.1, 0, -s * 0.18], [1, 1, 0.5])),
    ...both((s) => cone(dark, [s * 0.0565, 0.652, -0.281], 0.013, 0.04, [0.1, 0, -s * 0.18], [1, 1, 0.6])),
  ]);
  const tail = solid(paint.skin, 'fox tail', () => [sculpt([
    limb(coat, [0, 0, 0], [0, -0.05, 0.12], 0.028, 0.05),
    lump(coat, [0, -0.085, 0.21], [0.062, 0.062, 0.14], [0.35, 0, 0]),
    lump(cream, [0, -0.145, 0.36], [0.036, 0.036, 0.075], [0.35, 0, 0]),
  ], 0.018, 0.05)]);
  tail.position.set(0, 0.39, 0.28);
  const legs = legPairs(paint, 'fox leg', 0.32, (s, back) => sculpt(back ? [
    lump(coat, [s * 0.062, 0, 0.2], [0.045, 0.09, 0.07]),
    limb(coat, [s * 0.064, -0.05, 0.215], [s * 0.066, -0.15, 0.265], 0.034, 0.021),
    limb(dark, [s * 0.066, -0.15, 0.265], [s * 0.066, -0.295, 0.235], 0.021, 0.017),
    lump(dark, [s * 0.066, -0.302, 0.215], [0.022, 0.018, 0.036]),
  ] : [
    limb(coat, [s * 0.058, 0.02, -0.13], [s * 0.06, -0.12, -0.12], 0.045, 0.024),
    limb(dark, [s * 0.06, -0.13, -0.12], [s * 0.06, -0.295, -0.125], 0.022, 0.017),
    lump(dark, [s * 0.06, -0.302, -0.145], [0.022, 0.018, 0.036]),
  ], 0.016, 0.035));
  return beast([body, eyes(paint, 0.043, 0.522, -0.373, 0.012)], legs, tail);
}

export interface Flyer { group: THREE.Group; head: THREE.Object3D; wings: [THREE.Mesh, THREE.Mesh]; /** Cánh thu ngắn còn bao nhiêu phần khi khép. */ tucked: number; /** Góc chúc xuống của cánh khép. */ droop: number }

function flyer(body: THREE.Mesh, head: THREE.Object3D, wing: () => THREE.Mesh, shoulder: Triple, tucked: number, droop = 0.15): Flyer {
  const wings = [1, -1].map((s) => {
    const mesh = wing();
    mesh.scale.x = s;
    mesh.position.set(shoulder[0] * s, shoulder[1], shoulder[2]);
    return mesh;
  }) as [THREE.Mesh, THREE.Mesh];
  const group = new THREE.Group();
  group.add(body, head, ...wings);
  return { group, head, wings, tucked, droop };
}

/** `fold` 1 = khép sát thân, 0 = dang rộng; `flap` là góc vỗ. */
export function poseWings({ wings, tucked, droop }: Flyer, fold: number, flap: number) {
  wings.forEach((w, i) => {
    const s = i ? -1 : 1;
    w.scale.set(s * (1 - (1 - tucked) * fold), 1, 1 - 0.55 * fold);
    // Khép lại thì cánh dựng đứng, áp vào sườn, mép sau chúc xuống.
    w.rotation.set(fold * 1.3, -s * fold * 1.45, s * (flap * (1 - fold) - fold * droop), 'YZX');
  });
}

export function bat(paint: Paint): Flyer {
  const fur = 0x43302b;
  const skin = 0x5e3c38;
  const bone = 0x2f211f;
  const body = solid(paint.skin, 'bat', () => [sculpt([
    lump(fur, [0, 0, 0.0], [0.045, 0.043, 0.06]),
    lump(fur, [0, -0.004, 0.06], [0.03, 0.028, 0.045]),
    lump(0x6b4c40, [0, -0.018, -0.03], [0.032, 0.028, 0.034]),
  ], 0.014, 0.03), ...both((s) => rod(bone, [s * 0.014, 0, 0.09], [s * 0.017, 0, 0.135], 0.004, 0.002))]);
  const head = new THREE.Group();
  head.add(solid(paint.skin, 'bat head', () => [
    sculpt([lump(fur, [0, 0, 0], [0.038, 0.036, 0.038]), lump(skin, [0, -0.01, -0.036], [0.017, 0.013, 0.014])], 0.009, 0.02),
    ...both((s) => cone(fur, [s * 0.026, 0.05, 0.004], 0.021, 0.07, [0, 0, -s * 0.3], [1, 1, 0.45])),
    ...both((s) => cone(skin, [s * 0.0255, 0.046, -0.004], 0.014, 0.05, [0, 0, -s * 0.3], [1, 1, 0.4])),
  ]), eyes(paint, 0.018, 0.009, -0.033, 0.006));
  head.position.set(0, 0.015, -0.085);
  // Màng cánh căng giữa các ngón xương xòe ra từ cổ tay.
  const wrist: Triple = [0.17, 0.004, -0.13];
  const tips: Triple[] = [[0.45, 0.004, -0.02], [0.34, 0.004, 0.12], [0.2, 0.004, 0.17]];
  const wing = () => solid(paint.skin, 'bat wing', () => [
    flat(skin, [[0, 0.05], [0.08, 0.07], [0.17, 0.13], [0.32, 0.095], [0.45, 0.02], [0.375, -0.035], [0.34, -0.12], [0.26, -0.105], [0.2, -0.17], [0.13, -0.11], [0.06, -0.125], [0, -0.09]]),
    rod(bone, [0, 0.004, -0.05], wrist, 0.009, 0.006),
    ...tips.map((t) => rod(bone, wrist, t, 0.005, 0.002)),
    rod(bone, wrist, [0.18, 0.004, -0.165], 0.004, 0.001),
  ]);
  return flyer(body, head, wing, [0.03, 0.01, -0.03], 0.4);
}

/** Cánh chim: lông phủ xếp mái ngói phía trước, lông dài xòe phía sau. */
function plumage(dark: number, light: number, span: number, chord: number) {
  const parts: THREE.BufferGeometry[] = [];
  const count = 11;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const angle = -Math.PI / 2 + t ** 1.6 * 1.45;
    parts.push(feather(i % 2 ? dark : light, [t * span * 0.62, chord * 0.12], angle, chord * (0.85 + t * 0.85), chord * 0.27, i * 0.0012));
  }
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    parts.push(feather(i % 2 ? light : dark, [t * span * 0.56, chord * 0.3], -Math.PI / 2 + t * 1.1, chord * 0.55, chord * 0.26, 0.016 + i * 0.0012));
  }
  parts.push(rod(dark, [0, 0.012, -chord * 0.28], [span * 0.36, 0.012, -chord * 0.48], 0.022, 0.016), rod(dark, [span * 0.36, 0.012, -chord * 0.48], [span * 0.66, 0.01, -chord * 0.26], 0.016, 0.006));
  return parts;
}

export function crow(paint: Paint): Flyer {
  const black = 0x14151b;
  const sheen = 0x262c42;
  const horn = 0x2f2c2a;
  const body = solid(paint.skin, 'crow', () => [
    sculpt([
      lump(black, [0, 0.175, 0.01], [0.068, 0.074, 0.12], [0.35, 0, 0]),
      lump(sheen, [0, 0.19, -0.06], [0.056, 0.064, 0.065]),
      limb(black, [0, 0.215, -0.08], [0, 0.262, -0.118], 0.046, 0.036),
      lump(black, [0, 0.135, 0.12], [0.036, 0.024, 0.06], [0.3, 0, 0]),
    ], 0.014, 0.045),
    ...[-2, -1, 0, 1, 2].map((i) => part(new THREE.SphereGeometry(1, 8, 6), i % 2 ? sheen : black, [i * 0.016, 0.1 - Math.abs(i) * 0.002, 0.215], [0.015, 0.004, 0.085], [0.3, i * 0.09, 0])),
    ...both((s) => rod(horn, [s * 0.03, 0.12, 0.01], [s * 0.033, 0.012, -0.005], 0.009, 0.006)),
    ...both((s) => [-0.5, 0, 0.5, Math.PI].map((a) => rod(horn, [s * 0.033, 0.008, -0.005], [s * 0.033 + Math.sin(a) * 0.035, 0.003, -0.005 - Math.cos(a) * 0.04], 0.006, 0.002))).flat(),
  ]);
  const head = new THREE.Group();
  head.add(solid(paint.skin, 'crow head', () => [
    sculpt([lump(black, [0, 0, 0], [0.047, 0.045, 0.053]), limb(black, [0, 0, -0.03], [0, -0.006, -0.06], 0.028, 0.018)], 0.011, 0.03),
    cone(horn, [0, -0.008, -0.1], 0.019, 0.095, [-Math.PI / 2 - 0.08, 0, 0], [1, 1, 1.15]),
  ]), eyes(paint, 0.037, 0.012, -0.032, 0.008));
  head.position.set(0, 0.275, -0.125);
  return flyer(body, head, () => solid(paint.skin, 'crow wing', () => plumage(black, sheen, 0.5, 0.17)), [0.055, 0.205, -0.03], 0.62);
}

export function owl(paint: Paint): Flyer {
  const brown = 0x6b4a2d;
  const deep = 0x4a321e;
  const pale = 0xd6c09a;
  const body = solid(paint.skin, 'owl', () => [
    sculpt([
      lump(brown, [0, 0.22, 0.015], [0.108, 0.165, 0.1]),
      lump(pale, [0, 0.2, -0.045], [0.075, 0.13, 0.06]),
      lump(deep, [0, 0.07, 0.085], [0.055, 0.03, 0.08], [0.85, 0, 0]),
      ...both((s) => lump(pale, [s * 0.05, 0.06, -0.03], [0.034, 0.045, 0.036])),
    ], 0.018, 0.05),
    // Vằn trên ngực.
    ...[0, 1, 2, 3].flatMap((r) => [-1, 0, 1].map((c) => ball(deep, [(c + (r % 2) * 0.5 - 0.25) * 0.04, 0.12 + r * 0.045, -0.103 + Math.abs(r - 1.6) * 0.008 + Math.abs(c) * 0.008], [0.009, 0.013, 0.006]))),
    ...both((s) => [-0.5, 0, 0.5].map((a) => rod(0x8a6a35, [s * 0.05, 0.02, -0.05], [s * 0.05 + Math.sin(a) * 0.04, 0.005, -0.05 - Math.cos(a) * 0.045], 0.01, 0.004))).flat(),
  ]);
  const head = new THREE.Group();
  const face = eyes(paint, 0.044, 0.012, -0.089, 0.025);
  head.add(solid(paint.skin, 'owl head', () => [
    sculpt([
      lump(brown, [0, 0, 0], [0.112, 0.096, 0.092]),
      ...both((s) => lump(pale, [s * 0.044, 0.006, -0.065], [0.048, 0.052, 0.03])),
      ...both((s) => limb(brown, [s * 0.06, 0.06, -0.03], [s * 0.092, 0.135, -0.02], 0.028, 0.008)),
      limb(brown, [0, 0.06, -0.075], [0, 0.0, -0.088], 0.017, 0.009),
    ], 0.014, 0.022),
    ...both((s) => ball(0x080604, [s * 0.044, 0.012, -0.108], [0.013, 0.015, 0.008])),
    cone(0x2c241c, [0, -0.026, -0.098], 0.014, 0.046, [Math.PI + 0.25, 0, 0]),
  ]), face);
  head.position.set(0, 0.42, -0.01);
  return flyer(body, head, () => solid(paint.skin, 'owl wing', () => plumage(brown, 0x8a6843, 0.6, 0.24)), [0.1, 0.33, -0.02], 0.45, 1.05);
}

export function butterfly(paint: Paint, color: number): Flyer {
  const rim = 0x1d1412;
  const body = solid(paint.skin, 'butterfly', () => [
    ball(rim, [0, 0, 0], [0.007, 0.007, 0.045]), ball(rim, [0, 0.002, -0.045], [0.009, 0.009, 0.01]),
    ...both((s) => rod(rim, [s * 0.003, 0.004, -0.05], [s * 0.022, 0.018, -0.09], 0.0014, 0.001)),
  ]);
  const wing = () => solid(paint.skin, `butterfly wing ${color}`, () => {
    const fore: [number, number][] = [[0, 0.012], [0.03, 0.06], [0.075, 0.093], [0.118, 0.095], [0.122, 0.065], [0.105, 0.025], [0.06, 0.0]];
    const hind: [number, number][] = [[0, 0.004], [0.055, 0.002], [0.088, -0.02], [0.085, -0.055], [0.055, -0.085], [0.03, -0.075], [0.012, -0.035]];
    const inner = (points: [number, number][], cx: number, cy: number) => points.map(([x, y]): [number, number] => [cx + (x - cx) * 0.76, cy + (y - cy) * 0.76]);
    return [
      flat(rim, fore), flat(rim, hind, -0.001),
      ...[0.0015, -0.0025].flatMap((y) => [flat(color, inner(fore, 0.055, 0.045), y), flat(color, inner(hind, 0.045, -0.03), y)]),
      ...[[0.108, 0.083], [0.112, 0.062], [0.076, -0.05]].map(([x, z]) => ball(0xfff4dc, [x, 0.001, -z], [0.005, 0.0025, 0.005])),
    ];
  });
  const made = flyer(body, new THREE.Group(), wing, [0.004, 0, 0], 1);
  made.wings.forEach((w) => { w.castShadow = false; });
  return made;
}

export interface Spider { group: THREE.Group; legs: THREE.Mesh[] }

/** Lưng hướng +Y, bụng áp vào mặt phẳng y = 0. */
export function spider(paint: Paint): Spider {
  const dark = 0x241b19;
  const band = 0x7a3f22;
  const body = solid(paint.skin, 'spider', () => [
    sculpt([
      lump(dark, [0, 0.08, 0.1], [0.073, 0.062, 0.092]),
      lump(band, [0, 0.128, 0.085], [0.016, 0.018, 0.05]),
      ...[0, 1].flatMap((i) => both((s) => lump(band, [s * 0.036, 0.122 - i * 0.012, 0.09 + i * 0.045], [0.014, 0.014, 0.014]))),
      lump(dark, [0, 0.062, -0.035], [0.047, 0.036, 0.055]),
      ...both((s) => limb(band, [s * 0.016, 0.055, -0.08], [s * 0.015, 0.03, -0.1], 0.013, 0.008)),
    ], 0.016, 0.022),
    ...both((s) => cone(0x0c0807, [s * 0.013, 0.014, -0.106], 0.006, 0.03, [Math.PI, 0, 0])),
    ...both((s) => rod(dark, [s * 0.03, 0.05, -0.08], [s * 0.04, 0.035, -0.135], 0.008, 0.005)),
  ]);
  const legs = [0, 1].map((set) => solid(paint.skin, `spider legs ${set}`, () => {
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) {
      for (const s of [-1, 1]) {
        if ((i + (s > 0 ? 1 : 0)) % 2 !== set) continue;
        const a = -0.95 + i * 0.6;
        const at = (r: number, y: number): Triple => [s * Math.cos(a) * r, y, -0.03 + Math.sin(a) * r];
        parts.push(
          rod(dark, at(0.03, 0.06), at(0.13, 0.155), 0.013, 0.01), ball(band, at(0.13, 0.155), [0.012, 0.012, 0.012]),
          rod(band, at(0.13, 0.155), at(0.225, 0.075), 0.01, 0.007), rod(dark, at(0.225, 0.075), at(0.3, 0), 0.007, 0.002));
      }
    }
    return parts;
  }));
  const group = new THREE.Group();
  group.add(body, ...legs, eyes(paint, 0.015, 0.078, -0.083, 0.0075), eyes(paint, 0.03, 0.073, -0.075, 0.005));
  return { group, legs };
}
