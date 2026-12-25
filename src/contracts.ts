import type { DifficultyId, QualityId, ThemeId, ViewMode } from './config';
import type { RouteKind, SymbolId, ToolKind } from './levels';
import type { LevelPlan } from './maze/placement';

/** Ranh giới giữa lõi game (core, player, world) và phần vỏ (ui, audio, storage). */

export interface Settings {
  theme: ThemeId;
  difficulty: DifficultyId;
  view: ViewMode;
  quality: QualityId;
  /** Hệ số nhân, 0.3 đến 2.5, mặc định 1. */
  sensitivity: number;
  /** 0 đến 1. */
  volume: number;
  /** `calm` bỏ lắc đầu, rung camera và thay đổi tầm nhìn khi chạy. */
  motion: 'full' | 'calm';
}

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  theme: 'dungeon', difficulty: 'easy', view: 'third', quality: 'medium', sensitivity: 1, volume: 0.7, motion: 'full',
};

export interface GameRecord {
  seconds: number;
  stars: 1 | 2 | 3;
  /** Đã đạt huy chương Thợ săn. */
  medal?: true;
}

/** Lượt nhanh nhất qua một lối, để phát lại thành bóng mờ. */
export interface GhostRun {
  /** Seed của màn lúc ghi: màn đổi mê cung thì bóng cũ bỏ đi. */
  seed: number;
  seconds: number;
  /** Đường đi do `Recorder` mã hóa. */
  path: string;
}

/** Kỷ lục từng cách thoát của từng màn hành trình; có ít nhất một cách nghĩa là đã qua màn. */
export type Journey = Record<string, Partial<Record<RouteKind, GameRecord>>>;

export interface Storage {
  loadSettings(): Settings;
  saveSettings(settings: Settings): void;
  getRecord(theme: ThemeId, difficulty: DifficultyId): GameRecord | null;
  /** Lưu nếu nhanh hơn kỷ lục cũ; trả về true khi là kỷ lục mới. */
  submit(theme: ThemeId, difficulty: DifficultyId, record: GameRecord): boolean;
  /** Những thứ đã tìm ra: id các trang sổ tay và id màn ẩn. */
  loadFinds(): ReadonlySet<string>;
  /** Trả về true khi vừa tìm ra lần đầu. */
  addFind(id: string): boolean;
  loadJourney(): Journey;
  /** Giữ thời gian nhanh nhất và số sao cao nhất (có thể từ hai lần chơi khác nhau); trả về true khi nhanh hơn kỷ lục cũ của đúng cách thoát đó. */
  submitLevel(levelId: string, route: RouteKind, record: GameRecord): boolean;
  loadGhost(levelId: string, route: RouteKind): GhostRun | null;
  /** Giữ lượt nhanh hơn trong hai lượt cùng seed. */
  saveGhost(levelId: string, route: RouteKind, run: GhostRun): void;
}

export type Screen = 'menu' | 'playing' | 'paused' | 'results';

/** Một cách thoát người chơi đã biết tới. */
export interface Objective { route: RouteKind; text: string; done: boolean }

export interface HudState {
  seconds: number;
  keys: number;
  /** 0 khi màn không dùng chìa khóa: ẩn hàng chìa. */
  totalKeys: number;
  /** Công cụ đang cầm. */
  tool: ToolKind | null;
  /** Việc làm được ngay lúc này bằng phím E, ví dụ "Nhặt rìu"; null thì ẩn. */
  prompt: string | null;
  /** Chỉ gồm các cách thoát đã phát hiện, theo thứ tự phát hiện. */
  objectives: readonly Objective[];
  /** 0..1, hoặc null khi bối cảnh không có đuốc. */
  torch: number | null;
  /** Nguồn sáng đang cầm, để gọi đúng tên khi báo nhiên liệu. */
  light: 'torch' | 'lantern';
  /** Đang bật chế độ tự chạy (phím R hoặc nút trên màn hình). */
  autoRun: boolean;
  /** Đang mang đồ nặng nên không chạy được. */
  heavy: boolean;
  /** Đang thực sự chạy (giữ Shift hoặc tự chạy, và có di chuyển). */
  running: boolean;
  /** Giờ trong ngày 0..24 ở khu vườn, hoặc null khi bối cảnh không có trời. */
  hour: number | null;
}

export interface MinimapState {
  plan: LevelPlan;
  visited: ReadonlySet<number>;
  /** Vị trí theo đơn vị ô (có phần lẻ); tâm ô (x, y) là đúng số nguyên. */
  x: number;
  y: number;
  /** Radian; 0 nhìn về Bắc (-y), tăng ngược chiều kim đồng hồ. */
  yaw: number;
  /** Các cửa ra đã phát hiện. */
  exits: readonly { cell: number; dir: number; route: RouteKind; open: boolean }[];
  /** Cửa then đã gặp; then nằm ở phía `cell`. */
  bolts: readonly { cell: number; dir: number; open: boolean }[];
  /** Mũi tên phấn, vị trí và hướng như x, y, yaw. */
  marks: readonly { x: number; y: number; yaw: number }[];
  /** Công cụ đã nhìn thấy và đang nằm dưới đất, vị trí theo đơn vị ô như x, y. */
  tools: readonly { x: number; y: number; kind: ToolKind }[];
  /** Ô có giếng (hoặc chỗ dây thả xuống khi đang ở dưới hầm) đã nhìn thấy; null nếu chưa. */
  well: number | null;
  /** Bóng của lượt cũ đang đua cùng, vị trí như x, y; null nếu không có ở đây. */
  ghost: { x: number; y: number } | null;
  /** Cần gạt đã nhìn thấy, dựa vào tường phía `dir`. */
  levers: readonly { cell: number; dir: number; symbol: SymbolId; down: boolean }[];
}

export interface ResultState extends GameRecord {
  theme: ThemeId;
  difficulty: DifficultyId;
  newRecord: boolean;
  best: GameRecord;
  parSeconds: number;
  route: RouteKind;
  /** Đã nhờ đom đóm dẫn đường nên số sao bị giới hạn. */
  hinted: boolean;
  /** Mốc của huy chương Thợ săn. */
  medalSeconds: number;
  /** Chậm hơn bóng bao nhiêu giây, số âm là nhanh hơn; null khi không đua hoặc ra bằng lối khác. */
  behindGhost: number | null;
  /** Có bóng của lối vừa đi để đua lại. */
  canRace: boolean;
  /** null khi chơi tự do. */
  journey: {
    levelId: string;
    /** Số cách thoát đã từng dùng, tính cả lần này, và tổng số cách của màn. */
    found: number;
    total: number;
    /** Màn kế tiếp; null khi đây là màn cuối. */
    nextId: string | null;
    /** Lần thắng này vừa mở khóa màn kế tiếp. */
    unlocked: boolean;
  } | null;
}

export interface UiCallbacks {
  /** Lõi game đã nhận cài đặt mới nhất qua onSettings trước lời gọi này. */
  onPlay(): void;
  /** Chơi một màn hành trình đã mở khóa; `rival`: đua với bóng của lối này. */
  onPlayLevel(levelId: string, rival?: RouteKind): void;
  /** Chơi lại màn vừa xong, đua với bóng của lối vừa đi. */
  onRace(): void;
  /** Đổi cảnh nền của menu theo màn hành trình đang chọn. */
  onPreview(theme: ThemeId): void;
  onResume(): void;
  /** Chơi lại đúng mê cung vừa rồi. */
  onRetry(): void;
  /** Mê cung mới, cùng cài đặt; chỉ dùng cho chơi tự do. */
  onNewMaze(): void;
  onMenu(): void;
  /** Bật/tắt tự chạy bằng nút trên HUD. */
  onToggleRun(): void;
  /** Gọi ngay khi người chơi đổi bất kỳ cài đặt nào. */
  onSettings(settings: Settings): void;
}

export interface Ui {
  show(screen: Screen): void;
  /** Đồng bộ các ô chọn khi cài đặt đổi từ bên ngoài (phím V). */
  setSettings(settings: Settings): void;
  /** Bắt đầu một ván: đổi màu theo bối cảnh và hiện tên màn cùng mục tiêu trong vài giây. */
  intro(theme: ThemeId, title: string, text: string): void;
  updateHud(state: HudState): void;
  /** null = ẩn bản đồ. Được gọi khoảng 15 lần/giây. */
  updateMinimap(state: MinimapState | null): void;
  toast(message: string, seconds?: number): void;
  /** Điền kết quả và tự chuyển sang màn hình 'results'. */
  showResults(result: ResultState): void;
  /** Mở sổ tay trong lúc tạm dừng ván đang chơi; đóng lại thì chơi tiếp. */
  openNotebook(): void;
  setLoading(loading: boolean): void;
}

export type SoundEffect = 'key' | 'wood' | 'oil' | 'gate' | 'locked' | 'torchOut' | 'win' | 'click'
  /** Nhặt và đặt công cụ; rìu chém vào cửa gỗ; cửa gỗ vỡ tung; rút then và cửa nặng kẽo kẹt mở. */
  | 'pickup' | 'drop' | 'chop' | 'doorBreak' | 'bolt'
  /** Vạch phấn lên nền; tiếng chuông nhẹ khi xin gợi ý. */
  | 'chalk' | 'hint'
  /** Gạt cần sắt nặng; sai thứ tự nên các cần bật ngược lại; đá nặng nghiến trên nền (cửa đá, tường giả); leo dây thừng. */
  | 'lever' | 'leverReset' | 'stone' | 'climb';

/** Tiếng của con vật; `wings` dùng cho mọi loài biết bay. */
export type CreatureSound = 'rat' | 'ratRun' | 'bats' | 'wings' | 'spider' | 'spiderDrop' | 'crow' | 'owl' | 'rabbit' | 'fox';

export interface Sound {
  /** Phải gọi trong một thao tác của người dùng; gọi nhiều lần không sao. */
  unlock(): void;
  setVolume(volume: number): void;
  startAmbience(theme: ThemeId): void;
  stopAmbience(): void;
  /** 0..1: tiếng lửa theo độ sáng đuốc, gọi mỗi khung hình; 0 = đuốc tắt, bắt đầu âm thanh bóng tối. */
  setFire(level: number): void;
  /** Gió lùa qua khe tường giả: `level` 0..1 (0 = không nghe thấy), `pan` -1 trái .. 1 phải; gọi mỗi khung hình. */
  setDraft(level: number, pan: number): void;
  /** Tiếng đài nước: `distance` tính bằng mét, `pan` từ -1 (trái) tới 1 (phải), `walls` là số lớp tường chắn (có thể lẻ); null khi không có đài nước. */
  setWater(at: { distance: number; pan: number; walls: number } | null): void;
  /** 0 = ban ngày, 1 = đêm hẳn; chỉ dùng ở khu vườn, được gọi mỗi khung hình. */
  setNight(level: number): void;
  setPaused(paused: boolean): void;
  footstep(theme: ThemeId, running: boolean): void;
  play(effect: SoundEffect): void;
  /** Tiếng con vật tại chỗ của nó: `pan` -1 trái .. 1 phải so với hướng nhìn, `distance` tính bằng mét. */
  creature(id: CreatureSound, pan: number, distance: number): void;
}
