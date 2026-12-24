import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { CAMERA, type QualityId } from '../config';
import { Pace } from './Pace';

const QUALITY: Record<QualityId, { pixelRatio: number; shadows: number; bloom: boolean }> = {
  low: { pixelRatio: 1, shadows: 0, bloom: false },
  medium: { pixelRatio: 1.25, shadows: 512, bloom: false },
  high: { pixelRatio: 1.5, shadows: 1024, bloom: true },
};

// Chặn độ sáng khi đèn ở quá gần bề mặt (dưới khoảng 1.6 m), nếu không tay và tường sát đuốc sẽ cháy trắng.
const FALLOFF = 'max( pow( lightDistance, decayExponent ), 0.01 )';
const chunk = THREE.ShaderChunk.lights_pars_begin;
if (chunk.includes(FALLOFF)) {
  THREE.ShaderChunk.lights_pars_begin = chunk.replace(FALLOFF, 'max( pow( lightDistance, decayExponent ), 2.2 )');
} else {
  console.warn('Không tìm thấy công thức suy giảm ánh sáng; phiên bản three.js có thể đã đổi.');
}

// Bỏ qua đèn không chiếu tới điểm đang tô; mặc định three.js vẫn tính đủ vật liệu cho nó rồi nhân với 0.
const EACH_POINT = /(getPointLightInfo\([\s\S]*?)(RE_Direct\( directLight)/;
const lights = THREE.ShaderChunk.lights_fragment_begin;
if (EACH_POINT.test(lights)) {
  THREE.ShaderChunk.lights_fragment_begin = lights.replace(EACH_POINT, '$1if ( directLight.visible ) $2');
} else {
  console.warn('Không tìm thấy vòng lặp đèn điểm; phiên bản three.js có thể đã đổi.');
}

/** Renderer, camera và hiệu ứng hậu kỳ. */
export class View {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.05, 600);
  private readonly composer: EffectComposer;
  private readonly renderPass: RenderPass;
  private readonly bloom: UnrealBloomPass;
  private quality = QUALITY.high;
  private menuOffset = false;
  private readonly pace = new Pace();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 }));
    this.renderPass = new RenderPass(new THREE.Scene(), this.camera);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.4, 0.55, 1);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  setQuality(id: QualityId) {
    if (this.quality !== QUALITY[id]) this.pace.reset();
    this.quality = QUALITY[id];
    // Không giữ lại cảnh cũ khi thôi dùng hậu kỳ.
    if (!this.quality.bloom) this.renderPass.scene = new THREE.Scene();
    this.resize();
  }

  /** Báo nhịp khung hình lúc đang chơi; `null` khi vừa tải màn hoặc tạm dừng. Mức Cao luôn giữ đủ nét. */
  keepPace(seconds: number | null) {
    if (seconds === null || document.hidden) this.pace.skip();
    else if (!this.quality.bloom && this.pace.frame(seconds)) this.resize();
  }

  get shadowSize() { return this.quality.shadows; }

  setLook(exposure: number, bloomStrength: number) {
    this.renderer.toneMappingExposure = exposure;
    this.bloom.strength = bloomStrength;
  }

  /** Ở menu, đẩy khung cảnh sang phải để không bị bảng chọn che. */
  setMenuOffset(on: boolean) {
    this.menuOffset = on;
    this.resize();
  }

  private resize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const ratio = Math.min(window.devicePixelRatio, this.quality.pixelRatio) * this.pace.scale;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    if (this.menuOffset && w > 900) this.camera.setViewOffset(w, h, -w * 0.18, 0, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  render(scene: THREE.Scene) {
    if (this.quality.bloom) {
      this.renderPass.scene = scene;
      this.composer.render();
    } else {
      this.renderer.render(scene, this.camera);
    }
  }
}
