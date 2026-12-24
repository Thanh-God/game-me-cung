import { LEVELS } from '../src/levels';
import { checkLevels } from './levelRules';

/** Màn 5 đến 7 và hầm dưới giếng; để riêng file cho chạy song song. */
checkLevels(LEVELS.slice(4, 7).flatMap((l) => [[l.id, l] as [string, typeof l], ...(l.below ? [[`${l.id}, dưới giếng`, l.below] as [string, typeof l.below]] : [])]));
