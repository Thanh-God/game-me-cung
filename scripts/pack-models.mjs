// Đóng gói mô hình tải về thành các file nhỏ cho web: src/assets/explorer.glb, props.glb và nature.glb.
// Chạy: node scripts/pack-models.mjs <thư mục có x_props, x_outfits, x_anim, x_nature đã giải nén> [explorer|props|nature]
// Cần Python kèm Pillow để thu nhỏ ảnh. Nguồn và giấy phép ghi ở src/assets/CREDITS.md.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MeshoptSimplifier } from 'meshoptimizer';
import * as THREE from 'three';

const src = path.resolve(process.argv[2]);
const find = (dir, name) => {
  const hit = fs.readdirSync(path.join(src, dir), { recursive: true }).find((f) => path.basename(f) === name);
  if (!hit) throw new Error(`Không thấy ${name} trong ${dir}`);
  return path.join(src, dir, hit);
};
await MeshoptSimplifier.ready;

const ARRAYS = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function read(file) {
  const raw = fs.readFileSync(file);
  if (!file.endsWith('.glb')) {
    const json = JSON.parse(raw);
    return { json, bins: json.buffers.map((b) => fs.readFileSync(path.join(path.dirname(file), decodeURI(b.uri)))) };
  }
  const n = raw.readUInt32LE(12);
  return { json: JSON.parse(raw.subarray(20, 20 + n)), bins: [raw.subarray(28 + n)] };
}

/** Đọc một accessor thành mảng số thực, đã giải chuẩn hóa. */
function values({ json, bins }, index) {
  const a = json.accessors[index];
  const view = json.bufferViews[a.bufferView];
  const Type = ARRAYS[a.componentType];
  const n = SIZES[a.type];
  if (view.byteStride && view.byteStride !== n * Type.BYTES_PER_ELEMENT) throw new Error('Chưa hỗ trợ dữ liệu xen kẽ');
  const bin = bins[view.buffer];
  const from = bin.byteOffset + (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const data = new Type(bin.buffer.slice(from, from + a.count * n * Type.BYTES_PER_ELEMENT));
  const max = a.normalized ? 2 ** (8 * Type.BYTES_PER_ELEMENT) - 1 : 1;
  return Float32Array.from(data, (v) => v / max);
}

/** Hình khối gồm các thuộc tính song song; `sizes` là số thành phần mỗi đỉnh. */
const SIZE = { POSITION: 3, NORMAL: 3, TEXCOORD_0: 2, COLOR_0: 4, JOINTS_0: 4, WEIGHTS_0: 4 };

function primitive(file, p, names) {
  const attrs = {};
  for (const n of names) if (p.attributes[n] !== undefined) attrs[n] = Array.from(values(file, p.attributes[n]));
  return { attrs, index: Array.from(values(file, p.indices)) };
}

function merge(list) {
  const out = { attrs: {}, index: [] };
  let base = 0;
  for (const { attrs, index } of list) {
    for (const n of Object.keys(attrs)) out.attrs[n] = (out.attrs[n] ?? []).concat(attrs[n]);
    out.index = out.index.concat(index.map((i) => i + base));
    base += attrs.POSITION.length / 3;
  }
  return out;
}

/** Giảm số tam giác và bỏ các đỉnh thừa. */
function simplify({ attrs, index }, ratio, rough = false) {
  const target = Math.floor((index.length * ratio) / 3) * 3;
  const [kept] = ratio < 1
    ? rough
      ? MeshoptSimplifier.simplifySloppy(new Uint32Array(index), new Float32Array(attrs.POSITION), 3, null, target, 0.05)
      : MeshoptSimplifier.simplify(new Uint32Array(index), new Float32Array(attrs.POSITION), 3, target, 0.02)
    : [index];
  const remap = new Map();
  const next = Array.from(kept, (i) => {
    if (!remap.has(i)) remap.set(i, remap.size);
    return remap.get(i);
  });
  const out = {};
  for (const [n, data] of Object.entries(attrs)) {
    out[n] = [...remap.keys()].flatMap((i) => data.slice(i * SIZE[n], (i + 1) * SIZE[n]));
  }
  return { attrs: out, index: next };
}

/** Ảnh đã thu nhỏ được giữ trong thư mục tạm để lần đóng gói sau chạy nhanh. */
function webp(file, size, quality, alpha) {
  const out = path.join(os.tmpdir(), `mecung-${path.basename(file, '.png')}-${size}-${quality}-${alpha}.webp`);
  if (fs.existsSync(out)) return fs.readFileSync(out);
  execFileSync('python', ['-I', '-c',
    'import sys;from PIL import Image;i=Image.open(sys.argv[1]);i.convert("RGBA" if sys.argv[5]=="1" else "RGB").resize((int(sys.argv[3]),)*2,Image.LANCZOS).save(sys.argv[2],"WEBP",quality=int(sys.argv[4]),method=6,exact=True)',
    file, out, String(size), String(quality), alpha ? '1' : '0']);
  return fs.readFileSync(out);
}

/** Ghi dần một file .glb. */
class Writer {
  json = {
    asset: { version: '2.0' }, extensionsUsed: ['EXT_texture_webp'], extensionsRequired: ['EXT_texture_webp'],
    scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], textures: [], images: [], accessors: [], bufferViews: [],
  };
  parts = [];
  length = 0;

  view(data) {
    const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    const pad = (4 - (bytes.length % 4)) % 4;
    this.json.bufferViews.push({ buffer: 0, byteOffset: this.length, byteLength: bytes.length });
    this.parts.push(bytes, Buffer.alloc(pad));
    this.length += bytes.length + pad;
    return this.json.bufferViews.length - 1;
  }

  accessor(data, type, more = {}) {
    const componentType = Number(Object.entries(ARRAYS).find(([, T]) => data instanceof T)[0]);
    return this.json.accessors.push({ bufferView: this.view(data), componentType, count: data.length / SIZES[type], type, ...more }) - 1;
  }

  texture(file, size, quality, alpha = false) {
    const image = this.json.images.push({ bufferView: this.view(webp(file, size, quality, alpha)), mimeType: 'image/webp' }) - 1;
    return this.json.textures.push({ extensions: { EXT_texture_webp: { source: image } } }) - 1;
  }

  primitive({ attrs, index }, material) {
    const attributes = {};
    for (const [n, data] of Object.entries(attrs)) {
      const type = `VEC${SIZE[n]}`;
      if (n === 'JOINTS_0') attributes[n] = this.accessor(new Uint8Array(data), type);
      else if (n === 'WEIGHTS_0' || n === 'COLOR_0') attributes[n] = this.accessor(Uint8Array.from(data, (v) => Math.round(v * 255)), type, { normalized: true });
      else if (n === 'POSITION') {
        const axis = (k) => data.filter((_, i) => i % 3 === k);
        const ends = (f) => [0, 1, 2].map((k) => Math.fround(axis(k).reduce((a, b) => f(a, b))));
        attributes[n] = this.accessor(new Float32Array(data), type, { min: ends(Math.min), max: ends(Math.max) });
      } else attributes[n] = this.accessor(new Float32Array(data), type);
    }
    const Index = attrs.POSITION.length / 3 > 65535 ? Uint32Array : Uint16Array;
    return { attributes, indices: this.accessor(new Index(index), 'SCALAR'), material };
  }

  save(file) {
    this.json.buffers = [{ byteLength: this.length }];
    let text = Buffer.from(JSON.stringify(this.json));
    text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, ' ')]);
    const chunk = (size, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(size, 0); b.writeUInt32LE(type, 4); return b; };
    const head = Buffer.alloc(12);
    head.write('glTF');
    head.writeUInt32LE(2, 4);
    head.writeUInt32LE(28 + text.length + this.length, 8);
    fs.writeFileSync(file, Buffer.concat([head, chunk(text.length, 0x4e4f534a), text, chunk(this.length, 0x004e4942), ...this.parts]));
    console.log(path.basename(file), (fs.statSync(file).size / 1024).toFixed(0), 'KB');
  }
}

/** Vị trí và góc xoay toàn cục của các khớp, tính từ tư thế cục bộ. */
function skeleton(json) {
  const parent = [];
  json.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => { parent[c] = i; }));
  const rest = json.nodes.map((n) => ({
    p: new THREE.Vector3(...(n.translation ?? [0, 0, 0])), q: new THREE.Quaternion(...(n.rotation ?? [0, 0, 0, 1])),
  }));
  const globals = (local) => {
    const done = [];
    const at = (i) => done[i] ??= (() => {
      const { p, q } = local[i];
      if (parent[i] === undefined) return { p: p.clone(), q: q.clone() };
      const up = at(parent[i]);
      return { p: p.clone().applyQuaternion(up.q).add(up.p), q: up.q.clone().multiply(q) };
    })();
    return local.map((_, i) => at(i));
  };
  const byName = Object.fromEntries(json.nodes.map((n, i) => [n.name, i]));
  return { parent, rest, globals, bind: globals(rest), byName };
}

const swapSide = (name) => name.replace(/_([lr])$/, (_, s) => (s === 'l' ? '_r' : '_l'));

/** Thu đầu lại cho lọt trong mũ trùm (đo theo số liệu của hai mô hình). */
const HEAD = { from: new THREE.Vector3(0, 1.697, -0.031), to: new THREE.Vector3(0, 1.658, -0.028), scale: 0.79 };

/** Mắt, lông mày và khăn quàng, gắn cứng vào khớp đầu hoặc cổ. */
function face(head, names) {
  const skin = new THREE.BufferGeometry();
  skin.setAttribute('position', new THREE.Float32BufferAttribute(head.attrs.POSITION, 3));
  skin.setIndex(head.index);
  const target = new THREE.Mesh(skin, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const front = (x, y) => new THREE.Raycaster(new THREE.Vector3(x, y, 1), new THREE.Vector3(0, 0, -1)).intersectObject(target)[0]?.point.z ?? 0.05;
  const part = (geometry, joint) => {
    const n = geometry.attributes.position.count;
    return {
      attrs: {
        POSITION: [...geometry.attributes.position.array], NORMAL: [...geometry.attributes.normal.array],
        JOINTS_0: Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : names.indexOf(joint))), WEIGHTS_0: Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : 1)),
      },
      index: [...geometry.index.array],
    };
  };
  const EYE = 1.668;
  const dark = [-1, 1].flatMap((s) => [
    part(new THREE.SphereGeometry(1, 10, 8).scale(0.0095, 0.0115, 0.006).translate(s * 0.028, EYE, front(s * 0.028, EYE)), 'Head'),
    part(new THREE.BoxGeometry(0.032, 0.008, 0.012).rotateZ(s * -0.12).translate(s * 0.029, EYE + 0.026, front(s * 0.029, EYE + 0.026)), 'Head'),
  ]);
  const scarf = [
    part(new THREE.TorusGeometry(0.083, 0.027, 9, 22).rotateX(Math.PI / 2).scale(1, 1.15, 1).rotateX(0.12).translate(0, 1.545, -0.035), 'neck_01'),
    part(new THREE.TorusGeometry(0.076, 0.022, 9, 22).rotateX(Math.PI / 2).rotateX(0.2).translate(0, 1.585, -0.028), 'neck_01'),
  ];
  return { dark: merge(dark), scarf: merge(scarf) };
}

function packExplorer() {
  const ranger = read(find('x_outfits', 'Male_Ranger.gltf'));
  const library = read(find('x_anim', 'UAL1_Standard.glb'));
  const w = new Writer();
  const { json } = ranger;
  const body = skeleton(json);
  const actor = skeleton(library.json);
  const joints = json.skins[0].joints;
  const names = joints.map((j) => json.nodes[j].name);

  // Áo quần: gộp mọi mảnh thành một lưới.
  const wanted = ['POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'];
  const outfit = merge(json.nodes.filter((n) => n.mesh !== undefined).flatMap((n) => {
    const order = json.skins[n.skin].joints.map((j) => joints.indexOf(j));
    return json.meshes[n.mesh].primitives.map((p) => {
      const part = primitive(ranger, p, wanted);
      part.attrs.JOINTS_0 = part.attrs.JOINTS_0.map((j) => order[j]);
      return simplify(part, 0.25);
    });
  }));

  // Đầu: bản miễn phí chỉ có mũ trùm nên mượn đầu của hình mẫu trong gói động tác.
  const modelNode = library.json.nodes.find((n) => n.mesh !== undefined);
  const modelJoints = library.json.skins[modelNode.skin].joints;
  const headJoint = modelJoints.indexOf(actor.byName.Head);
  const neckJoint = modelJoints.indexOf(actor.byName.neck_01);
  const from = actor.bind[actor.byName.Head];
  const to = body.bind[body.byName.Head];
  const turn = to.q.clone().multiply(from.q.clone().invert());
  const v = new THREE.Vector3();
  const heads = library.json.meshes[modelNode.mesh].primitives.map((p) => {
    const part = primitive(library, p, ['POSITION', 'NORMAL', 'JOINTS_0', 'WEIGHTS_0']);
    const { POSITION: pos, NORMAL: nor, JOINTS_0: js, WEIGHTS_0: ws } = part.attrs;
    const onHead = (i) => [0, 1, 2, 3].reduce((s, k) => s + ([headJoint, neckJoint].includes(js[i * 4 + k]) ? ws[i * 4 + k] : 0), 0) > 0.5;
    const index = [];
    for (let i = 0; i < part.index.length; i += 3) {
      const tri = part.index.slice(i, i + 3);
      if (tri.every(onHead)) index.push(...tri);
    }
    for (let i = 0; i < pos.length; i += 3) {
      v.set(pos[i], pos[i + 1], pos[i + 2]).sub(from.p).applyQuaternion(turn).add(to.p)
        .sub(HEAD.from).multiplyScalar(HEAD.scale).add(HEAD.to).toArray(pos, i);
      v.set(nor[i], nor[i + 1], nor[i + 2]).applyQuaternion(turn).toArray(nor, i);
      js.splice(i / 3 * 4, 4, names.indexOf('Head'), 0, 0, 0);
      ws.splice(i / 3 * 4, 4, 1, 0, 0, 0);
    }
    return { attrs: part.attrs, index };
  }).filter((p) => p.index.length);
  const head = simplify(merge(heads), 1);
  const { dark, scarf } = face(head, names);
  console.log('tam giác: áo quần', outfit.index.length / 3, 'đầu', head.index.length / 3);

  const tex = (kind, size, quality) => w.texture(find('x_outfits', `T_Ranger_${kind}.png`), size, quality);
  w.json.materials.push({
    name: 'outfit', doubleSided: true, normalTexture: { index: tex('Normal', 1024, 88) },
    pbrMetallicRoughness: (() => {
      const orm = { index: tex('ORM', 512, 85) };
      return { baseColorTexture: { index: tex('BaseColor', 1024, 88) }, metallicRoughnessTexture: orm };
    })(),
  }, { name: 'skin', pbrMetallicRoughness: { baseColorFactor: [0.62, 0.33, 0.2, 1], metallicFactor: 0, roughnessFactor: 0.75 } },
  { name: 'dark', pbrMetallicRoughness: { baseColorFactor: [0.03, 0.02, 0.015, 1], metallicFactor: 0, roughnessFactor: 0.5 } },
  { name: 'scarf', pbrMetallicRoughness: { baseColorFactor: [0.42, 0.06, 0.035, 1], metallicFactor: 0, roughnessFactor: 1 } });

  // Chỉ giữ khung xương, bỏ các nút lưới cũ.
  const slot = new Map(joints.map((j, i) => [j, i]));
  joints.forEach((j) => {
    const n = json.nodes[j];
    w.json.nodes.push({
      name: n.name, translation: n.translation, rotation: n.rotation,
      ...(n.children?.some((c) => slot.has(c)) && { children: n.children.filter((c) => slot.has(c)).map((c) => slot.get(c)) }),
    });
  });
  w.json.meshes.push({ name: 'explorer', primitives: [w.primitive(outfit, 0), w.primitive(head, 1), w.primitive(dark, 2), w.primitive(scarf, 3)] });
  w.json.skins = [{ joints: joints.map((_, i) => i), inverseBindMatrices: w.accessor(values(ranger, json.skins[0].inverseBindMatrices), 'MAT4') }];
  w.json.nodes.push({ name: 'explorer', mesh: 0, skin: 0 });
  w.json.scenes[0].nodes = [names.indexOf('root'), w.json.nodes.length - 1];

  // Chuyển động tác sang khung xương của nhân vật, lật gương để đuốc nằm ở tay phải.
  const legs = (s) => ['calf_l', 'foot_l'].reduce((sum, n) => sum + s.rest[s.byName[n]].p.length(), 0);
  const reach = legs(body) / legs(actor);
  const moving = names.filter((n) => n !== 'root' && !n.includes('leaf'));
  w.json.animations = [];
  const bake = (name, clip, { mirror = true, only = moving, still = false } = {}) => {
    const anim = library.json.animations.find((a) => a.name === clip);
    const samplers = anim.samplers.map((s) => ({ t: values(library, s.input), v: values(library, s.output) }));
    const end = Math.max(...samplers.map((s) => s.t[s.t.length - 1]));
    const frames = still ? 1 : Math.round(end * 20) + 1;
    const times = Float32Array.from({ length: frames }, (_, i) => (still ? 0 : (i / (frames - 1)) * end));
    const tracks = Object.fromEntries(only.map((n) => [n, []]));
    const hips = [];
    for (const t of times) {
      const local = actor.rest.map((r) => ({ p: r.p.clone(), q: r.q.clone() }));
      for (const { sampler, target } of anim.channels) {
        const s = samplers[sampler];
        const n = s.v.length / s.t.length;
        let k = s.t.findIndex((x) => x >= t - 1e-6);
        if (k < 0) k = s.t.length - 1;
        const j = Math.max(0, k - 1);
        const a = k === j ? 0 : THREE.MathUtils.clamp((t - s.t[j]) / (s.t[k] - s.t[j]), 0, 1);
        const at = (i) => s.v.slice(i * n, i * n + n);
        if (target.path === 'rotation') local[target.node].q.set(...at(j)).slerp(new THREE.Quaternion(...at(k)), a);
        if (target.path === 'translation') local[target.node].p.set(...at(j)).lerp(new THREE.Vector3(...at(k)), a);
      }
      const pose = actor.globals(local);
      const done = {};
      const global = (n) => done[n] ??= (() => {
        const mine = body.bind[body.byName[n]].q;
        if (n === 'root') return mine.clone();
        const i = actor.byName[mirror ? swapSide(n) : n];
        const delta = pose[i].q.clone().multiply(actor.bind[i].q.clone().invert());
        if (mirror) delta.set(delta.x, -delta.y, -delta.z, delta.w);
        return delta.multiply(mine);
      })();
      for (const n of only) {
        const up = json.nodes[body.parent[body.byName[n]]].name;
        const q = global(up).clone().invert().multiply(global(n));
        const last = tracks[n].at(-1);
        if (last && last.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
        tracks[n].push(q);
      }
      const i = actor.byName.pelvis;
      const shift = pose[i].p.clone().sub(actor.bind[i].p).multiplyScalar(reach);
      if (mirror) shift.x *= -1;
      const root = body.bind[body.byName.root];
      hips.push(body.bind[body.byName.pelvis].p.clone().add(shift).sub(root.p).applyQuaternion(root.q.clone().invert()));
    }
    const input = w.accessor(times, 'SCALAR', { min: [0], max: [times.at(-1)] });
    const out = { name, channels: [], samplers: [] };
    const add = (n, p, data, type) => {
      out.samplers.push({ input, output: w.accessor(new Float32Array(data.flatMap((x) => x.toArray())), type) });
      out.channels.push({ sampler: out.samplers.length - 1, target: { node: names.indexOf(n), path: p } });
    };
    for (const n of only) add(n, 'rotation', tracks[n], 'VEC4');
    if (only === moving) add('pelvis', 'translation', hips, 'VEC3');
    w.json.animations.push(out);
  };
  bake('idle', 'Idle_Loop');
  bake('walk', 'Walk_Loop');
  bake('jog', 'Jog_Fwd_Loop');
  bake('sprint', 'Sprint_Loop');
  const arm = (side) => moving.filter((n) => n.endsWith(side) && /arm|hand|clavicle|index|middle|ring|pinky|thumb/.test(n));
  bake('holdRight', 'Idle_Torch_Loop', { only: arm('_r'), still: true });
  bake('holdLeft', 'Idle_Torch_Loop', { mirror: false, only: arm('_l'), still: true });
  w.save('src/assets/explorer.glb');
}

/** Đồ vật: [tên file, tên trong game, cách xoay và phóng]. */
const upright = new THREE.Matrix4();
/** Rìu gốc nằm dọc trục x, lưỡi quay về -y; dựng đứng, lưỡi về -Z, gốc tọa độ ở chỗ tay nắm. */
const axeGrip = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0))
  .scale(new THREE.Vector3(0.86, 0.86, 0.86)).setPosition(0, 0.2, 0);
const PROPS = [
  ['Axe_Bronze', 'axe', axeGrip], ['Barrel', 'barrel', upright], ['Barrel_Apples', 'apples', upright],
  ['Crate_Wooden', 'crate', new THREE.Matrix4().makeScale(0.62, 0.62, 0.62)], ['Bucket_Wooden_1', 'bucket', upright],
  ['Vase_4', 'vase', new THREE.Matrix4().makeScale(1.3, 1.3, 1.3)], ['Bag', 'bag', upright],
];

function packProps() {
  const w = new Writer();
  const materials = new Map();
  const material = (file, index) => {
    const m = file.json.materials[index];
    const trim = file.json.images[file.json.textures[m.pbrMetallicRoughness.baseColorTexture.index].source].uri.match(/T_(.+)_BaseColor/)[1];
    if (!materials.has(trim)) {
      const tex = (kind, size) => ({ index: w.texture(find('x_props', `T_${trim}_${kind}.png`), size, 85) });
      materials.set(trim, w.json.materials.push({
        name: trim, normalTexture: tex('Normal', 512),
        pbrMetallicRoughness: { baseColorTexture: tex('BaseColor', 1024), metallicRoughnessTexture: tex('ORM', 512) },
      }) - 1);
    }
    return materials.get(trim);
  };
  for (const [name, id, place] of PROPS) {
    const file = read(find('x_props', `${name}.gltf`));
    const primitives = file.json.nodes.filter((n) => n.mesh !== undefined).flatMap((n) => file.json.meshes[n.mesh].primitives.map((p) => {
      const part = primitive(file, p, ['POSITION', 'NORMAL', 'TEXCOORD_0', 'COLOR_0']);
      const { attrs } = part;
      attrs.COLOR_0 ??= Array(attrs.POSITION.length / 3 * 4).fill(1);
      // Bản gốc nhuộm lưỡi rìu màu đồng; đổi sang màu thép.
      if (id === 'axe') {
        for (let i = 0; i < attrs.COLOR_0.length; i += 4) if (attrs.COLOR_0[i + 2] < 0.5) attrs.COLOR_0.splice(i, 3, 0.62, 0.68, 0.74);
      }
      const turn = new THREE.Matrix3().getNormalMatrix(place);
      const v = new THREE.Vector3();
      for (let i = 0; i < attrs.POSITION.length; i += 3) {
        v.fromArray(attrs.POSITION, i).applyMatrix4(place).toArray(attrs.POSITION, i);
        v.fromArray(attrs.NORMAL, i).applyMatrix3(turn).normalize().toArray(attrs.NORMAL, i);
      }
      return [simplify(part, 0.6), material(file, p.material)];
    }));
    const groups = Map.groupBy(primitives, ([, m]) => m);
    const mesh = w.json.meshes.push({ name: id, primitives: [...groups].map(([m, list]) => w.primitive(merge(list.map(([p]) => p)), m)) }) - 1;
    w.json.scenes[0].nodes.push(w.json.nodes.push({ name: id, mesh }) - 1);
  }
  w.save('src/assets/props.glb');
}

/** Cây cỏ: [tên file, tên trong game, tỉ lệ tam giác giữ lại của phần thân]. */
const PLANTS = [
  ['CommonTree_1', 'oak1', 0.2], ['CommonTree_3', 'oak2', 0.35], ['CommonTree_5', 'oak3', 0.35],
  ['Pine_2', 'pine1', 0.25], ['Pine_4', 'pine2', 0.3], ['TwistedTree_3', 'maple', 0.2],
  ['Bush_Common_Flowers', 'bloom', 1], ['Rock_Medium_1', 'rock', 1],
  ['Flower_3_Group', 'lily', 1], ['Flower_4_Single', 'cluster', 1], ['Fern_1', 'fern', 1], ['Clover_1', 'clover', 1],
  ['Mushroom_Common', 'mushroom', 0.4], ['Grass_Common_Short', 'grass', 1], ['Grass_Wispy_Short', 'wisp', 1],
];
/** Ảnh dùng cho từng vật liệu: [file, cỡ, có phần trong suốt]. */
const PLANT_IMAGES = {
  Bark_NormalTree: ['Bark_NormalTree', 512, false], Bark_TwistedTree: ['Bark_TwistedTree', 512, false],
  Leaves_NormalTree: ['Leaves_NormalTree_C', 256, true], Leaves_TwistedTree: ['Leaves_TwistedTree_C', 256, true],
  Leaves_Pine: ['Leaf_Pine_C', 256, true], Leaves: ['Leaves', 1024, true], Flowers: ['Flowers', 512, true],
  Grass: ['Grass', 256, false], Rocks: ['Rocks_Diffuse', 512, false], Mushrooms: ['Mushrooms', 256, false],
};

function packNature() {
  const w = new Writer();
  const materials = new Map();
  const material = (name) => {
    if (!materials.has(name)) {
      const [file, size, alpha] = PLANT_IMAGES[name];
      materials.set(name, w.json.materials.push({
        name, doubleSided: !/Bark|Rocks|Mushrooms/.test(name), ...(alpha && { alphaMode: 'MASK', alphaCutoff: 0.3 }),
        pbrMetallicRoughness: { baseColorTexture: { index: w.texture(find('x_nature', `${file}.png`), size, 82, alpha) }, metallicFactor: 0, roughnessFactor: 0.9 },
      }) - 1);
    }
    return materials.get(name);
  };
  for (const [name, id, ratio] of PLANTS) {
    const file = read(find('x_nature', `${name}.gltf`));
    const primitives = file.json.meshes[0].primitives.map((p) => {
      const kind = file.json.materials[p.material].name;
      const soft = /Leaves|Grass/.test(kind);
      const part = simplify(primitive(file, p, ['POSITION', 'NORMAL', 'TEXCOORD_0']), soft || kind === 'Flowers' ? 1 : ratio, kind.startsWith('Bark'));
      // Màu đỉnh của bản gốc dành cho shader riêng; thay bằng độ sáng: gốc và lòng tán tối, ngọn và mép sáng.
      const pos = part.attrs.POSITION;
      const box = new THREE.Box3().setFromArray(pos);
      const size = box.getSize(new THREE.Vector3());
      const mid = box.getCenter(new THREE.Vector3());
      part.attrs.COLOR_0 = [];
      for (let i = 0; i < pos.length; i += 3) {
        const up = (pos[i + 1] - box.min.y) / size.y;
        const edge = Math.min(1, Math.hypot((pos[i] - mid.x) / size.x, (pos[i + 2] - mid.z) / size.z) * 2);
        const light = soft ? 0.42 + 0.58 * (0.7 * up + 0.3 * edge) : 1;
        part.attrs.COLOR_0.push(light, light, light, 1);
      }
      console.log(id, kind, part.index.length / 3);
      return w.primitive(part, material(kind));
    });
    const mesh = w.json.meshes.push({ name: id, primitives }) - 1;
    w.json.scenes[0].nodes.push(w.json.nodes.push({ name: id, mesh }) - 1);
  }
  w.save('src/assets/nature.glb');
}

const packs = { explorer: packExplorer, props: packProps, nature: packNature };
for (const [name, pack] of Object.entries(packs)) if (!process.argv[3] || process.argv[3] === name) pack();
