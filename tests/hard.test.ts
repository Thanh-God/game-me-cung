import { freeSpec } from '../src/levels';
import { checkLevels } from './levelRules';

/** Mê cung khó sinh lâu nhất nên để riêng file cho chạy song song. */
checkLevels([['hard', freeSpec('hard', 'dungeon')]]);
