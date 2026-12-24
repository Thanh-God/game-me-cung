import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const PLANT_IDS = ['oak1', 'oak2', 'oak3', 'pine1', 'pine2', 'maple', 'bloom', 'rock',
  'lily', 'cluster', 'fern', 'clover', 'mushroom', 'grass', 'wisp'] as const;
export type PlantId = (typeof PLANT_IDS)[number];
export type PropId = 'axe' | 'barrel' | 'apples' | 'crate' | 'bucket' | 'vase' | 'bag';

interface Models {
  explorer: { scene: THREE.Group; clips: Map<string, THREE.AnimationClip> };
  props: THREE.Group;
  nature: THREE.Group;
}

let models: Models | null = null;

/** Tải mô hình một lần lúc mở game; hỏng thì game vẫn chạy với hình dựng bằng mã. */
export async function loadModels() {
  if (models) return;
  const loader = new GLTFLoader();
  try {
    const [explorer, props, nature] = await Promise.all([
      loader.loadAsync(new URL('../assets/explorer.glb', import.meta.url).href),
      loader.loadAsync(new URL('../assets/props.glb', import.meta.url).href),
      loader.loadAsync(new URL('../assets/nature.glb', import.meta.url).href),
    ]);
    models = {
      explorer: { scene: explorer.scene, clips: new Map(explorer.animations.map((c) => [c.name, c])) },
      props: props.scene,
      nature: nature.scene,
    };
  } catch (error) {
    console.warn('Không tải được mô hình 3D, dùng hình đơn giản', error);
  }
}

export const explorerModel = () => models?.explorer ?? null;

type Part = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

function partsOf(root: THREE.Object3D | undefined) {
  const parts: Part[] = [];
  root?.traverse((o) => { if (o instanceof THREE.Mesh) parts.push(o); });
  return parts;
}

/** Các mảnh lưới của một đồ vật hoặc một loại cây; rỗng nếu chưa có mô hình. Hình khối dùng chung, đừng sửa. */
export const propParts = (id: PropId) => partsOf(models?.props.getObjectByName(id));
export const plantParts = (id: PlantId) => partsOf(models?.nature.getObjectByName(id));
