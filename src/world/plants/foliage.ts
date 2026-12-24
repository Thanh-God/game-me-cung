import * as THREE from 'three';

/** Thời gian dùng chung cho mọi thứ đung đưa theo gió. */
export const wind = { value: 0 };

/** Vật liệu lá: đung đưa theo gió, và mặt sau sáng như mặt trước thay vì tối sầm. */
export function foliage(source: THREE.MeshStandardMaterial) {
  const material = source.clone();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = wind;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float windTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float phase = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.5;
          float sway = sin(windTime * 1.3 + phase) + 0.5 * sin(windTime * 3.1 + phase * 2.0 + position.y * 2.0 + position.x * 3.0);
          transformed.xz += vec2(0.018, 0.012) * sway * clamp(position.y, 0.0, 1.5);
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
  };
  material.customProgramCacheKey = () => 'foliage';
  return material;
}
