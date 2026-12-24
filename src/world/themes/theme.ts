import type * as THREE from 'three';
import type { Daylight } from '../daylight';

export interface World {
  group: THREE.Group;
  wallHeight: number;
  ceiling: boolean;
  /** Trạng thái ngày đêm hiện tại; null khi không có trời. */
  readonly daylight: Daylight | null;
  /** Vật liệu cho khung cổng. */
  gateMaterial: THREE.Material;
  /** Chuẩn bị những thứ cần renderer, gọi một lần sau khi dựng. */
  prepare?(renderer: THREE.WebGLRenderer): void;
  update(time: number, dt: number, focus: THREE.Vector3): void;
  /** Đèn chỉ cần khi trời tối; tắt hẳn ban ngày để đỡ tốn thời gian vẽ. */
  readonly nightLights: THREE.Light[];
  setShadows(on: boolean, mapSize: number): void;
}
