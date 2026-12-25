import { HIDDEN_LEVEL } from '../src/levels';
import { checkLevels } from './levelRules';

checkLevels([[HIDDEN_LEVEL.id, HIDDEN_LEVEL], [`${HIDDEN_LEVEL.id}, dưới giếng`, HIDDEN_LEVEL.below!]]);
