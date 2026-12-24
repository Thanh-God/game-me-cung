import * as THREE from 'three';
import { createRng } from '../maze/rng';

/**
 * Bầu trời đêm lấy cảm hứng từ "Đêm đầy sao" của Van Gogh.
 * Bức tranh được vẽ một lần lên texture: trước hết là trường hướng nét cọ (các vòng xoáy),
 * rồi các nét cọ chạy dọc theo trường đó. Lúc chơi chỉ còn vài lần đọc texture mỗi pixel.
 *
 * Tọa độ tranh: p = d.xz / (1 + d.y), chân trời nằm trên vòng tròn bán kính 1.
 */
const FLOW_SIZE = 512;
const PAINT_SIZE = 2048;
const EXTENT = 1.08;

export interface StarryNight { flow: THREE.Texture; paint: THREE.Texture }

const fullscreen = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const noiseChunk = /* glsl */ `
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }`;

/** Vị trí theo phương vị và độ cao (độ) trên bầu trời. */
const place = (azimuth: number, elevation: number) => {
  const r = Math.tan(((90 - elevation) * Math.PI) / 360);
  const a = (azimuth * Math.PI) / 180;
  return [Math.cos(a) * r, Math.sin(a) * r] as const;
};

function composition() {
  const rng = createRng(1889);
  const swirls: THREE.Vector4[] = [];
  const stars: THREE.Vector4[] = [];
  // Bốn cụm quanh chân trời để nhìn hướng nào cũng có một cặp xoáy lớn.
  for (let i = 0; i < 4; i++) {
    const a = i * 90 + 20;
    const [x, y] = place(a, 33);
    swirls.push(new THREE.Vector4(x, y, 0.17, 1));
    const [x2, y2] = place(a + 27, 25);
    swirls.push(new THREE.Vector4(x2, y2, 0.11, -1));
  }
  for (let tries = 0; stars.length < 22 && tries < 4000; tries++) {
    const [x, y] = place(rng() * 360, 14 + rng() * rng() * 66);
    const size = 0.026 + rng() * 0.03;
    const clear = [...swirls, ...stars].every((o) => Math.hypot(o.x - x, o.y - y) > o.z * 1.15 + size * 2.2);
    if (clear) stars.push(new THREE.Vector4(x, y, size, rng() < 0.5 ? 1 : -1));
  }
  return { swirls, stars };
}

function flowMaterial(swirls: THREE.Vector4[], stars: THREE.Vector4[]) {
  return new THREE.ShaderMaterial({
    vertexShader: fullscreen, depthTest: false, depthWrite: false,
    uniforms: { swirls: { value: swirls }, stars: { value: stars } },
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform vec4 swirls[${swirls.length}];
      uniform vec4 stars[${stars.length}];
      ${noiseChunk}
      void main() {
        vec2 p = (vUv * 2.0 - 1.0) * ${EXTENT};
        // Dòng nền chảy vòng quanh chân trời, uốn lượn như sóng.
        vec2 around = vec2(-p.y, p.x) / max(length(p), 0.05);
        float bend = (noise(p * 3.2 + 5.0) - 0.5) * 2.4;
        vec2 v = mat2(cos(bend), sin(bend), -sin(bend), cos(bend)) * around * 0.55;
        for (int i = 0; i < ${swirls.length}; i++) {
          vec2 d = p - swirls[i].xy;
          float r = length(d) / swirls[i].z;
          float k = exp(-r * r * 0.75);
          vec2 spin = vec2(-d.y, d.x) * swirls[i].w - d * 0.32;
          v = mix(v, normalize(spin + 1e-5) * (0.5 + k), clamp(k * 1.5, 0.0, 1.0));
        }
        for (int i = 0; i < ${stars.length}; i++) {
          vec2 d = p - stars[i].xy;
          float r = length(d) / stars[i].z;
          float k = exp(-r * r * 0.32);
          v = mix(v, normalize(vec2(-d.y, d.x) + 1e-5) * stars[i].w * 0.7, clamp(k * 1.8, 0.0, 1.0));
        }
        gl_FragColor = vec4(v, 0.0, 1.0);
      }`,
  });
}

function paintMaterial(flow: THREE.Texture, swirls: THREE.Vector4[], stars: THREE.Vector4[]) {
  return new THREE.ShaderMaterial({
    vertexShader: fullscreen, depthTest: false, depthWrite: false,
    uniforms: { flow: { value: flow }, swirls: { value: swirls }, stars: { value: stars } },
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D flow;
      uniform vec4 swirls[${swirls.length}];
      uniform vec4 stars[${stars.length}];
      ${noiseChunk}
      vec2 dirAt(vec2 uv) { return normalize(texture2D(flow, uv).xy + 1e-5); }

      // Kéo nhiễu dọc theo dòng chảy: x = nét cọ mảnh, y = nét to, z = dải màu dài.
      vec3 strokes(vec2 start) {
        vec3 sum = vec3(0.0);
        float total = 0.0;
        for (int side = 0; side < 2; side++) {
          vec2 uv = start;
          float s = side == 0 ? 1.0 : -1.0;
          for (int i = 0; i < 26; i++) {
            float w = 1.0 - float(i) / 26.0;
            sum += vec3(noise(uv * 330.0), noise(uv * 130.0 + 40.0), noise(uv * 46.0 + 9.0)) * w;
            total += w;
            uv += dirAt(uv) * s * 0.0008;
          }
        }
        return sum / total;
      }

      vec3 palette(float t) {
        vec3 c = mix(vec3(0.008, 0.02, 0.10), vec3(0.018, 0.07, 0.30), smoothstep(0.0, 0.3, t));
        c = mix(c, vec3(0.05, 0.21, 0.52), smoothstep(0.28, 0.52, t));
        c = mix(c, vec3(0.20, 0.44, 0.62), smoothstep(0.5, 0.72, t));
        return mix(c, vec3(0.62, 0.70, 0.55), smoothstep(0.72, 0.95, t));
      }

      void main() {
        vec2 p = (vUv * 2.0 - 1.0) * ${EXTENT};
        vec3 s = strokes(vUv);
        vec2 dir = dirAt(vUv);
        vec3 beside = strokes(vUv + vec2(-dir.y, dir.x) * 0.0011);
        float thin = clamp((s.x - 0.5) * 4.2 + 0.5, 0.0, 1.0);
        float wide = clamp((s.y - 0.5) * 3.4 + 0.5, 0.0, 1.0);
        float band = clamp((s.z - 0.5) * 2.2 + 0.5, 0.0, 1.0);

        float tone = 0.02 + band * 0.42 + (wide - 0.5) * 0.42 + (thin - 0.5) * 0.16;
        // Dải sáng nhạt sát chân trời.
        tone += smoothstep(0.62, 0.98, length(p)) * 0.22;
        for (int i = 0; i < ${swirls.length}; i++) {
          vec2 d = p - swirls[i].xy;
          float r = length(d) / swirls[i].z;
          // Cánh xoắn ốc sáng tối xen kẽ.
          float arm = 0.5 + 0.5 * cos(r * 11.0 - atan(d.y, d.x) * swirls[i].w * 2.0 + (wide - 0.5) * 2.5);
          tone += exp(-r * r * 1.1) * (arm * 0.55 - 0.03);
        }
        vec3 color = palette(clamp(tone, 0.0, 1.0));

        for (int i = 0; i < ${stars.length}; i++) {
          float r = length(p - stars[i].xy) / stars[i].z + (wide - 0.5) * 0.35 + (thin - 0.5) * 0.2;
          float halo = 1.0 - smoothstep(0.5, 2.3, r);
          float ring = 0.62 + 0.38 * cos(r * 8.5);
          vec3 warm = mix(vec3(0.24, 0.42, 0.34), vec3(1.25, 0.62, 0.05), 1.0 - smoothstep(0.6, 1.9, r));
          color = mix(color, warm * (0.75 + 0.35 * thin), halo * ring);
          color = mix(color, vec3(1.9, 1.4, 0.45), 1.0 - smoothstep(0.28, 0.55, r));
        }
        // Gờ sơn nổi: sáng một bên nét cọ, tối bên kia.
        float relief = (s.x - beside.x) * 2.6 + (s.y - beside.y) * 2.2;
        color *= clamp(1.0 + relief * 2.4, 0.5, 1.7);
        gl_FragColor = vec4(color, 1.0);
      }`,
  });
}

let cached: StarryNight | undefined;

/** Vẽ bức tranh ở lần gọi đầu tiên; các mê cung sau dùng lại. */
export function starryNight(renderer: THREE.WebGLRenderer): StarryNight {
  if (cached) return cached;
  const { swirls, stars } = composition();
  const target = (size: number) => new THREE.WebGLRenderTarget(size, size, {
    type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
  });
  const flow = target(FLOW_SIZE);
  const paint = target(PAINT_SIZE);
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  scene.add(quad);
  const previous = renderer.getRenderTarget();
  for (const [out, material] of [[flow, flowMaterial(swirls, stars)], [paint, paintMaterial(flow.texture, swirls, stars)]] as const) {
    quad.material = material;
    renderer.setRenderTarget(out);
    renderer.render(scene, camera);
    material.dispose();
  }
  renderer.setRenderTarget(previous);
  quad.geometry.dispose();
  cached = { flow: flow.texture, paint: paint.texture };
  return cached;
}

/** Hàm GLSL dùng trong shader bầu trời; cần `hash` và `noise` có sẵn. */
export const starryNightChunk = /* glsl */ `
  uniform sampler2D paintMap, flowMap;
  vec3 starryNight(vec3 d, vec3 moon, float time) {
    vec2 uv = d.xz / (1.0 + max(d.y, -0.05)) / ${EXTENT} * 0.5 + 0.5;
    // Hai lớp lệch pha thay nhau trôi theo dòng, nên tranh chuyển động mãi mà không bị nhòe.
    vec2 flow = texture2D(flowMap, uv).xy * 0.011;
    float a = fract(time * 0.055), b = fract(time * 0.055 + 0.5);
    vec3 c = mix(texture2D(paintMap, uv - flow * (a - 0.5)).rgb, texture2D(paintMap, uv - flow * (b - 0.5)).rgb, abs(a * 2.0 - 1.0));

    // Trăng lưỡi liềm vàng với quầng nét cọ vòng tròn.
    vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), moon));
    vec2 q = vec2(dot(d, side), dot(d, cross(moon, side)));
    if (dot(d, moon) > 0.0 && dot(q, q) < 0.16) {
      float r = length(q);
      float angle = atan(q.y, q.x);
      float brush = noise(vec2(angle * 5.0 + floor(r * 75.0) * 3.7 + time * 0.12, r * 75.0));
      float edge = r + (brush - 0.5) * 0.02;
      float halo = 1.0 - smoothstep(0.07, 0.3, edge);
      vec3 warm = mix(vec3(0.20, 0.42, 0.40), vec3(1.15, 0.68, 0.08), 1.0 - smoothstep(0.09, 0.22, edge));
      c = mix(c, warm * (0.6 + 0.6 * brush), halo * (0.7 + 0.3 * cos(r * 95.0)));
      float disc = 1.0 - smoothstep(0.068, 0.073, r);
      float bite = smoothstep(0.056, 0.062, length(q - vec2(-0.028, 0.012)));
      c = mix(c, vec3(0.62, 0.36, 0.05) * (0.8 + 0.4 * brush), disc);
      c = mix(c, vec3(2.6, 1.75, 0.35) * (0.85 + 0.25 * brush), disc * bite);
    }
    return c;
  }`;
