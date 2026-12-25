import * as THREE from 'three';
import { CELL, DAY, LOOK_SPEED, PLAYER, TOOLS, type ViewMode } from '../config';
import type { ToolKind } from '../levels';
import { DX, DY } from '../maze/generate';
import { MazeCollider } from '../maze/collision';
import { distancesFrom } from '../maze/path';
import { FOUNTAIN_RADIUS } from '../world/props/fountain';
import { placePage } from '../maze/pages';
import { HIDDEN_DOOR } from '../levels';
import { createLevel, toolSpot, type LevelPlan } from '../maze/placement';
import { CameraRig } from '../player/CameraRig';
import { CHOP_IMPACT, chopAngle } from '../player/Body';
import { Player } from '../player/Player';
import { createHand, Torch } from '../player/Torch';
import { TorchFuel } from '../player/TorchFuel';
import { dungeonCreatures, gardenCreatures } from '../world/creatures';
import { Items, type Item } from '../world/Items';
import { Props } from '../world/props/Props';
import { createTool } from '../world/props/tools';
import { Marks } from '../world/Marks';
import { Motes } from '../world/Motes';
import { Fireflies, Sparks } from '../world/Sparks';
import { createDungeon } from '../world/themes/dungeon';
import { createGarden } from '../world/themes/garden';
import type { World } from '../world/themes/theme';
import type { Input } from './Input';
import { Objectives, type Stance } from './Objectives';
import { Pool } from './Pool';
import type { Stage } from './stage';

const TURN_SPEED = 2.4;

/** Mọi thứ thuộc về một mê cung: thế giới, nhân vật, camera, vật phẩm. */
export class Level {
  readonly scene = new THREE.Scene();
  readonly plan: LevelPlan;
  readonly rig: CameraRig;
  readonly player: Player;
  readonly fuel: TorchFuel | null;
  readonly items: Items;
  readonly objectives: Objectives;
  readonly props: Props;
  readonly visited = new Set<number>();
  /** Đài nước dẫn tới màn ẩn; null ở mọi màn khác. */
  readonly pool: Pool | null;
  cell: number;
  private readonly world: World;
  private readonly collider: MazeCollider;
  private readonly torch: Torch;
  readonly marks = new Marks();
  readonly sparks = new Sparks();
  private readonly fireflies = new Fireflies();
  private readonly motes: Motes;
  private readonly creatures: ReturnType<typeof dungeonCreatures>;
  /** Ánh sáng nhẹ từ phía sau để lưng nhân vật không chìm thành khối đen. */
  private readonly fill = new THREE.PointLight(0xc4b4c8, 0, 3.2, 1.2);
  private readonly viewTool = new THREE.Group();
  private shownTool: ToolKind | null = null;
  private time = 0;

  /** Số ô đường đi từ tường giả tới từng ô, để tính tiếng gió; null nếu màn không có. */
  private draftMap: Int32Array | null = null;

  /** `page`: còn trang sổ tay chưa nhặt. `sky`: màu trời trên miệng giếng khi đây là hầm dưới giếng. */
  constructor(readonly stage: Stage, camera: THREE.PerspectiveCamera, view: ViewMode, page = false, sky = new THREE.Color(0xcfe6ff)) {
    const { seed, spec } = stage;
    const dungeon = stage.theme === 'dungeon';
    this.plan = createLevel(seed, spec);
    const { maze, start } = this.plan;
    this.collider = new MazeCollider(maze);
    for (const tool of this.plan.tools) {
      const { x, z } = toolSpot(this.plan, tool);
      this.collider.block(x, z, 0.26);
    }
    if (spec.hour !== undefined) this.time = DAY.seconds * (((spec.hour - DAY.startHour + 24) % 24) / 24);
    this.world = dungeon ? createDungeon(this.plan, this.scene) : createGarden(this.plan, this.scene, spec.still ? this.time : null);
    this.items = new Items(this.plan, page ? placePage(this.plan) : null);
    // Dây buông sát một bức tường của ô đầu, để giữa ô còn chỗ đứng.
    const side = [0, 1, 2, 3].find((d) => maze.hasWall(start, d))!;
    const rope = stage.underground ? { x: (maze.x(start) + DX[side] * 0.2) * CELL, z: (maze.y(start) + DY[side] * 0.2) * CELL, sky } : null;
    this.objectives = new Objectives(this.plan, rope);
    this.props = new Props(this.plan, this.world, this.objectives, rope);
    const [spring] = this.props.springs;
    this.pool = stage.levelId === HIDDEN_DOOR && spring ? new Pool(spring.x, spring.z) : null;
    this.mapDraft();
    this.motes = dungeon ? new Motes(90, 0xffa060, 0.035, 0.5) : new Motes(70, 0xfff2b0, 0.05, 0.6);
    this.creatures = (dungeon ? dungeonCreatures : gardenCreatures)(this.plan, this.world.wallHeight);
    this.scene.add(this.world.group, this.items.group, this.props.group, this.motes.points, this.creatures.group,
      this.marks.mesh, this.sparks.points, this.fireflies.points);
    for (const solid of this.props.solids) this.collider.block(...solid);

    this.player = new Player(this.collider);
    this.player.position.set(maze.x(start) * CELL, 0, maze.y(start) * CELL);
    this.scene.add(this.player.model);

    this.rig = new CameraRig(camera, this.collider, this.world.ceiling ? this.world.wallHeight : 20);
    this.rig.setView(view, true);
    this.rig.yaw = this.player.heading = -maze.exits(start)[0] * (Math.PI / 2);

    this.fuel = dungeon ? new TorchFuel(spec.torchSeconds) : null;
    this.torch = new Torch(this.light);
    this.player.body.hand.add(this.torch.held.group);
    this.enter();
    this.scene.add(this.torch.light, this.fill);
    this.cell = start;
    this.visited.add(start);
  }

  /** Nguồn sáng đang cầm. */
  get light() { return this.stage.theme === 'dungeon' && !this.stage.underground ? 'torch' : 'lantern'; }

  /** Camera và đồ cầm tay theo người chơi vào mê cung này. */
  enter() {
    const { camera } = this.rig;
    camera.add(this.torch.viewModel, this.viewTool);
    this.scene.add(camera);
  }

  /** Rời đi mà vẫn giữ nguyên mê cung để còn quay lại. */
  leave() { this.rig.camera.remove(this.torch.viewModel, this.viewTool); }

  /** Đứng cạnh giếng, quay mặt ra ngoài, sau khi leo dây lên. */
  standByWell() {
    const { maze, well } = this.plan;
    if (!well) return;
    this.player.position.set(maze.x(well.cell) * CELL, 0, maze.y(well.cell) * CELL + 1.7);
    this.rig.yaw = this.player.heading = Math.PI;
  }

  /** Mở cửa then làm đổi đường đi nên phải đo lại. */
  private mapDraft() {
    const crack = this.plan.routes.find((r) => r.kind === 'secret');
    if (crack) this.draftMap = distancesFrom(this.plan.maze, crack.cell);
  }

  /** Gió lùa từ tường giả: nghe rõ dần khi tới gần theo đường đi. */
  get draft() {
    const crack = this.plan.routes.find((r) => r.kind === 'secret');
    if (!crack || !this.draftMap) return { level: 0, pan: 0, x: 0, z: 0 };
    const { maze } = this.plan;
    const dx = (maze.x(crack.cell) + DX[crack.dir] / 2) * CELL - this.player.position.x;
    const dz = (maze.y(crack.cell) + DY[crack.dir] / 2) * CELL - this.player.position.z;
    const level = Math.max(0, 1 - this.draftMap[this.cell] / 5) ** 1.5;
    const away = Math.max(1, Math.hypot(dx, dz));
    // `x`, `z`: hướng gió thổi, từ khe tường ra phía người chơi.
    return { level, pan: (dx * Math.cos(this.rig.yaw) - dz * Math.sin(this.rig.yaw)) / away, x: (-dx / away) * level, z: (-dz / away) * level };
  }

  /** Đài nước gần nhất: cách bao xa, ở bên nào so với hướng nhìn và bị mấy lớp tường chắn. */
  get water() {
    const here = this.player.position;
    let nearest: { distance: number; pan: number; walls: number } | null = null;
    for (const p of this.props.springs) {
      const dx = p.x - here.x;
      const dz = p.z - here.z;
      const distance = Math.hypot(dx, dz);
      if (nearest && nearest.distance <= distance) continue;
      const away = Math.max(1, distance);
      // Dò tới giữa và hai mép bể để tiếng đổi dần khi đi qua góc hàng rào.
      const walls = [-FOUNTAIN_RADIUS, 0, FOUNTAIN_RADIUS]
        .reduce((sum, s) => sum + this.collider.wallsBetween(here, { x: p.x - (dz / away) * s, z: p.z + (dx / away) * s }), 0) / 3;
      nearest = { distance, pan: (dx * Math.cos(this.rig.yaw) - dz * Math.sin(this.rig.yaw)) / away, walls };
    }
    return nearest;
  }

  setShadows(size: number) {
    this.world.setShadows(size > 0, Math.max(size, 256));
    this.torch.setShadows(size > 0, Math.max(size, 256));
  }

  private setNightLights(on: boolean) {
    if (this.fuel) return;
    for (const l of [...this.world.nightLights, this.torch.light, this.fill]) l.visible = on;
  }

  /** Dịch sẵn shader cho cả lúc sáng lẫn lúc tối để không khựng khi trời chuyển tối. */
  compile(renderer: THREE.WebGLRenderer) {
    this.world.prepare?.(renderer);
    for (const on of [true, false]) {
      this.setNightLights(on);
      renderer.compile(this.scene, this.rig.camera);
      // Vẽ nháp một khung sau màn hình tải để chuẩn bị cả shader đổ bóng.
      this.torch.light.shadow.needsUpdate = true;
      renderer.render(this.scene, this.rig.camera);
    }
    this.setNightLights(this.night > 0.02);
  }

  get theme() { return this.stage.theme; }
  get stance(): Stance {
    const { x, z } = this.player.position;
    return { x, z, cell: this.cell, yaw: this.rig.yaw };
  }

  /** Điểm trên nền phía trước nhân vật, không xuyên tường. */
  private ahead(distance: number, angle = 0) {
    const { x, z } = this.player.position;
    const a = this.rig.yaw + angle;
    const to = { x: x - Math.sin(a) * distance, z: z - Math.cos(a) * distance };
    const f = this.collider.clearFraction({ x, z }, to, 0.1);
    return { x: x + (to.x - x) * f, z: z + (to.z - z) * f };
  }

  /** Chỗ trống gần chân để đặt công cụ mà không lồng vào tường hay đồ đạc. */
  dropSpot() {
    for (const distance of [0.6, 0, 0.9, 1.3]) {
      for (const angle of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
        const spot = this.ahead(distance, angle);
        if (this.collider.fits(spot.x, spot.z, 0.46)) return spot;
      }
    }
    return { x: this.plan.maze.x(this.cell) * CELL, z: this.plan.maze.y(this.cell) * CELL };
  }

  /** Vẽ hoặc xóa mũi tên phấn ngay trước mặt. */
  chalk() {
    const { x, z } = this.player.position;
    const front = this.ahead(0.8);
    // Đồ đạc che mất chỗ trước mặt thì vẽ dưới chân.
    const spot = this.collider.fits(front.x, front.z, 0.2) ? front : { x, z };
    return this.marks.toggle({ ...spot, yaw: this.rig.yaw });
  }

  /** Xem các mũi tên phấn quanh đài nước đã đúng chưa. */
  checkPool() {
    const { pool } = this;
    const change = pool?.check(this.marks.list, this.night) ?? null;
    if (pool && change === 'open') {
      this.props.drain();
      this.objectives.pool = pool;
      this.sparks.burst(pool.x, 0.9, pool.z, 0x8fc0ff, 60, 2.6, 1.5);
    }
    return change;
  }

  /** Cho đom đóm bay dọc các ô này, bắt đầu từ chỗ người chơi. */
  lead(path: number[]) {
    const { x, z } = this.player.position;
    this.fireflies.show([{ x, z }, ...path.slice(1).map((c) => ({ x: this.plan.maze.x(c) * CELL, z: this.plan.maze.y(c) * CELL }))]);
  }

  /** Bắt đầu một nhát chém nếu tay đang rảnh. */
  startChop() { if (this.player.swing >= 1) this.player.swing = 0; }

  /** Tiếng động lớn làm con vật quanh đó hoảng loạn. */
  makeNoise() { this.creatures.alarm(TOOLS.noise); }

  /** Tiến nhát chém đang dở; trả về true đúng lúc lưỡi rìu chạm cửa. */
  private advanceSwing(dt: number) {
    const { player } = this;
    if (player.swing >= 1) return false;
    const before = player.swing;
    player.swing = Math.min(1, before + dt / TOOLS.chopSeconds);
    return before < CHOP_IMPACT && player.swing >= CHOP_IMPACT;
  }

  /** Đồng bộ công cụ trên tay nhân vật và ở góc nhìn thứ nhất. */
  private showTool(dt: number, swing: number) {
    const kind = this.objectives.held?.kind ?? null;
    const { viewTool, player, rig } = this;
    if (kind !== this.shownTool) {
      this.shownTool = kind;
      for (const holder of [player.body.offhand, viewTool]) {
        holder.traverse((o) => {
          const m = o as THREE.Mesh;
          m.geometry?.dispose();
          for (const material of m.material ? [m.material].flat() : []) material.dispose();
        });
        holder.clear();
      }
      if (kind) {
        player.body.offhand.add(createTool(kind));
        const hand = createHand(0.3);
        hand.scale.x = -1;
        viewTool.add(createTool(kind, 0.4), hand);
        viewTool.scale.setScalar(0.5);
        viewTool.position.y = -0.6;
      }
    }
    viewTool.visible = rig.firstPerson && kind !== null;
    if (!viewTool.visible) return;
    const chop = chopAngle(player.swing);
    const x = Math.min(0.2, 0.14 * rig.camera.aspect);
    const y = -0.2 + Math.abs(Math.sin(swing)) * 0.007 + Math.max(0, chop) * 0.05;
    viewTool.position.set(-x - Math.sin(swing) * 0.006 + Math.max(0, -chop) * 0.12, viewTool.position.y + (y - viewTool.position.y) * (1 - Math.exp(-dt * 14)), -0.32 - Math.max(0, -chop) * 0.12);
    viewTool.rotation.set(-0.25 + chop * 0.75, 0.1, 0.12);
  }

  /** 0 ban ngày, 1 đêm hẳn; luôn 0 trong hầm ngục. */
  get night() { return this.world.daylight?.night ?? 0; }
  get hour() { return this.world.daylight?.hour ?? null; }
  /** Đang thực sự chạy, không chỉ giữ phím. */
  get running() { return this.player.speed > PLAYER.walkSpeed * 1.12; }

  /** Tiến một bước thời gian; trả về vật phẩm vừa nhặt. */
  update(dt: number, input: Input | null, sensitivity: number): { picked: Item[]; chopped: boolean } {
    this.time += dt;
    const { player, rig } = this;
    if (input) {
      const look = input.takeLook();
      rig.look(look.x * LOOK_SPEED * sensitivity - input.turn * TURN_SPEED * dt, look.y * LOOK_SPEED * sensitivity);
    }
    const { heavy } = this.objectives;
    const chopped = this.advanceSwing(dt);
    player.update(dt, input?.move() ?? { x: 0, y: 0 }, (input?.running ?? false) && !heavy, rig.yaw,
      (rig.view === 'first' || player.swing < 1) && input !== null, heavy ? TOOLS.heavy : 1);
    this.cell = this.collider.cellAt(player.position.x, player.position.z);
    this.visited.add(this.cell);
    if (input) this.objectives.notice(this.stance);
    for (const { cell, dir } of this.props.update(dt)) {
      this.collider.open(cell, dir);
      this.sparks.burst((this.plan.maze.x(cell) + DX[dir] / 2) * CELL, 1.4, (this.plan.maze.y(cell) + DY[dir] / 2) * CELL, 0x8a7a62, 36, 1.4, 1.5, 1.1);
      if (this.plan.maze.neighbor(cell, dir) < 0) continue;
      this.plan.maze.carve(cell, dir);
      this.creatures.remap();
      this.mapDraft();
    }

    const swing = player.travelled * 2.5;
    const effort = Math.min(1, player.speed / PLAYER.walkSpeed);
    rig.update(dt, player.position, Math.sin(swing * 2) * 0.025 * effort, this.running);
    player.model.visible = rig.bodyVisible;

    this.world.update(this.time, dt, player.position);
    if (input) this.fuel?.burn(dt);
    // Đèn lồng ở khu vườn tự thắp khi trời tối.
    const brightness = this.fuel ? this.fuel.brightness : THREE.MathUtils.smoothstep(this.night, 0.3, 0.7);
    const dark = this.fuel ? 1 - brightness : 0;
    this.creatures.glow(this.fuel ? dark : this.night);
    this.creatures.update(this.time, dt, player.position, this.cell, this.running, dark, this.night);
    this.torch.viewModel.visible = rig.firstPerson;
    const { draft } = this;
    this.torch.wind.set(draft.x, draft.z).multiplyScalar(0.7);
    this.torch.update(this.time, dt, brightness, swing);
    this.showTool(dt, swing);
    this.placeTorchLight(this.torch.light);
    this.fill.intensity = rig.bodyVisible ? (this.fuel ? 0.5 : 0) + 1.7 * brightness : 0;
    this.fill.position.copy(rig.camera.position).lerp(player.position, 0.45).setY(1.9);
    this.setNightLights(this.night > 0.02);
    this.motes.update(this.time, player.position);
    if (!this.fuel) this.motes.material.opacity = 0.6 * (1 - this.night);
    const picked = this.items.update(this.time, player.position, (kind) =>
      input !== null && (kind === 'key' || kind === 'page' || (this.fuel?.accepts(kind) ?? false)));
    for (const { kind, mesh } of picked) {
      if (kind !== 'key' && kind !== 'page') this.fuel?.add(kind);
      const { x, y, z } = mesh.position;
      this.sparks.burst(x, y, z, kind === 'key' ? 0xffc858 : kind === 'page' ? 0xa8ccff : 0xff7a28, 34, 2.4);
    }
    this.sparks.update(dt);
    this.fireflies.update(this.time, dt);
    return { picked, chopped };
  }

  /** Tiếng con vật trong bước vừa rồi, tính theo hướng đang nhìn. */
  *cries() {
    const { player, rig } = this;
    for (const { id, x, z } of this.creatures.cries) {
      const dx = x - player.position.x;
      const dz = z - player.position.z;
      const distance = Math.hypot(dx, dz);
      const pan = (dx * Math.cos(rig.yaw) - dz * Math.sin(rig.yaw)) / Math.max(distance, 1);
      yield { id, pan, distance };
    }
  }

  private placeTorchLight(light: THREE.PointLight) {
    const { position, heading } = this.player;
    const right = 0.3;
    const ahead = 0.4;
    const target = {
      x: position.x + Math.cos(heading) * right - Math.sin(heading) * ahead,
      z: position.z - Math.sin(heading) * right - Math.cos(heading) * ahead,
    };
    // Không để đèn lọt vào trong tường khi đứng sát.
    const f = this.collider.clearFraction(position, target, 0.15);
    light.position.set(position.x + (target.x - position.x) * f, this.fuel ? 1.95 : 1.45, position.z + (target.z - position.z) * f);
  }

  dispose() {
    const { camera } = this.rig;
    this.leave();
    const free = (root: THREE.Object3D) => root.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      for (const material of m.material ? [m.material].flat() : []) material.dispose();
      if (o instanceof THREE.InstancedMesh) o.dispose();
      if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose();
      if (o instanceof THREE.DirectionalLight || o instanceof THREE.PointLight) o.dispose();
    });
    free(this.scene);
    free(this.torch.viewModel);
    free(this.viewTool);
    if (camera.parent === this.scene) this.scene.remove(camera);
  }
}
