import { HINT } from '../config';

type Stars = 1 | 2 | 3;

/** Luật gợi ý của một ván: lần đầu chỉ nói hướng, nhấn tiếp thì dẫn đường và giới hạn số sao. */
export class Hints {
  /** Đã nhờ đom đóm dẫn đường trong ván này. */
  used = false;
  /** Nhấn lần nữa trước mốc này thì được gợi ý mạnh. */
  private until = 0;

  /** Mục tiêu hoặc lời nhắc cũ không còn, nên lần nhấn sau lại là gợi ý nhẹ. */
  forget() { this.until = 0; }

  /** Người chơi vừa xin gợi ý; `far`: mục tiêu còn cách ít nhất một ô. `warn`: lần đầu bị giới hạn sao. */
  ask(seconds: number, far: boolean): { lead: boolean; warn: boolean } {
    if (!far || !(this.used || seconds < this.until)) {
      this.until = seconds + HINT.again;
      return { lead: false, warn: false };
    }
    const warn = !this.used;
    this.used = true;
    this.until = 0;
    return { lead: true, warn };
  }

  cap(stars: Stars): Stars { return this.used && stars > HINT.maxStars ? HINT.maxStars : stars; }
}
