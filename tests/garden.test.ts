import { freeSpec } from '../src/levels';
import { checkLevels } from './levelRules';

/** Vườn chơi tự do có giếng, kèm hầm bên dưới; vườn khó ở `garden2.test.ts`. */
const medium = freeSpec('medium', 'garden');
checkLevels([['vườn vừa', medium], ['vườn vừa, dưới giếng', medium.below!]]);
