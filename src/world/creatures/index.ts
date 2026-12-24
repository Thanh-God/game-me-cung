import * as THREE from 'three';
import { CELL } from '../../config';
import { DX, DY } from '../../maze/generate';
import { distancesFrom } from '../../maze/path';
import type { LevelPlan } from '../../maze/placement';
import { createRng, shuffle, type Rng } from '../../maze/rng';
import { wallFaces } from '../MazeMesh';
import { BatColony } from './bats';
import { Bird, Butterfly, type BirdStyle } from './birds';
import { Creatures, type Animal } from './Creatures';
import { GroundAnimal, type GroundStyle } from './ground';
import * as models from './models';
import { Roamer, type Habits } from './Roamer';
import { cobwebs, DropSpider, WallSpider } from './spiders';

/** Cứ chừng này ô thì có một con (hoặc một bầy). */
const CELLS_PER = { rat: 8, bats: 32, wallSpider: 9, dropSpider: 22, web: 4, crow: 9, owl: 14, rabbit: 16, fox: 34, butterfly: 7 };

const RAT: Habits = { walk: 1.5, run: 4.8, shyRadius: 4.2, rest: [0.6, 4], spread: 1.3 };
const RABBIT: Habits = { walk: 1.3, run: 5.6, shyRadius: 5.2, rest: [1.5, 6], spread: 1.2 };
const FOX: Habits = { walk: 1.5, run: 6.2, shyRadius: 6.5, rest: [1, 5], spread: 0.8 };

const RAT_STYLE: GroundStyle = { stride: 5, hop: 0, startled: 'ratRun', idle: 'rat', idleEvery: [9, 30], gathers: true };
const RABBIT_STYLE: GroundStyle = { stride: 1.7, hop: 0.2, startled: 'rabbit' };
const FOX_STYLE: GroundStyle = { stride: 1.6, hop: 0, startled: 'rabbit', idle: 'fox', idleEvery: [14, 34], nightOnly: true };

const CROW: BirdStyle = { nocturnal: false, shyRadius: 5, cry: 'crow', cryEvery: [7, 24], beat: 22, stares: false };
const OWL: BirdStyle = { nocturnal: true, shyRadius: 3.2, cry: 'owl', cryEvery: [8, 22], beat: 13, stares: true };

function habitat(plan: LevelPlan, salt: number) {
  const rng = createRng(plan.seed ^ salt);
  const fromStart = distancesFrom(plan.maze, plan.start);
  const cells = Array.from({ length: plan.maze.size }, (_, i) => i).filter((c) => fromStart[c] > 1 && c !== plan.well?.cell && !plan.routes.some((r) => r.cell === c));
  const count = (per: number) => Math.max(1, Math.round(plan.maze.size / per));
  return { rng, count, spread: (per: number) => shuffle(rng, [...cells]).slice(0, count(per)) };
}

const walkers = (plan: LevelPlan, cells: number[], habits: Habits, style: GroundStyle, rng: Rng, build: (i: number) => models.Beast, add: (o: THREE.Object3D) => void) =>
  cells.map((c, i): Animal => {
    const beast = build(i);
    add(beast.group);
    return new GroundAnimal(beast, new Roamer(plan.maze, c, habits, rng, plan.well?.cell), style, rng);
  });

export function dungeonCreatures(plan: LevelPlan, ceiling: number): Creatures & { glow(dark: number): void } {
  const { maze } = plan;
  const { rng, count, spread } = habitat(plan, 0xba75);
  const objects: THREE.Object3D[] = [];
  const add = (o: THREE.Object3D) => { objects.push(o); };
  const paint = models.createPaint(0xff4a1c);
  const furs = [0x4a3f38, 0x2e2826, 0x5c4a3c];
  const animals = walkers(plan, spread(CELLS_PER.rat), RAT, RAT_STYLE, rng, (i) => {
    const r = models.rat(paint, furs[i % furs.length]);
    r.group.scale.setScalar(1.2 + rng() * 0.45);
    return r;
  }, add);

  for (const cell of spread(CELLS_PER.bats)) {
    const bats = Array.from({ length: 5 + Math.floor(rng() * 4) }, () => models.bat(paint));
    bats.forEach((b) => add(b.group));
    animals.push(new BatColony(maze, cell, bats, ceiling, rng));
  }
  const faces = shuffle(rng, wallFaces(plan));
  faces.slice(0, count(CELLS_PER.wallSpider)).forEach((f) => {
    const s = models.spider(paint);
    s.group.scale.setScalar(0.65 + rng() * 0.5);
    add(s.group);
    animals.push(new WallSpider(s, f, rng, ceiling));
  });
  for (const cell of spread(CELLS_PER.dropSpider)) {
    const s = models.spider(paint);
    s.group.scale.setScalar(1.35);
    const off = () => (rng() < 0.5 ? -0.75 : 0.75);
    const dropper = new DropSpider(s, maze.x(cell) * CELL + off(), maze.y(cell) * CELL + off(), ceiling);
    add(s.group);
    add(dropper.thread);
    animals.push(dropper);
  }
  add(cobwebs(faces.slice(-count(CELLS_PER.web)), ceiling, rng));

  // Càng tối, mắt chúng càng sáng.
  const eye = paint.eyes.color.clone();
  return Object.assign(new Creatures(plan, animals, ...objects), {
    glow(dark: number) { paint.eyes.color.copy(eye).multiplyScalar(0.25 + 2.2 * dark); },
  });
}

export function gardenCreatures(plan: LevelPlan, hedge: number): Creatures & { glow(dark: number): void } {
  const { maze } = plan;
  const { rng, count, spread } = habitat(plan, 0xb12d);
  const objects: THREE.Object3D[] = [];
  const add = (o: THREE.Object3D) => { objects.push(o); };
  const [amber, green, black] = [0xffa81e, 0x9dff6a, 0x0a0a0a].map(models.createPaint);

  const furs = [0x9a7a58, 0xd9d0c4, 0x6f5a48];
  const animals = [
    ...walkers(plan, spread(CELLS_PER.rabbit), RABBIT, RABBIT_STYLE, rng, (i) => models.rabbit(black, furs[i % 3]), add),
    ...walkers(plan, spread(CELLS_PER.fox), FOX, FOX_STYLE, rng, () => models.fox(green), add),
  ];
  const perches = shuffle(rng, wallFaces(plan)).map((f) => {
    const side = (rng() - 0.5) * 2;
    return new THREE.Vector3(f.x + DX[f.dir] * 0.25 + DY[f.dir] * side, hedge + 0.05, f.z + DY[f.dir] * 0.25 + DX[f.dir] * side);
  });
  for (let i = 0; i < count(CELLS_PER.crow); i++) {
    const b = models.crow(black);
    b.group.scale.setScalar(1.25);
    add(b.group);
    animals.push(new Bird(b, perches, CROW, rng));
  }
  for (let i = 0; i < count(CELLS_PER.owl); i++) {
    const b = models.owl(amber);
    b.group.scale.setScalar(1.2);
    add(b.group);
    animals.push(new Bird(b, perches, OWL, rng));
  }
  const petals = [0xf2a03a, 0x6fa8f0, 0xf4e27a, 0xe87aa8];
  spread(CELLS_PER.butterfly).forEach((c, i) => {
    const b = models.butterfly(black, petals[i % petals.length]);
    add(b.group);
    animals.push(new Butterfly(b, maze.x(c) * CELL + (rng() - 0.5) * 0.6, maze.y(c) * CELL + (rng() - 0.5) * 0.6, rng));
  });

  const eyes = [amber, green].map((p) => [p.eyes.color, p.eyes.color.clone()] as const);
  return Object.assign(new Creatures(plan, animals, ...objects), {
    glow(night: number) { for (const [c, base] of eyes) c.copy(base).multiplyScalar(0.3 + 1.1 * night); },
  });
}
