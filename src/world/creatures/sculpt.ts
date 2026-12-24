import * as THREE from 'three';

type Triple = [number, number, number];

/** Một khối đất nặn: khoảng cách có dấu tới bề mặt, màu, và hộp bao. */
export interface Lump { color: THREE.Color; distance(x: number, y: number, z: number): number; min: Triple; max: Triple }

/** Khối bầu dục; `turn` là góc xoay Euler. */
export function lump(color: number, at: Triple, size: Triple, turn: Triple = [0, 0, 0]): Lump {
  const e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)).transpose().elements;
  const reach = at.map((_, k) => Math.hypot(size[0] * e[k * 4], size[1] * e[k * 4 + 1], size[2] * e[k * 4 + 2]));
  return {
    color: new THREE.Color(color),
    min: at.map((v, k) => v - reach[k]) as Triple,
    max: at.map((v, k) => v + reach[k]) as Triple,
    distance(px, py, pz) {
      const dx = px - at[0];
      const dy = py - at[1];
      const dz = pz - at[2];
      const x = (e[0] * dx + e[4] * dy + e[8] * dz) / size[0];
      const y = (e[1] * dx + e[5] * dy + e[9] * dz) / size[1];
      const z = (e[2] * dx + e[6] * dy + e[10] * dz) / size[2];
      const k = Math.hypot(x, y, z);
      const g = Math.hypot(x / size[0], y / size[1], z / size[2]);
      return g > 1e-6 ? (k * (k - 1)) / g : -Math.min(...size);
    },
  };
}

/** Khúc thon từ `a` tới `b`, bán kính đổi dần từ `ra` sang `rb`. */
export function limb(color: number, a: Triple, b: Triple, ra: number, rb: number): Lump {
  const d = b.map((v, k) => v - a[k]);
  const length2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
  return {
    color: new THREE.Color(color),
    min: a.map((v, k) => Math.min(v - ra, b[k] - rb)) as Triple,
    max: a.map((v, k) => Math.max(v + ra, b[k] + rb)) as Triple,
    distance(x, y, z) {
      const t = Math.min(1, Math.max(0, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / length2));
      return Math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t) - ra - (rb - ra) * t;
    },
  };
}

/**
 * Nặn các khối thành một bề mặt liền: chỗ giáp nhau hòa vào nhau trong khoảng `blend`,
 * màu cũng chuyển dần. `cell` là cỡ lưới, càng nhỏ càng mịn.
 */
export function sculpt(lumps: Lump[], cell: number, blend: number) {
  const field = (x: number, y: number, z: number) => {
    let d = Infinity;
    for (const l of lumps) {
      const e = l.distance(x, y, z);
      const h = Math.max(blend - Math.abs(d - e), 0) / blend;
      d = Math.min(d, e) - (d === Infinity ? 0 : h * h * blend * 0.25);
    }
    return d;
  };
  const from = [0, 1, 2].map((k) => Math.min(...lumps.map((l) => l.min[k])) - cell * 2 - blend * 0.3);
  const n = [0, 1, 2].map((k) => Math.ceil((Math.max(...lumps.map((l) => l.max[k])) + cell * 2 + blend * 0.3 - from[k]) / cell) + 1);
  const at = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k);
  const values = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) {
    for (let j = 0; j < n[1]; j++) {
      for (let i = 0; i < n[0]; i++) values[at(i, j, k)] = field(from[0] + i * cell, from[1] + j * cell, from[2] + k * cell);
    }
  }

  // Mỗi ô có bề mặt đi qua cho một đỉnh, đặt ở trung bình các giao điểm trên cạnh ô.
  const position: number[] = [];
  const vertex = new Int32Array(values.length).fill(-1);
  for (let k = 0; k < n[2] - 1; k++) {
    for (let j = 0; j < n[1] - 1; j++) {
      for (let i = 0; i < n[0] - 1; i++) {
        const sum = [0, 0, 0];
        let hits = 0;
        for (let axis = 0; axis < 3; axis++) {
          for (let c = 0; c < 4; c++) {
            const o = [0, 0, 0];
            o[(axis + 1) % 3] = c & 1;
            o[(axis + 2) % 3] = c >> 1;
            const a = values[at(i + o[0], j + o[1], k + o[2])];
            const end = [...o];
            end[axis] = 1;
            const b = values[at(i + end[0], j + end[1], k + end[2])];
            if (a < 0 === b < 0) continue;
            o[axis] = a / (a - b);
            for (let q = 0; q < 3; q++) sum[q] += o[q];
            hits++;
          }
        }
        if (!hits) continue;
        vertex[at(i, j, k)] = position.length / 3;
        position.push(from[0] + (i + sum[0] / hits) * cell, from[1] + (j + sum[1] / hits) * cell, from[2] + (k + sum[2] / hits) * cell);
      }
    }
  }

  const index: number[] = [];
  const step = [1, n[0], n[0] * n[1]];
  for (let k = 1; k < n[2] - 1; k++) {
    for (let j = 1; j < n[1] - 1; j++) {
      for (let i = 1; i < n[0] - 1; i++) {
        const here = at(i, j, k);
        for (let axis = 0; axis < 3; axis++) {
          const inside = values[here] < 0;
          if (inside === values[here + step[axis]] < 0) continue;
          const u = step[(axis + 1) % 3];
          const v = step[(axis + 2) % 3];
          const [a, b, c, d] = [here, here - u, here - u - v, here - v].map((p) => vertex[p]);
          if (inside) index.push(a, b, c, a, c, d);
          else index.push(a, c, b, a, d, c);
        }
      }
    }
  }

  const normal: number[] = [];
  const color: number[] = [];
  const h = cell * 0.5;
  for (let p = 0; p < position.length; p += 3) {
    const [x, y, z] = position.slice(p, p + 3);
    const g = [field(x + h, y, z) - field(x - h, y, z), field(x, y + h, z) - field(x, y - h, z), field(x, y, z + h) - field(x, y, z - h)];
    const l = Math.hypot(g[0], g[1], g[2]) || 1;
    normal.push(g[0] / l, g[1] / l, g[2] / l);
    const mix = [0, 0, 0];
    let total = 0;
    for (const s of lumps) {
      const w = Math.exp((-Math.max(0, s.distance(x, y, z)) / blend) * 7);
      mix[0] += s.color.r * w;
      mix[1] += s.color.g * w;
      mix[2] += s.color.b * w;
      total += w;
    }
    // Lông lốm đốm nhẹ, bụng tối hơn lưng.
    const fleck = Math.sin(x * 917.3 + y * 511.7 + z * 733.1) * 43758.5453;
    const light = (0.86 + (fleck - Math.floor(fleck)) * 0.2) * (0.9 + 0.12 * (g[1] / l));
    color.push(...mix.map((c) => (c / (total || 1)) * light));
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geometry.setIndex(index);
  return geometry;
}
