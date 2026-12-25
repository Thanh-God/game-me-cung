import type { SymbolId } from './levels';

/** Một trang của sổ tay thất lạc; tranh vẽ nằm ở `ui/notebook.ts`. */
export interface Page {
  /** Dùng làm khóa lưu, không đổi sau khi phát hành. */
  id: string;
  levelId: string;
  /** Giấu trong hầm dưới giếng của màn. */
  below: boolean;
  title: string;
  text: string;
  /** Ký hiệu ghi ở góc trang; số vạch là thứ tự gạt cần ở màn ẩn. */
  corner?: { symbol: SymbolId; strokes: number };
}

const page = (levelId: string, title: string, text: string, corner?: Page['corner'], below = false): Page =>
  ({ id: below ? `${levelId}/gieng` : levelId, levelId, below, title, text, corner });

/** Xếp theo thứ tự trong sổ. */
export const PAGES: readonly Page[] = [
  page('vuon-nhap-mon', 'Dấu phấn', 'Tới ngã rẽ thì vạch một mũi tên. Phấn không chỉ để nhớ đường.'),
  page('kho-cui', 'Vụn gỗ', 'Vụn gỗ rơi thành vệt. Một đầu là cánh cửa, đầu kia là lưỡi rìu.', { symbol: 'star', strokes: 2 }),
  page('thanh-co', 'Then cửa', 'Then chỉ nằm ở một phía. Chịu khó đi vòng, lần sau khỏi phải vòng.'),
  page('vuon-tuong', 'Đếm vạch', 'Một vạch thì gạt trước, nhiều vạch thì gạt sau. Ở đâu cũng vậy.'),
  page('gieng-co', 'Khu vườn đầu tiên', 'Hai chiếc chìa, một đài nước. Tôi đã đi ngang qua mà không nhìn kỹ.', { symbol: 'wave', strokes: 4 }),
  page('gieng-co', 'Ngọn lửa ngả', 'Lửa ngả về phía tôi, mà trước mặt chỉ có tường. Thử đẩy xem.', undefined, true),
  page('hanh-lang-gio', 'Bốn mũi tên', 'Đứng quanh bể, bốn phía cùng chỉ vào mặt nước.', { symbol: 'moon', strokes: 1 }),
  page('vuon-nua-dem', 'Chờ sao', 'Ban ngày nước chỉ khẽ rung. Phải chờ tới khi trời đầy sao.'),
  page('vuon-nua-dem', 'Dưới đáy', 'Nước rút hết. Dưới đáy không phải là đá, mà là trời.', { symbol: 'sun', strokes: 3 }, true),
  page('dai-me-cung', 'Cánh cửa mòn', 'Ở dưới ấy, cửa đá đã mòn hết chữ. May mà tôi có chép vào góc vài trang.'),
];

/** Trang giấu trong một mê cung của hành trình; null nếu không có. */
export const pageAt = (levelId: string | null, below: boolean) => PAGES.find((p) => p.levelId === levelId && p.below === below) ?? null;
