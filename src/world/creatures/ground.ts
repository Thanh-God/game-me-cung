import type { CreatureSound } from '../../contracts';
import type { Rng } from '../../maze/rng';
import { SEE, type Animal, type Surroundings } from './Creatures';
import type { Beast } from './models';
import type { Roamer } from './Roamer';

export interface GroundStyle {
  /** Bước chân: số vòng vung chân trên mỗi mét. */
  stride: number;
  /** Độ cao mỗi cú nhảy; 0 nếu chạy. */
  hop: number;
  startled: CreatureSound;
  idle?: CreatureSound;
  /** Khoảng cách giữa hai lần kêu, giây. */
  idleEvery?: [number, number];
  /** Bạo dạn khi tối: kéo lại gần người chơi thay vì bỏ chạy. */
  gathers?: boolean;
  nightOnly?: boolean;
}

/** Chuột, thỏ, cáo: hình dạng khác nhau nhưng cùng cách di chuyển. */
export class GroundAnimal implements Animal {
  private stride = 0;
  private nextCry: number;
  private present: boolean;

  constructor(private readonly beast: Beast, private readonly body: Roamer, private readonly style: GroundStyle, private readonly rng: Rng) {
    this.nextCry = 2 + rng() * 10;
    this.present = !style.nightOnly;
  }

  update({ dt, time, prey, player, dark, night, cry }: Surroundings) {
    const { beast, body, style, rng } = this;
    const { group, legs, tail } = beast;
    const distance = Math.hypot(body.x - player.x, body.z - player.z);
    // Chỉ xuất hiện hoặc biến mất khi người chơi không thể nhìn thấy.
    if (style.nightOnly && distance > 8 && body.hiddenFrom(prey)) this.present = night > 0.6;
    const startled = body.update(dt, prey, Boolean(style.gathers) && dark > 0.5);
    group.visible = this.present && distance < SEE;
    if (!this.present) return;
    if (startled) cry(style.startled, body);
    this.nextCry -= dt;
    if (this.nextCry <= 0) {
      const [min, max] = style.idleEvery ?? [6, 20];
      this.nextCry = min + rng() * (max - min);
      if (style.idle) cry(style.idle, body);
    }
    if (!group.visible) return;

    this.stride += body.speed * dt * style.stride;
    const phase = this.stride * Math.PI * 2;
    const swing = body.speed ? Math.sin(phase) * 0.75 : 0;
    legs.forEach((l, i) => { l.rotation.x = style.hop ? -Math.abs(swing) * 0.8 : swing * (i ? -1 : 1); });
    const lift = body.speed ? Math.abs(Math.sin(phase / 2)) * style.hop : 0;
    group.position.set(body.x, lift, body.z);
    // Đứng yên thì khịt mũi, nhấp nhô rất nhẹ.
    const sniff = body.speed ? 0 : Math.max(0, Math.sin(time * 1.3 + body.x)) * Math.sin(time * 17) * 0.03;
    group.rotation.set(sniff + (style.hop && body.speed ? Math.cos(phase / 2) * Math.sign(Math.sin(phase / 2)) * 0.18 : 0), body.heading, 0, 'YXZ');
    if (tail) tail.rotation.y = Math.sin(time * (body.speed ? 14 : 2) + body.z) * 0.3;
  }
}
