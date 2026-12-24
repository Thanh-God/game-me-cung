/** Tỉ lệ độ nét theo từng nấc; nấc đầu là đủ nét. */
const SCALES = [1, 0.86, 0.74];
const WINDOW = 40;
/** Dưới 45 khung hình mỗi giây thì coi là trễ. */
const SLOW = 1 / 45;
const SMOOTH = 1 / 55;
const FIRST_WAIT = 15;
const LONGEST_WAIT = 240;

/** Theo dõi nhịp khung hình và chọn độ nét vừa sức máy. */
export class Pace {
  private frames: number[] = [];
  private step = 0;
  private slowWindows = 0;
  private smoothFor = 0;
  /** Phải mượt chừng này giây mới thử nâng lại; mỗi lần thử hỏng thì chờ gấp đôi. */
  private wait = FIRST_WAIT;
  private trying = false;
  private sinceTry = 0;

  get scale() { return SCALES[this.step]; }

  reset() {
    this.frames = [];
    this.step = this.slowWindows = this.smoothFor = 0;
    this.wait = FIRST_WAIT;
    this.trying = false;
  }

  /** Bỏ các khung hình đang đếm dở, ví dụ sau khi tải màn hoặc tạm dừng. */
  skip() {
    this.frames = [];
    this.slowWindows = 0;
  }

  /** Nhận độ dài một khung hình (giây); trả về true nếu độ nét vừa đổi. */
  frame(seconds: number): boolean {
    this.frames.push(seconds);
    if (this.frames.length < WINDOW) return false;
    // Lấy trung vị để một cú giật lẻ không làm mờ hình.
    const typical = this.frames.sort((a, b) => a - b)[WINDOW >> 1];
    this.frames = [];
    // Mức nét mới trụ được một lúc thì coi như nâng thành công.
    if (this.trying && (this.sinceTry += typical * WINDOW) > FIRST_WAIT) this.trying = false;
    if (typical > SLOW) {
      this.smoothFor = 0;
      if (++this.slowWindows < 2 || this.step === SCALES.length - 1) return false;
      this.slowWindows = 0;
      this.step++;
      if (this.trying) this.wait = Math.min(LONGEST_WAIT, this.wait * 2);
      this.trying = false;
      return true;
    }
    this.slowWindows = 0;
    this.smoothFor = typical < SMOOTH ? this.smoothFor + typical * WINDOW : 0;
    if (this.smoothFor < this.wait) return false;
    this.smoothFor = 0;
    if (!this.step) return false;
    this.step--;
    this.trying = true;
    this.sinceTry = 0;
    return true;
  }
}
