import * as THREE from 'three';
import { CELL } from '../../config';
import { DX, DY } from '../../maze/generate';
import type { LevelPlan } from '../../maze/placement';
import { createRng, shuffle } from '../../maze/rng';
import { daylightAt, discStrength } from '../daylight';
import { scatterGravel } from '../gravel';
import { LampPool } from '../LampPool';
import { Motes } from '../Motes';
import { buildPlane, buildWalls, wallFaces } from '../MazeMesh';
import { wind } from '../plants/foliage';
import { hedgeLeaves } from '../plants/hedge';
import { naturePlants } from '../plants/nature';
import { simplePlants } from '../plants/simple';
import { starryNight, starryNightChunk } from '../starryNight';
import { surfaces } from '../textures';
import type { World } from './theme';

const HEIGHT = 2.7;
const LAMP_LIGHTS = 2;
const LAMP_POWER = 11;

/** Hướng của mặt trời (hoặc mặt trăng) trên quỹ đạo nghiêng. */
const discDirection = (angle: number, out: THREE.Vector3) =>
  out.set(Math.cos(angle) * 0.85, Math.sin(angle), 0.45).normalize();

function createSky() {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(400, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        time: { value: 0 }, night: { value: 0 }, dusk: { value: 0 },
        sun: { value: new THREE.Vector3(0, 1, 0) }, moon: { value: new THREE.Vector3(0, -1, 0) },
        paintMap: { value: null }, flowMap: { value: null },
      },
      vertexShader: `varying vec3 dir; void main() { dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float time, night, dusk; uniform vec3 sun, moon; varying vec3 dir;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
        float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a*noise(p); p = p*2.03+7.1; a *= 0.5; } return v; }
        ${starryNightChunk}
        void main() {
          vec3 d = normalize(dir);
          float h = max(d.y, 0.0);
          vec3 c = mix(vec3(0.62, 0.8, 0.92), vec3(0.1, 0.33, 0.72), pow(h, 0.55));
          float s = max(dot(d, sun), 0.0);
          float toSun = 0.5 + 0.5 * dot(normalize(d.xz + 1e-4), normalize(sun.xz + 1e-4));
          vec3 glow = mix(vec3(0.95, 0.34, 0.22), vec3(1.0, 0.62, 0.25), pow(toSun, 3.0));
          c = mix(c, glow, dusk * exp(-h * 4.5) * (0.25 + 0.7 * toSun));
          float above = smoothstep(-0.06, 0.04, sun.y);
          c += vec3(1.0, 0.85, 0.6) * (pow(s, 900.0) * 6.0 + pow(s, 12.0) * 0.18) * above;

          vec2 p = d.xz / (h + 0.18) * 1.3 + time * 0.006;
          float cloud = smoothstep(0.5, 0.78, fbm(p)) * smoothstep(0.02, 0.22, h);
          vec3 cloudColor = mix(vec3(1.0, 0.98, 0.95), vec3(1.0, 0.55, 0.38), dusk * 0.8);
          c = mix(c, cloudColor * (0.82 + 0.3 * fbm(p * 2.0 + 3.0)), cloud * 0.85);
          if (night > 0.001) c = mix(c, starryNight(d, moon, time) * 0.62, night);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}

/** `still`: đứng yên ở thời điểm này thay vì có ngày đêm. */
export function createGarden(plan: LevelPlan, scene: THREE.Scene, still: number | null = null): World {
  const group = new THREE.Group();
  const fog = new THREE.Fog(0xb6d4e0, 25, 130);
  scene.background = fog.color;
  scene.fog = fog;
  const sky = createSky();
  const ambient = new THREE.HemisphereLight(0xcfe4ff, 0x8a9a58, 1.9);
  group.add(sky, ambient);

  const sun = new THREE.DirectionalLight(0xffedc8, 4);
  const cam = sun.shadow.camera;
  cam.left = cam.bottom = -26;
  cam.right = cam.top = 26;
  cam.near = 1;
  cam.far = 90;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  group.add(sun, sun.target);

  const hedge = new THREE.MeshStandardMaterial({ ...surfaces.hedge(), roughness: 0.85, color: 0xa4b68c });
  const post = new THREE.MeshStandardMaterial({ ...surfaces.hedge(), roughness: 0.85, color: 0xa4b68c });
  group.add(buildWalls(plan, HEIGHT, hedge, post, 1.6));
  group.add(buildPlane(plan, new THREE.MeshStandardMaterial({ ...surfaces.gravel(), roughness: 0.95 }), 0, 2.4, 0));
  const gravel = scatterGravel(plan);
  group.add(gravel.group);
  group.add(buildPlane(plan, new THREE.MeshStandardMaterial({ ...surfaces.grass(), roughness: 1 }), -0.02, 3, 90));

  const rng = createRng(plan.seed ^ 0x9a4d);
  const m = new THREE.Matrix4();
  const leaves = hedgeLeaves(plan, HEIGHT);
  group.add(leaves.group);

  const plants = naturePlants(plan) ?? simplePlants(plan);
  group.add(plants.group);

  // Đèn vườn: ban ngày tắt, tự sáng khi trời tối.
  const posts = shuffle(rng, wallFaces(plan)).filter((f, i, all) =>
    all.findIndex((o) => Math.hypot(o.x - f.x, o.z - f.z) < CELL * 1.6) === i).slice(0, Math.round(plan.maze.size / 9));
  const metal = new THREE.MeshStandardMaterial({ color: 0x2b302e, roughness: 0.55, metalness: 0.6 });
  const glass = new THREE.MeshStandardMaterial({ color: 0xf6e3b4, roughness: 0.3, emissive: 0xffb455, emissiveIntensity: 0 });
  const parts: [THREE.BufferGeometry, THREE.Material, number][] = [
    [new THREE.CylinderGeometry(0.035, 0.05, 1.7, 8), metal, 0.85],
    [new THREE.CylinderGeometry(0.1, 0.07, 0.05, 6), metal, 1.72],
    [new THREE.CylinderGeometry(0.095, 0.075, 0.24, 6), glass, 1.86],
    [new THREE.ConeGeometry(0.15, 0.13, 6), metal, 2.04],
  ];
  const lamps = posts.map((f) => new THREE.Vector3(f.x - DX[f.dir] * 0.55, 1.95, f.z - DY[f.dir] * 0.55));
  for (const [geometry, material, y] of parts) {
    const mesh = new THREE.InstancedMesh(geometry, material, posts.length);
    posts.forEach((f, i) => mesh.setMatrixAt(i, m.makeTranslation(f.x - DX[f.dir] * 0.16, y, f.z - DY[f.dir] * 0.16)));
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  const pool = new LampPool(lamps, LAMP_LIGHTS, 0xffb765, 7.5, 0.03);
  group.add(...pool.lights);

  // Hai bầy đom đóm nhấp nháy lệch nhịp nhau.
  const fireflies = [0, 1].map(() => new Motes(26, 0xc8ff5a, 0.13, 0));
  group.add(...fireflies.map((f) => f.points));

  const dayFog = new THREE.Color(0xb6d4e0);
  const duskFog = new THREE.Color(0xd98a68);
  const nightFog = new THREE.Color(0x122445);
  const sunColor = new THREE.Color(0xffedc8);
  const lowSun = new THREE.Color(0xff9a52);
  const moonColor = new THREE.Color(0x9db8ff);
  const daySky = new THREE.Color(0xcfe4ff);
  const nightSky = new THREE.Color(0x6f8cd0);
  const dayGround = new THREE.Color(0x8a9a58);
  const nightGround = new THREE.Color(0x27332f);
  const direction = new THREE.Vector3();
  const { uniforms } = sky.material;
  let daylight = daylightAt(still ?? 0);

  return {
    group, wallHeight: HEIGHT, ceiling: false, nightLights: pool.lights,
    gateMaterial: new THREE.MeshStandardMaterial({ ...surfaces.stoneFloor(), color: 0xfff4e0, roughness: 0.85 }),
    get daylight() { return daylight; },
    prepare(renderer) {
      const { flow, paint } = starryNight(renderer);
      uniforms.flowMap.value = flow;
      uniforms.paintMap.value = paint;
    },
    update(time, _dt, focus) {
      if (still === null) daylight = daylightAt(time);
      const { night, dusk, sunHeight, sunAngle } = daylight;
      uniforms.time.value = time;
      uniforms.night.value = night;
      uniforms.dusk.value = dusk;
      discDirection(sunAngle, uniforms.sun.value);
      discDirection(sunAngle + Math.PI, uniforms.moon.value);
      sky.position.set(focus.x, 0, focus.z);
      wind.value = time;
      plants.update(focus);
      leaves.update(focus);
      gravel.update(focus);

      fog.color.copy(dayFog).lerp(duskFog, dusk * 0.6).lerp(nightFog, night);
      fog.near = THREE.MathUtils.lerp(25, 8, night);
      fog.far = THREE.MathUtils.lerp(130, 70, night);
      ambient.color.copy(daySky).lerp(nightSky, night);
      ambient.groundColor.copy(dayGround).lerp(nightGround, night);
      ambient.intensity = THREE.MathUtils.lerp(1.9, 0.42, night);

      // Một đèn dùng chung cho mặt trời và mặt trăng, đổi vai đúng lúc cả hai ở chân trời.
      const isSun = sunHeight >= 0;
      discDirection(isSun ? sunAngle : sunAngle + Math.PI, direction);
      const strength = discStrength(Math.abs(sunHeight));
      sun.intensity = isSun ? 4 * strength : 0.55 * strength;
      if (isSun) sun.color.copy(lowSun).lerp(sunColor, THREE.MathUtils.smoothstep(sunHeight, 0.1, 0.6));
      else sun.color.copy(moonColor);
      // Bám theo người chơi theo từng nấc để bóng đổ không rung.
      sun.target.position.set(Math.round(focus.x / 2) * 2, 0, Math.round(focus.z / 2) * 2);
      sun.position.copy(sun.target.position).addScaledVector(direction, 45);

      const lit = THREE.MathUtils.smoothstep(night, 0.35, 0.75);
      glass.emissiveIntensity = lit * 2.4;
      pool.update(time, focus, LAMP_POWER * lit);
      fireflies.forEach((f, i) => {
        f.points.visible = night > 0.3;
        f.material.opacity = night * (0.5 + 0.5 * Math.sin(time * 1.7 + i * 2.4));
        f.update(time * (0.8 + i * 0.5) + i * 50, focus);
      });
    },
    setShadows(on, mapSize) {
      sun.castShadow = on;
      pool.setShadows(on, mapSize);
      if (sun.shadow.mapSize.x !== mapSize * 2) {
        sun.shadow.mapSize.setScalar(mapSize * 2);
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
      }
    },
  };
}
