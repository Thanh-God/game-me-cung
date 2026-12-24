import * as THREE from 'three';

const vertexShader = /* glsl */ `
  attribute float phase;
  uniform float size;
  uniform vec2 lean;
  varying vec2 vUv;
  varying float vPhase;
  void main() {
    vUv = uv;
    vPhase = phase;
    vec4 center = vec4(0.0, 0.0, 0.0, 1.0);
    #ifdef USE_INSTANCING
      center = instanceMatrix * center;
    #endif
    vec4 mv = modelViewMatrix * center;
    mv.xy += vec2(position.x, position.y + 0.38) * size;
    // Gió thổi: ngọn lửa ngả theo hướng lean (x, z trong thế giới), càng lên cao càng nhiều.
    mv.xyz += (viewMatrix * vec4(lean.x, 0.0, lean.y, 0.0)).xyz * uv.y * uv.y * size;
    gl_Position = projectionMatrix * mv;
  }`;

const fragmentShader = /* glsl */ `
  uniform float time;
  uniform float power;
  varying vec2 vUv;
  varying float vPhase;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  void main() {
    float y = vUv.y;
    float n = noise(vec2(vUv.x * 4.0 + vPhase, y * 3.0 - time * 2.6 + vPhase * 7.0));
    float n2 = noise(vec2(vUv.x * 9.0 - vPhase, y * 6.0 - time * 4.5));
    float x = vUv.x - 0.5 + (n - 0.5) * 0.4 * y + (n2 - 0.5) * 0.12 * y;
    float width = 0.27 * pow(max(1.0 - y, 0.0), 0.75) * smoothstep(-0.12, 0.22, y);
    float body = 1.0 - smoothstep(0.15, 1.0, abs(x) / max(width, 0.001));
    body *= 1.0 - smoothstep(0.55, 0.95, y + (n - 0.5) * 0.5);
    vec3 color = mix(vec3(1.0, 0.16, 0.02), vec3(1.0, 0.62, 0.16), smoothstep(0.1, 0.7, body));
    color = mix(color, vec3(1.0, 0.92, 0.6), smoothstep(0.7, 1.0, body) * (1.0 - y * 0.8));
    gl_FragColor = vec4(color * body * 2.2 * power, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export type FlameMaterial = THREE.ShaderMaterial;

export function flameMaterial(size: number): FlameMaterial {
  return new THREE.ShaderMaterial({
    vertexShader, fragmentShader,
    uniforms: { time: { value: 0 }, size: { value: size }, power: { value: 1 }, lean: { value: new THREE.Vector2() } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}

function flameGeometry(phases: number[], instanced: boolean) {
  const g = new THREE.PlaneGeometry(1, 1.15);
  g.setAttribute('phase', instanced
    ? new THREE.InstancedBufferAttribute(new Float32Array(phases), 1)
    : new THREE.Float32BufferAttribute(new Array(4).fill(phases[0]), 1));
  return g;
}

export function singleFlame(size: number) {
  const mesh = new THREE.Mesh(flameGeometry([0.3], false), flameMaterial(size));
  mesh.frustumCulled = false;
  return mesh;
}

export function flameInstances(positions: THREE.Vector3[], size: number) {
  const mesh = new THREE.InstancedMesh(
    flameGeometry(positions.map((_, i) => (i * 0.618) % 1), true), flameMaterial(size), positions.length);
  const m = new THREE.Matrix4();
  positions.forEach((p, i) => mesh.setMatrixAt(i, m.makeTranslation(p)));
  mesh.frustumCulled = false;
  return mesh;
}
