import * as THREE from 'three';

/** Vài đèn thật phục vụ nhiều ngọn đuốc/đèn vườn: luôn nằm ở những chỗ gần người chơi nhất. */
export class LampPool {
  readonly lights: THREE.PointLight[];
  private readonly slots: (THREE.Vector3 | null)[];

  constructor(private readonly lamps: THREE.Vector3[], count: number, color: number, range: number, private readonly flicker: number) {
    this.lights = Array.from({ length: count }, () => {
      const l = new THREE.PointLight(color, 0, range, 1.6);
      // Tường đứng yên nên bóng chỉ cần vẽ lại khi đèn đổi chỗ; nhờ vậy ánh sáng không lọt qua tường.
      l.shadow.autoUpdate = false;
      l.shadow.mapSize.setScalar(256);
      l.shadow.bias = -0.01;
      l.shadow.camera.near = 0.1;
      l.shadow.camera.far = range;
      return l;
    });
    this.slots = this.lights.map(() => null);
  }

  update(time: number, focus: THREE.Vector3, power: number) {
    const count = this.lights.length;
    const near = this.lamps
      .map((p) => ({ p, d: Math.hypot(p.x - focus.x, p.z - focus.z) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, count + 1);
    const limit = near[count]?.d ?? 100;
    const wanted = near.slice(0, count);
    this.slots.forEach((lamp, i) => { if (lamp && !wanted.some((n) => n.p === lamp)) this.slots[i] = null; });
    for (const { p } of wanted) {
      if (this.slots.includes(p)) continue;
      const free = this.slots.indexOf(null);
      this.slots[free] = p;
      this.lights[free].position.copy(p);
      this.lights[free].shadow.needsUpdate = true;
    }
    this.lights.forEach((l, i) => {
      const lamp = this.slots[i];
      const distance = wanted.find((n) => n.p === lamp)?.d ?? limit;
      // Mờ dần về 0 khi sắp nhường đèn cho chỗ khác, tránh nháy đột ngột.
      const fade = THREE.MathUtils.clamp((limit - distance) / 2.5, 0, 1);
      const phase = lamp ? lamp.x * 3.1 + lamp.z * 1.7 : 0;
      l.intensity = power * fade * (1 - this.flicker + this.flicker * Math.sin(time * 9 + phase) * Math.sin(time * 5.3 + phase));
    });
  }

  setShadows(on: boolean, mapSize: number) {
    for (const l of this.lights) {
      // Tốn gần gấp đôi thời gian vẽ trên GPU tích hợp nên chỉ dùng ở mức đồ họa cao.
      l.castShadow = on && mapSize >= 1024;
      l.shadow.needsUpdate = true;
    }
  }
}
