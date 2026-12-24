import { DIFFICULTIES, type DifficultyId, type ThemeId } from '../config';
import { freeSpec, LEVELS, type LevelSpec } from '../levels';

/** Một mê cung cụ thể: màn hành trình, mê cung ngẫu nhiên, hoặc hầm dưới giếng của một trong hai. */
export interface Stage {
  seed: number;
  theme: ThemeId;
  spec: LevelSpec;
  minimap: boolean;
  /** null khi chơi tự do. */
  levelId: string | null;
  difficulty: DifficultyId;
  /** Hầm dưới giếng: người chơi tới đây bằng dây và cầm đèn lồng. */
  underground?: boolean;
}

export const freeStage = (seed: number, theme: ThemeId, difficulty: DifficultyId): Stage =>
  ({ seed, theme, difficulty, spec: freeSpec(difficulty, theme), minimap: DIFFICULTIES[difficulty].minimap, levelId: null });

export function journeyStage(levelId: string): Stage | null {
  const level = LEVELS.find((l) => l.id === levelId);
  return level ? { seed: level.seed, theme: level.theme, spec: level, minimap: level.minimap, levelId, difficulty: 'medium' } : null;
}

/** Hầm dưới giếng của một màn; null nếu màn không có giếng. */
export const wellStage = (stage: Stage): Stage | null => (stage.spec.below
  ? { ...stage, seed: (stage.seed ^ 0x3e11) >>> 0, theme: 'dungeon', spec: stage.spec.below, underground: true } : null);
