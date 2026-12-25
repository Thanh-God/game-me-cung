import { freeSpec } from '../src/levels';
import { checkLevels } from './levelRules';

/** Mê cung khó sinh lâu nhất nên chia seed cho hai file chạy song song; nửa kia ở `hard2.test.ts`. */
checkLevels([['hard', freeSpec('hard', 'dungeon')]], 0, 2);
