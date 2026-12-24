import { DIFFICULTIES, type DifficultyId, type ThemeId } from '../config';
import { freeSpec, LEVELS, type LevelSpec } from '../levels';

/** Một lượt chơi cụ thể: màn hành trình hoặc mê cung ngẫu nhiên. */
export interface Stage {
  seed: number;
  theme: ThemeId;
  spec: LevelSpec;
  minimap: boolean;
  /** null khi chơi tự do. */
  levelId: string | null;
  difficulty: DifficultyId;
}

export const freeStage = (seed: number, theme: ThemeId, difficulty: DifficultyId): Stage =>
  ({ seed, theme, difficulty, spec: freeSpec(difficulty, theme), minimap: DIFFICULTIES[difficulty].minimap, levelId: null });

export function journeyStage(levelId: string): Stage | null {
  const level = LEVELS.find((l) => l.id === levelId);
  return level ? { seed: level.seed, theme: level.theme, spec: level, minimap: level.minimap, levelId, difficulty: 'medium' } : null;
}
