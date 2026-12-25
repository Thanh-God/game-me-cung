import { DIFFICULTIES, type DifficultyId, type ThemeId } from './config';

/** Các cách thoát khỏi mê cung. */
export type RouteKind = 'keys' | 'axe' | 'levers' | 'rope' | 'secret';
/** Công cụ cầm ở tay trái, mỗi lần chỉ một món. */
export type ToolKind = 'axe' | 'rope';
/** Ký hiệu khắc trên cần gạt. */
export type SymbolId = 'sun' | 'moon' | 'star' | 'wave';

export const ROUTE_LABELS: Record<RouteKind, string> = {
  keys: 'Cổng sắt', axe: 'Cửa gỗ', levers: 'Cửa đá', rope: 'Đáy giếng', secret: 'Lối bí mật',
};
export const TOOL_LABELS: Record<ToolKind, string> = { axe: 'Rìu', rope: 'Dây thừng' };
export const SYMBOL_LABELS: Record<SymbolId, string> = { sun: 'Mặt trời', moon: 'Mặt trăng', star: 'Ngôi sao', wave: 'Con sóng' };

/** Những gì bộ sinh mê cung cần biết. */
export interface LevelSpec {
  size: number;
  /** Số chìa khóa, chỉ dùng khi có cách thoát `keys`. */
  keys: number;
  /** Số giây một ngọn đuốc đầy cháy được. */
  torchSeconds: number;
  fuel: boolean;
  routes: RouteKind[];
  /** Số phòng rộng. */
  rooms: number;
  /** Số cửa then làm đường tắt. */
  bolts: number;
  /** Số cần gạt, chỉ dùng khi có cách thoát `levers`. */
  levers?: number;
  /** Giờ bắt đầu ở khu vườn, nếu khác mặc định. */
  hour?: number;
  /** Giữ nguyên giờ bắt đầu, trời không bao giờ sáng. */
  still?: boolean;
  /** Ký hiệu trên cửa đá đã mòn: thứ tự gạt cần phải tìm ở nơi khác. */
  worn?: boolean;
  /** Hầm ngục dưới đáy giếng, bắt buộc khi có cách thoát `rope`; hầm chỉ có đúng một lối ra. */
  below?: LevelSpec;
}

export interface JourneyLevel extends LevelSpec {
  /** Dùng làm khóa lưu tiến trình, không đổi sau khi phát hành. */
  id: string;
  name: string;
  /** Một câu gợi ý hiện ở màn chọn. */
  idea: string;
  theme: ThemeId;
  seed: number;
  minimap: boolean;
}

/** Hành trình: qua một màn bằng bất kỳ cách nào thì mở màn kế tiếp. */
export const LEVELS: readonly JourneyLevel[] = [
  {
    id: 'vuon-nhap-mon', name: 'Vườn nhập môn', theme: 'garden', seed: 2, minimap: true,
    idea: 'Tìm đủ chìa khóa để mở cổng sắt.',
    size: 8, keys: 2, torchSeconds: 90, fuel: false, routes: ['keys'], rooms: 1, bolts: 0,
  },
  {
    id: 'kho-cui', name: 'Kho củi bỏ hoang', theme: 'dungeon', seed: 127, minimap: true,
    idea: 'Không phải cánh cửa nào cũng cần chìa. Thử lần theo vụn gỗ.',
    size: 10, keys: 3, torchSeconds: 90, fuel: true, routes: ['keys', 'axe'], rooms: 2, bolts: 0,
  },
  {
    id: 'thanh-co', name: 'Thành cổ', theme: 'dungeon', seed: 82, minimap: true,
    idea: 'Cửa then chỉ mở được từ một phía, nhưng mở rồi thì thành đường tắt.',
    size: 12, keys: 4, torchSeconds: 80, fuel: true, routes: ['keys', 'axe'], rooms: 3, bolts: 2,
  },
  {
    id: 'vuon-tuong', name: 'Vườn tượng', theme: 'garden', seed: 14, minimap: true,
    idea: 'Những cần gạt nghe theo một thứ tự. Nhớ đường bằng các bức tượng.',
    size: 12, keys: 4, torchSeconds: 90, fuel: false, routes: ['keys', 'levers'], levers: 3, rooms: 4, bolts: 0,
  },
  {
    id: 'gieng-co', name: 'Giếng cổ', theme: 'garden', seed: 2, minimap: true,
    idea: 'Giữa vườn có một cái giếng cạn. Dưới đó không chỉ có bóng tối.',
    size: 12, keys: 4, torchSeconds: 90, fuel: false, routes: ['keys', 'rope'], rooms: 2, bolts: 1,
    below: { size: 8, keys: 0, torchSeconds: 80, fuel: true, routes: ['levers'], levers: 3, rooms: 1, bolts: 0 },
  },
  {
    id: 'hanh-lang-gio', name: 'Hành lang gió', theme: 'dungeon', seed: 2, minimap: true,
    idea: 'Hầm kín mà vẫn có gió. Gió từ đâu tới?',
    size: 14, keys: 0, torchSeconds: 75, fuel: true, routes: ['levers', 'secret'], levers: 4, rooms: 3, bolts: 2,
  },
  {
    id: 'vuon-nua-dem', name: 'Vườn nửa đêm', theme: 'garden', seed: 5, minimap: true, hour: 21.5,
    idea: 'Đêm nay trời đầy sao. Không có chiếc chìa khóa nào cả.',
    size: 14, keys: 0, torchSeconds: 90, fuel: false, routes: ['axe', 'rope'], rooms: 3, bolts: 2,
    below: { size: 9, keys: 3, torchSeconds: 75, fuel: true, routes: ['keys'], rooms: 1, bolts: 1 },
  },
  {
    id: 'dai-me-cung', name: 'Đại mê cung', theme: 'dungeon', seed: 18, minimap: true,
    idea: 'Bốn lối ra. Lối ngắn nhất không ai chỉ cho bạn.',
    size: 18, keys: 5, torchSeconds: 65, fuel: true, routes: ['keys', 'axe', 'levers', 'secret'], levers: 4, rooms: 4, bolts: 2,
  },
];

/** Màn ẩn, vào từ đài nước của màn đầu tiên; chỉ hiện ở menu sau khi đã tìm ra. */
export const HIDDEN_LEVEL: JourneyLevel = {
  id: 'troi-duoi-nuoc', name: 'Bầu trời dưới nước', theme: 'garden', seed: 41, minimap: false, hour: 0, still: true, worn: true,
  idea: 'Ở đây đêm không bao giờ hết. Cửa đá đã mòn, chỉ còn cuốn sổ là nhớ.',
  size: 13, keys: 0, torchSeconds: 75, fuel: false, routes: ['levers', 'rope'], levers: 4, rooms: 4, bolts: 2,
  below: { size: 9, keys: 0, torchSeconds: 50, fuel: true, routes: ['axe'], rooms: 2, bolts: 0 },
};

/** Màn có đài nước dẫn tới màn ẩn. */
export const HIDDEN_DOOR = LEVELS[0].id;

export const findLevel = (id: string | null) => [...LEVELS, HIDDEN_LEVEL].find((l) => l.id === id);
export const levelNumber = (level: JourneyLevel) => (level === HIDDEN_LEVEL ? LEVELS.length : LEVELS.indexOf(level)) + 1;

/** Chơi tự do: mê cung ngẫu nhiên theo độ khó. */
export function freeSpec(difficulty: DifficultyId, theme: ThemeId): LevelSpec {
  const { size, keys, torchSeconds, axe, bolts } = DIFFICULTIES[difficulty];
  const spec: LevelSpec = { size, keys, torchSeconds, fuel: theme === 'dungeon', routes: ['keys'], rooms: Math.round(size / 6), bolts };
  if (!axe) return spec;
  if (theme === 'dungeon') return { ...spec, routes: ['keys', 'axe', 'levers'], levers: 3 };
  return {
    ...spec, routes: ['keys', 'axe', 'rope'],
    below: { size: Math.round(size / 2), keys: 3, torchSeconds, fuel: true, routes: ['keys'], rooms: 1, bolts: 0 },
  };
}
