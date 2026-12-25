/** Dáng đứng của người chơi tại một thời điểm; `below`: đang ở hầm dưới giếng. */
export interface Pose { x: number; z: number; heading: number; below: boolean }

/** Số giây giữa hai mẫu. */
const STEP = 0.2;
/** Lượt dài hơn mức này thì không giữ, để khỏi chiếm chỗ lưu tiến trình. */
export const MAX_SECONDS = 900;
/** Mỗi mẫu: x và z tính bằng centimet (2 byte mỗi số), hướng, và cờ ở dưới hầm. */
const BYTES = 6;
const TURN = Math.PI * 2;
/** Hai mẫu cách xa hơn mức này là vừa đổi chỗ chứ không phải đi bộ. */
const LEAP = 3;

/** Ghi lại đường đi của một lượt chơi theo đồng hồ của ván. */
export class Recorder {
  private readonly poses: Pose[] = [];

  sample(seconds: number, { x, z, heading, below }: Pose) {
    if (seconds > MAX_SECONDS + STEP) return;
    // Đồng hồ nhảy (leo giếng, máy khựng) thì các mẫu bị lỡ đều đứng ở chỗ mới.
    while (this.poses.length * STEP <= seconds) this.poses.push({ x, z, heading, below });
  }

  /** null khi lượt quá dài hoặc chưa có gì. */
  encode(seconds: number): string | null {
    if (!this.poses.length || seconds > MAX_SECONDS) return null;
    const view = new DataView(new ArrayBuffer(this.poses.length * BYTES));
    this.poses.forEach(({ x, z, heading, below }, i) => {
      view.setInt16(i * BYTES, Math.round(x * 100));
      view.setInt16(i * BYTES + 2, Math.round(z * 100));
      view.setUint8(i * BYTES + 4, Math.round((((heading % TURN) + TURN) % TURN) / TURN * 256) % 256);
      view.setUint8(i * BYTES + 5, below ? 1 : 0);
    });
    let text = '';
    for (let i = 0; i < view.byteLength; i++) text += String.fromCharCode(view.getUint8(i));
    return btoa(text);
  }
}

/** Phát lại đường đi đã ghi; bản ghi hỏng thì coi như không có. */
export class Trace {
  private constructor(private readonly view: DataView, private readonly count: number) {}

  static decode(path: string): Trace | null {
    let text: string;
    try { text = atob(path); } catch { return null; }
    if (!text.length || text.length % BYTES) return null;
    const view = new DataView(new ArrayBuffer(text.length));
    for (let i = 0; i < text.length; i++) view.setUint8(i, text.charCodeAt(i));
    return new Trace(view, text.length / BYTES);
  }

  private pose(i: number): Pose {
    const at = Math.min(i, this.count - 1) * BYTES;
    return {
      x: this.view.getInt16(at) / 100, z: this.view.getInt16(at + 2) / 100,
      heading: (this.view.getUint8(at + 4) / 256) * TURN, below: this.view.getUint8(at + 5) === 1,
    };
  }

  /** Dáng đứng lúc `seconds`; quá cuối thì đứng ở mẫu cuối. */
  at(seconds: number): Pose {
    const t = Math.max(0, seconds) / STEP;
    const i = Math.floor(t);
    const [a, b] = [this.pose(i), this.pose(i + 1)];
    if (a.below !== b.below || Math.hypot(b.x - a.x, b.z - a.z) > LEAP) return a;
    const f = t - i;
    const turn = Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading));
    return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, heading: a.heading + turn * f, below: a.below };
  }
}
