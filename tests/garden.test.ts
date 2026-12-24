import { freeSpec } from '../src/levels';
import { checkLevels } from './levelRules';

/** Vườn chơi tự do có giếng, kèm hầm bên dưới. */
const medium = freeSpec('medium', 'garden');
const hard = freeSpec('hard', 'garden');
checkLevels([['vườn vừa', medium], ['vườn khó', hard], ['vườn vừa, dưới giếng', medium.below!], ['vườn khó, dưới giếng', hard.below!]]);
