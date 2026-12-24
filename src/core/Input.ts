const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Space', 'KeyE', 'KeyQ', 'KeyF', 'KeyH']);

/** Phím phải giữ để có tác dụng. */
const HOLD_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);

/** Bước chuột lớn hơn mức này trong một sự kiện là số giả của trình duyệt. */
const MAX_JUMP = 250;
/** Khi phải giữ và kéo chuột thì quãng kéo ngắn, nên xoay nhanh hơn. */
const DRAG_SCALE = 2.5;

export interface InputEvents {
  onKey(code: string): void;
  /** Con trỏ vừa được thả (thường do người chơi bấm Esc). */
  onUnlock(): void;
  /** Trình duyệt không cho khóa con trỏ. */
  onLockFailed(): void;
}

export class Input {
  /** Chỉ nhận chuột và phím di chuyển khi đang chơi. */
  enabled = false;
  private readonly down = new Set<string>();
  private lookX = 0;
  private lookY = 0;
  private dragging = false;
  private mouseActing = false;
  private wantLock = false;
  /** Bỏ qua chuột ngay sau khi khóa con trỏ, vì trình duyệt hay báo một bước nhảy giả. */
  private ignoreUntil = 0;
  /** Chế độ tự chạy, bật/tắt bằng phím R hoặc nút trên màn hình. */
  autoRun = false;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly events: InputEvents) {
    window.addEventListener('keydown', (e) => {
      // Ctrl+R, Alt+F... là lệnh của trình duyệt, không phải của game.
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (this.enabled && GAME_KEYS.has(e.code)) e.preventDefault();
      if (!e.repeat) {
        this.down.add(e.code);
        events.onKey(e.code);
      } else if (this.enabled && HOLD_KEYS.has(e.code)) {
        // Phím được giữ từ trước khi tạm dừng: vẫn tính là đang giữ.
        this.down.add(e.code);
      }
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.reset());
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.enabled || e.button !== 0) return;
      this.dragging = true;
      if (!this.locked) this.lock();
      else {
        // Đang khóa con trỏ thì bấm chuột cũng là tương tác, giống phím E.
        this.mouseActing = true;
        events.onKey('KeyE');
      }
    });
    window.addEventListener('pointerup', () => {
      this.dragging = false;
      this.mouseActing = false;
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.enabled || !(this.locked || this.dragging)) return;
      // Một số trình duyệt thỉnh thoảng báo bước nhảy khổng lồ; bỏ qua chúng.
      if (e.timeStamp < this.ignoreUntil || Math.abs(e.movementX) > MAX_JUMP || Math.abs(e.movementY) > MAX_JUMP) return;
      const scale = this.locked ? 1 : DRAG_SCALE;
      this.lookX += e.movementX * scale;
      this.lookY += e.movementY * scale;
    });
    document.addEventListener('pointerlockchange', () => {
      this.ignoreUntil = performance.now() + 100;
      if (!this.locked) events.onUnlock();
      // Khóa được cấp muộn, khi người chơi đã tạm dừng: trả lại chuột ngay.
      else if (!this.wantLock) document.exitPointerLock();
    });
  }

  get locked() { return document.pointerLockElement === this.canvas; }

  async lock() {
    this.wantLock = true;
    try {
      await this.canvas.requestPointerLock();
    } catch {
      this.events.onLockFailed();
    }
  }

  unlock() {
    this.wantLock = false;
    if (this.locked) document.exitPointerLock();
  }

  reset() {
    this.down.clear();
    this.dragging = this.mouseActing = false;
    this.lookX = this.lookY = 0;
  }

  /** Hướng đi: x sang phải, y tiến tới; độ dài tối đa 1. */
  move() {
    if (!this.enabled) return { x: 0, y: 0 };
    const axis = (a: string[], b: string[]) => Number(a.some((k) => this.down.has(k))) - Number(b.some((k) => this.down.has(k)));
    const x = axis(['KeyD'], ['KeyA']);
    const y = axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']);
    const l = Math.hypot(x, y) || 1;
    return { x: x / l, y: y / l };
  }

  /** Mũi tên trái/phải để xoay khi không dùng chuột. */
  get turn() { return this.enabled ? Number(this.down.has('ArrowLeft')) - Number(this.down.has('ArrowRight')) : 0; }
  /** Đang giữ phím tương tác. */
  get acting() { return this.enabled && (this.mouseActing || this.down.has('KeyE')); }
  get running() { return this.autoRun || this.down.has('ShiftLeft') || this.down.has('ShiftRight'); }

  takeLook() {
    const look = { x: this.lookX, y: this.lookY };
    this.lookX = this.lookY = 0;
    return look;
  }
}
