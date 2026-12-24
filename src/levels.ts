import { DIFFICULTIES, type DifficultyId, type ThemeId } from './config';

/** Các cách thoát khỏi mê cung. */
export type RouteKind = 'keys' | 'axe' | 'levers' | 'rope' | 'secret';
/** Công cụ cầm ở tay trái, mỗi lần chỉ một món. */
export type ToolKind = 'axe' | 'rope' | 'hook' | 'grapple';

export const ROUTE_LABELS: Record<RouteKind, string> = {
  keys: 'Cổng sắt', axe: 'Cửa gỗ', levers: 'Cửa đá', rope: 'Dây thừng', secret: 'Lối bí mật',
};
export const TOOL_LABELS: Record<ToolKind, string> = { axe: 'Rìu', rope: 'Dây thừng', hook: 'Móc sắt', grapple: 'Dây móc' };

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
];

/** Chơi tự do: mê cung ngẫu nhiên theo độ khó. */
export function freeSpec(difficulty: DifficultyId, theme: ThemeId): LevelSpec {
  const { size, keys, torchSeconds, axe, bolts } = DIFFICULTIES[difficulty];
  return { size, keys, torchSeconds, fuel: theme === 'dungeon', routes: axe ? ['keys', 'axe'] : ['keys'], rooms: Math.round(size / 6), bolts };
}
