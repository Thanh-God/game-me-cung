import { FUEL } from '../config';
import type { FuelKind } from '../maze/placement';

/** Phần logic của đuốc, tách khỏi đồ họa để kiểm thử được. */
export class TorchFuel {
  level = 1;

  constructor(private readonly secondsFull: number) {}

  burn(dt: number) { this.level = Math.max(0, this.level - dt / this.secondsFull); }
  add(kind: FuelKind) { this.level = Math.min(1, this.level + FUEL[kind]); }
  /** Còn chỗ cho ít nhất nửa lượng nhiên liệu; nếu không thì để dành vật phẩm lại. */
  accepts(kind: FuelKind) { return 1 - this.level >= FUEL[kind] / 2; }
  get lit() { return this.level > 0; }

  /** 0 khi tắt; khi còn cháy thì từ 0.22 đến 1. */
  get brightness() { return this.lit ? 0.22 + 0.78 * Math.pow(this.level, 0.7) : 0; }
}
