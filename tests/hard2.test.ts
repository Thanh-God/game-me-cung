import { freeSpec } from '../src/levels';
import { checkLevels } from './levelRules';

checkLevels([['hard', freeSpec('hard', 'dungeon')]], 1, 2);
