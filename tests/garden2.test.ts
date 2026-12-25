import { freeSpec } from '../src/levels';
import { checkLevels } from './levelRules';

const hard = freeSpec('hard', 'garden');
checkLevels([['vườn khó', hard], ['vườn khó, dưới giếng', hard.below!]]);
