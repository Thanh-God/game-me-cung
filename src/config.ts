export type ThemeId = 'dungeon' | 'garden';
export type DifficultyId = 'easy' | 'medium' | 'hard';
export type ViewMode = 'first' | 'third';
export type QualityId = 'low' | 'medium' | 'high';

export interface Difficulty {
  label: string;
  size: number;
  keys: number;
  /** Số giây một ngọn đuốc đầy cháy được. */
  torchSeconds: number;
  minimap: boolean;
  /** Có thêm cửa gỗ phá được bằng rìu. */
  axe: boolean;
  /** Số cửa then làm đường tắt. */
  bolts: number;
}

export const DIFFICULTIES: Record<DifficultyId, Difficulty> = {
  easy: { label: 'Dễ', size: 10, keys: 3, torchSeconds: 90, minimap: true, axe: false, bolts: 0 },
  medium: { label: 'Vừa', size: 16, keys: 4, torchSeconds: 75, minimap: true, axe: true, bolts: 1 },
  hard: { label: 'Khó', size: 24, keys: 5, torchSeconds: 60, minimap: false, axe: true, bolts: 2 },
};

export const THEME_LABELS: Record<ThemeId, string> = {
  dungeon: 'Hầm ngục cổ',
  garden: 'Khu vườn',
};

/** Kích thước tính bằng mét. */
export const CELL = 4;
export const WALL_THICKNESS = 0.6;
export const PILLAR = 0.8;
/** Bề rộng lọt lòng của mọi loại cửa. */
export const DOORWAY = 2.7;

export const PLAYER = {
  radius: 0.4,
  walkSpeed: 3.6,
  runSpeed: 5.8,
  eyeHeight: 1.62,
};

export const CAMERA = { distance: 3.1, fov: 72, runFov: 80 };

/** Radian xoay trên mỗi pixel chuột, khi độ nhạy là 1. */
export const LOOK_SPEED = 0.0009;

/** Ngày đêm ở khu vườn: một ngày trọn vẹn dài bao nhiêu giây, và bắt đầu lúc mấy giờ. */
export const DAY = { seconds: 360, startHour: 13.5 };

export const FUEL = { wood: 0.35, oil: 1 };
/** Cứ mỗi 5 vật phẩm nhiên liệu thì có 1 bình dầu. */
export const OIL_EVERY = 5;

/** Công cụ: hệ số tốc độ khi mang đồ nặng, số nhát rìu để phá cửa, giây mỗi nhát, tầm nghe tiếng chém, và khoảng từ tâm ô tới gốc cây cắm rìu. */
export const TOOLS = { heavy: 0.85, chops: 5, chopSeconds: 0.75, noise: 15, offset: 1.3 };

/** Giếng: nửa bề rộng thành giếng, tầm với tới dây, và số giây mỗi lần leo, tính vào cả đồng hồ lẫn thời gian chuẩn. */
export const WELL = { radius: 0.95, reach: 2.2, climbSeconds: 3 };

/**
 * Mốc sao, là bội số của thời gian đi bộ theo đường ngắn nhất qua mọi chìa khóa.
 * Người chơi không biết trước đường nên cần nhiều thời gian hơn hẳn mức đó.
 */
export const STARS = { three: 2.2, two: 3.5 };
/** Huy chương Thợ săn: nhanh hơn chừng này lần thời gian chuẩn, tức là phải thuộc đường và biết lúc nào chạy. */
export const MEDAL = 1;
/** Lượng nhiên liệu được rải đủ dùng cho chừng này lần thời gian chuẩn. */
export const FUEL_BUDGET = 3;

/** Gợi ý: mức nhẹ nói hướng; nhấn lần nữa trong `again` giây thì đom đóm dẫn đường và sao bị giới hạn. */
export const HINT = { again: 9, maxStars: 2 as const, nudge: 90 };
