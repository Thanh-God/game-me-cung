import { Color } from 'three';
import { loadModels } from '../world/models';
import { CELL, HINT, MEDAL, THEME_LABELS, WELL, type ThemeId } from '../config';
import type { ResultState, Screen, Settings, Sound, Storage, Ui, UiCallbacks } from '../contracts';
import { findLevel, HIDDEN_LEVEL, levelNumber, LEVELS, ROUTE_LABELS, type RouteKind } from '../levels';
import { pageAt, PAGES } from '../notebook';
import { earnsMedal, hundredths, starsFor, type Route } from '../maze/placement';
import { Ghost } from '../player/Ghost';
import { Hints } from './Hints';
import { Input } from './Input';
import { Level } from './Level';
import { freeStage, journeyStage, wellStage, type Stage } from './stage';
import { Recorder, Trace } from './Trace';
import { View } from './View';

const WALK_STEP = 1.4;
const RUN_STEP = 1.9;
const MINIMAP_INTERVAL = 1 / 15;
/** Khoảng cách từ tâm ô về phía cửa ra: đứng sát cửa, và đã bước qua cửa. */
const DOOR_DEPTH = 1;
const OUTSIDE_DEPTH = CELL / 2 + 0.05;
/** Khung hình chậm được chia thành nhiều bước nhỏ để đồng hồ luôn đúng thời gian thực. */
const MAX_STEP = 0.05;
/** Máy khựng tới mức này vẫn tính đủ vào đồng hồ và đuốc. */
const MAX_FRAME = 1;

const LOOKS: Record<ThemeId, [exposure: number, bloom: number]> = { dungeon: [1.15, 0.45], garden: [0.82, 0.1] };

const newSeed = () => Math.floor(Math.random() * 0xffffffff);
const nextPaint = () => new Promise<void>((done) => {
  // setTimeout dự phòng vì requestAnimationFrame không chạy khi tab bị ẩn.
  const timer = setTimeout(done, 120);
  requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(timer); done(); }));
});

const SIDES = ['phía trước', 'chếch bên phải phía trước', 'bên phải', 'chếch bên phải phía sau', 'phía sau', 'chếch bên trái phía sau', 'bên trái', 'chếch bên trái phía trước'];
/** Hướng của (dx, dz) so với hướng đang nhìn. */
function bearing(yaw: number, dx: number, dz: number) {
  const turn = Math.atan2(dx, -dz) + yaw;
  return SIDES[((Math.round(turn / (Math.PI / 4)) % 8) + 8) % 8];
}

export class Game {
  screen: Screen = 'menu';
  level!: Level;
  seconds = 0;
  /** Hai đầu của cái giếng, khi đã từng xuống hầm. */
  private well: { above: Level; below: Level } | null = null;
  private settings: Settings;
  /** Bối cảnh đang hiện sau menu. */
  private previewTheme: ThemeId;
  /** Vừa bấm E mà chưa xử lý. */
  private pressed = false;
  private readonly view: View;
  private readonly input: Input;
  private readonly ui: Ui;
  private loading = false;
  private lastFrame = 0;
  private lastStep = 0;
  private minimapOn = true;
  private minimapClock = 0;
  private lockedToast = 0;
  private torchWasLit = true;
  private wasNight = false;
  private dragHint: 'none' | 'pending' | 'shown' = 'none';
  private pauseAfterLoad = false;
  private recorder = new Recorder();
  /** Đang đua với bóng của lối này; `ghost` là null nếu lối đó chưa có bóng. */
  private rival: RouteKind | null = null;
  private ghost: Ghost | null = null;
  /** Lối vừa thoát ra ở lượt trước. */
  private lastRoute: RouteKind | null = null;
  private hints = new Hints();
  /** Lần cuối có tiến triển; Infinity khi đã nhắc phím H. */
  private lastProgress = 0;

  constructor(canvas: HTMLCanvasElement, createUi: (callbacks: UiCallbacks) => Ui, private readonly sound: Sound, private readonly storage: Storage) {
    this.settings = storage.loadSettings();
    this.previewTheme = this.settings.theme;
    this.view = new View(canvas);
    this.view.setQuality(this.settings.quality);
    this.input = new Input(canvas, {
      onKey: (code) => this.onKey(code),
      onUnlock: () => this.pause(),
      onLockFailed: () => {
        if (this.dragHint === 'none') this.dragHint = 'pending';
        if (this.screen === 'playing' && !this.loading) this.showDragHint();
      },
    });
    this.ui = createUi({
      onPlay: () => this.startFree(),
      onPlayLevel: (id, rival) => {
        const stage = journeyStage(id);
        if (stage) void this.start(stage, rival);
      },
      onPreview: (theme) => this.preview(theme),
      onNewMaze: () => this.startFree(),
      onRetry: () => this.start(this.root.stage, this.rival),
      onRace: () => this.start(this.root.stage, this.lastRoute),
      onResume: () => this.resume(),
      onMenu: () => this.openMenu(),
      onToggleRun: () => this.toggleRun(),
      onSettings: (s) => this.applySettings(s),
    });
    sound.setVolume(this.settings.volume);
    window.addEventListener('blur', () => this.pause());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause(); });
  }

  async run() {
    this.ui.setSettings(this.settings);
    this.ui.setLoading(true);
    await loadModels();
    await this.openMenu();
    const frame = (now: number) => {
      requestAnimationFrame(frame);
      const elapsed = Math.min(MAX_FRAME, Math.max(0, (now - this.lastFrame) / 1000));
      this.lastFrame = now;
      this.view.keepPace(this.loading || this.screen !== 'playing' ? null : elapsed);
      if (this.loading) return;
      const steps = Math.max(1, Math.ceil(elapsed / MAX_STEP));
      for (let i = 0; i < steps; i++) this.step(elapsed / steps);
      this.view.render(this.level.scene);
    };
    requestAnimationFrame(frame);
  }

  private async load(build: () => Level) {
    this.loading = true;
    this.input.enabled = false;
    this.ui.setLoading(true);
    await nextPaint();
    try {
      const next = build();
      for (const old of this.well ? [this.well.above, this.well.below] : [this.level]) old?.dispose();
      this.well = null;
      this.prepare(next);
    } finally {
      this.lastFrame = performance.now();
      this.loading = false;
      this.ui.setLoading(false);
    }
  }

  /** Đưa một mê cung vừa dựng vào chơi. */
  private prepare(next: Level) {
    this.level = next;
    this.view.setLook(...LOOKS[next.theme]);
    next.setShadows(this.view.shadowSize);
    next.update(0, null, 1);
    next.compile(this.view.renderer);
  }

  /** Mê cung gốc của ván, kể cả khi đang ở dưới hầm. */
  private get root() { return this.well?.above ?? this.level; }

  /** Leo dây sang đầu kia của giếng; mê cung bên này đứng yên chờ quay lại. */
  private async climb() {
    if (this.loading) return;
    const from = this.level;
    const { yaw } = from.rig;
    this.sound.setDraft(0, 0);
    this.sound.setWater(null);
    this.loading = true;
    this.input.enabled = false;
    try {
      if (!this.well) {
        this.ui.setLoading(true);
        await nextPaint();
        const stage = wellStage(from.stage);
        if (!stage) return;
        const sky = new Color(0xcfe6ff).lerp(new Color(0x4a6ac0), from.night);
        const below = new Level(stage, this.view.camera, this.settings.view, this.hidesPage(stage), sky);
        from.leave();
        this.well = { above: from, below };
        if (this.ghost) below.scene.add(this.ghost.root);
        this.prepare(below);
      } else {
        const to = from === this.well.above ? this.well.below : this.well.above;
        from.leave();
        to.enter();
        this.level = to;
        if (this.ghost) to.scene.add(this.ghost.root);
        this.view.setLook(...LOOKS[to.theme]);
        to.setShadows(this.view.shadowSize);
        to.rig.setView(this.settings.view, true);
        if (to === this.well.above) to.standByWell();
        else to.rig.yaw = yaw;
        to.player.stop();
        // Camera dùng chung nên phải đặt lại ngay, trước khung hình kế tiếp.
        to.update(0, null, 1);
      }
    } finally {
      this.loading = false;
      this.ui.setLoading(false);
      this.lastFrame = performance.now();
      this.input.enabled = this.screen === 'playing';
      this.input.takeLook();
    }
    // Leo dây diễn ra tức thời trên màn hình nhưng vẫn tốn thời gian như trong mốc sao.
    this.seconds += WELL.climbSeconds;
    const { level } = this;
    level.rig.calm = this.settings.motion === 'calm';
    this.pressed = false;
    this.hints.forget();
    this.minimapClock = 0;
    this.lastStep = level.player.travelled;
    this.lastProgress = this.seconds;
    this.torchWasLit = level.fuel?.lit ?? true;
    this.wasNight = level.night > 0.5;
    this.sound.stopAmbience();
    this.sound.startAmbience(level.theme);
    // Phát sau cùng, vì dừng âm nền cũng cắt mọi hiệu ứng đang kêu.
    this.sound.play('climb');
    const { underground } = level.stage;
    this.ui.intro(level.theme, underground ? 'Đáy giếng' : 'Trở lại vườn',
      !underground ? 'Dây vẫn buộc ở giếng.'
        : level.fuel?.lit ? 'Tìm lối ra dưới này. Đèn lồng đang hao dầu, dây vẫn ở đây nếu muốn leo lên.'
          : 'Đèn lồng đã cạn. Hãy tìm củi hoặc dầu đang phát sáng.');
    this.updateHud(null);
    if (this.pauseAfterLoad || document.hidden) this.pause();
    this.pauseAfterLoad = false;
  }

  private showDragHint() {
    if (this.dragHint !== 'pending') return;
    this.dragHint = 'shown';
    this.ui.toast('Giữ và kéo chuột để nhìn xung quanh', 4);
  }

  private setScreen(screen: Screen) {
    this.screen = screen;
    this.input.enabled = screen === 'playing';
    this.input.reset();
    this.pressed = false;
    // Lời nhắc biến mất khi tạm dừng, nên lần nhấn H sau lại là gợi ý nhẹ.
    this.hints.forget();
    this.lastFrame = performance.now();
    this.view.setMenuOffset(screen === 'menu');
    this.ui.show(screen);
  }

  private async openMenu() {
    if (this.loading) return;
    this.ghost = null;
    this.setScreen('menu');
    this.ui.updateMinimap(null);
    this.sound.stopAmbience();
    // Giao diện có thể đã tự xin đổi cảnh nền khi vừa hiện menu.
    if (!this.loading) await this.loadPreview();
  }

  /** Cảnh nền của menu là một mê cung nhỏ thật, theo bối cảnh đang chọn. */
  private async loadPreview() {
    do {
      const theme = this.previewTheme;
      await this.load(() => new Level(freeStage(7, theme, 'easy'), this.view.camera, 'third'));
      // Người chơi có thể đổi bối cảnh trong lúc đang dựng cảnh.
    } while (this.screen === 'menu' && this.level.theme !== this.previewTheme);
  }

  private preview(theme: ThemeId) {
    this.previewTheme = theme;
    if (this.screen === 'menu' && !this.loading && this.level && this.level.theme !== theme) void this.loadPreview();
  }

  private startFree() {
    const { theme, difficulty } = this.settings;
    return this.start(freeStage(newSeed(), theme, difficulty));
  }

  /** Mê cung này còn trang sổ tay chưa nhặt. */
  private hidesPage({ levelId, underground = false }: Stage) {
    const page = pageAt(levelId, underground);
    return page !== null && !this.storage.loadFinds().has(page.id);
  }

  private pickPage() {
    const { levelId, underground = false } = this.level.stage;
    const page = pageAt(levelId, underground);
    if (!page) return;
    this.storage.addFind(page.id);
    const found = this.storage.loadFinds();
    this.ui.toast(`Một trang sổ tay (${PAGES.filter((p) => found.has(p.id)).length}/${PAGES.length}). Nhấn N để đọc`, 5);
  }

  /** Các mũi tên phấn quanh đài nước ở khu vườn đầu tiên. */
  private watchPool() {
    const change = this.level.checkPool();
    if (change === 'stir') {
      this.sound.play('hint');
      this.ui.toast('Mặt nước khẽ rung lên, rồi lại lặng', 4);
    } else if (change === 'open') {
      this.storage.addFind(HIDDEN_LEVEL.id);
      this.sound.play('stone');
      this.level.rig.shake(0.5);
      this.ui.toast('Nước rút hết. Dưới đáy là một bầu trời đầy sao', 5);
    }
  }

  /** Bóng của lượt nhanh nhất qua lối này, nếu có và vẫn đúng mê cung. */
  private summon({ levelId, seed }: Stage, route: RouteKind | null) {
    const run = levelId && route ? this.storage.loadGhost(levelId, route) : null;
    const trace = run?.seed === seed ? Trace.decode(run.path) : null;
    return run && trace ? new Ghost(trace, run.seconds) : null;
  }

  private async start(stage: Stage, rival: RouteKind | null = null) {
    if (this.loading) return;
    this.sound.unlock();
    this.sound.play('click');
    void this.input.lock();
    this.pauseAfterLoad = false;
    await this.load(() => {
      const level = new Level(stage, this.view.camera, this.settings.view, this.hidesPage(stage));
      this.ghost = this.summon(stage, rival);
      if (this.ghost) level.scene.add(this.ghost.root);
      return level;
    });
    this.rival = rival;
    this.recorder = new Recorder();
    this.level.rig.calm = this.settings.motion === 'calm';
    this.hints = new Hints();
    this.lastProgress = 0;
    this.seconds = this.lastStep = this.minimapClock = 0;
    this.lockedToast = 0;
    this.torchWasLit = true;
    this.wasNight = this.level.night > 0.5;
    this.setScreen('playing');
    this.sound.startAmbience(stage.theme);
    this.sound.setPaused(false);
    const level = findLevel(stage.levelId);
    const goal = `Tìm đủ ${stage.spec.keys} chìa khóa để mở cổng sắt${stage.spec.routes.length > 1 ? ', hoặc tìm một lối ra khác' : ''}.`;
    this.pressed = false;
    this.ui.intro(stage.theme, level ? `Màn ${levelNumber(level)} · ${level.name}` : THEME_LABELS[stage.theme], this.ghost ? `Đua với bóng của bạn qua ${ROUTE_LABELS[rival!].toLowerCase()}. Bóng thoát ra sau ${Math.round(this.ghost.seconds)} giây.` : level?.idea ?? goal);
    this.updateHud(null);
    this.showDragHint();
    // Người chơi đã chuyển sang cửa sổ khác trong lúc tải.
    if (this.pauseAfterLoad || document.hidden) this.pause();
    this.pauseAfterLoad = false;
  }

  private pause() {
    if (this.loading) this.pauseAfterLoad = true;
    if (this.screen !== 'playing' || this.loading) return;
    this.setScreen('paused');
    this.input.unlock();
    this.sound.setPaused(true);
  }

  private resume() {
    if (this.screen !== 'paused') return;
    this.setScreen('playing');
    this.sound.setPaused(false);
    void this.input.lock();
  }

  private applySettings(next: Settings) {
    const old = this.settings;
    this.settings = { ...next };
    this.storage.saveSettings(this.settings);
    this.sound.setVolume(next.volume);
    if (next.quality !== old.quality) {
      this.view.setQuality(next.quality);
      this.level?.setShadows(this.view.shadowSize);
    }
    if (this.level) this.level.rig.calm = next.motion === 'calm';
    if (this.screen !== 'menu') this.level.rig.setView(next.view);
    else if (next.theme !== old.theme) this.preview(next.theme);
  }

  private onKey(code: string) {
    if (code === 'Escape' || code === 'KeyP') {
      if (this.screen === 'playing') this.pause();
      else if (this.screen === 'paused' && code === 'KeyP') this.resume();
    }
    if (this.screen !== 'playing' || this.loading) return;
    if (code === 'KeyV') {
      const view = this.settings.view === 'first' ? 'third' : 'first';
      this.applySettings({ ...this.settings, view });
      this.ui.setSettings(this.settings);
      this.ui.toast(view === 'first' ? 'Góc nhìn thứ nhất' : 'Góc nhìn thứ ba', 1.2);
    } else if (code === 'KeyE') {
      this.pressed = true;
    } else if (code === 'KeyQ') {
      this.dropTool();
    } else if (code === 'KeyF') {
      this.level.chalk();
      this.sound.play('chalk');
      this.minimapClock = 0;
    } else if (code === 'KeyH') {
      this.hint();
    } else if (code === 'KeyN') {
      if (PAGES.some((p) => this.storage.loadFinds().has(p.id))) {
        this.pause();
        this.ui.openNotebook();
      } else this.ui.toast('Bạn chưa nhặt được trang sổ tay nào', 2);
    } else if (code === 'KeyR') {
      this.toggleRun();
    } else if (code === 'KeyM') {
      if (this.level.stage.minimap) this.minimapOn = !this.minimapOn;
      else this.ui.toast('Ở đây không có bản đồ', 1.6);
      this.minimapClock = 0;
    }
  }

  private toggleRun() {
    if (this.screen !== 'playing') return;
    this.input.autoRun = !this.input.autoRun;
    if (this.level.objectives.heavy) this.ui.toast('Đang mang rìu nên chưa chạy được', 1.8);
    else this.ui.toast(this.input.autoRun ? 'Tự chạy: bật' : 'Tự chạy: tắt', 1.2);
  }

  private dropTool() {
    const { level } = this;
    if (!level.objectives.held || level.player.swing < 1) return;
    const { x, z } = level.dropSpot();
    level.objectives.drop(x, z);
    // Đang được dẫn tới chỗ dùng công cụ thì lời dẫn không còn đúng.
    level.lead([]);
    this.hints.forget();
    this.sound.play('drop');
  }

  /** Vừa có tiến triển: mục tiêu cũ xong rồi nên đom đóm cũng thôi dẫn. */
  private progressed() {
    this.lastProgress = this.seconds;
    // Lần nhấn H sau là hỏi về mục tiêu mới, nên lại bắt đầu từ gợi ý nhẹ.
    this.hints.forget();
    this.level.lead([]);
  }

  /** Ô này nằm ở phía nào so với hướng đang nhìn. */
  private toward(cell: number) {
    const { plan: { maze }, player: { position }, rig } = this.level;
    return bearing(rig.yaw, maze.x(cell) * CELL - position.x, maze.y(cell) * CELL - position.z);
  }

  /** Lần đầu chỉ nói hướng; nhấn tiếp thì đom đóm dẫn đường, đổi lại số sao bị giới hạn. */
  private hint() {
    const { level, ui, sound } = this;
    const keys = level.items.list.filter((i) => i.kind === 'key' && !i.taken).map((i) => i.cell);
    const guide = level.objectives.guide(level.cell, keys);
    if (!guide) return;
    sound.play('hint');
    this.lastProgress = this.seconds;
    const { lead, warn } = this.hints.ask(this.seconds, guide.path.length > 1);
    if (lead) {
      ui.toast(`Đi theo đom đóm, ${this.toward(guide.path[1])}${warn ? `. Ván này được tối đa ${HINT.maxStars} sao` : ''}`, 4);
      level.lead(guide.path);
      return;
    }
    const goal = guide.path[guide.path.length - 1];
    const steps = guide.path.length - 1;
    if (steps === 0) return ui.toast(`${guide.what}: ngay gần đây`, 4);
    const where = `${this.toward(goal)}, đi khoảng ${steps * CELL} m`;
    ui.toast(`${guide.what}: ${where}. Nhấn H lần nữa để đom đóm dẫn đường (tối đa ${HINT.maxStars} sao)`, HINT.again);
  }

  /** Xử lý phím E: nhặt đồ, rút then, chém cửa. */
  private interact(chopped: boolean) {
    const { level, sound, ui } = this;
    const { objectives, player } = level;
    // Lưỡi rìu chỉ trúng nếu lúc chạm vẫn đứng trước cửa và nhìn về phía cửa.
    if (chopped && objectives.actionAt(level.stance)?.kind === 'chop') {
      level.rig.shake(0.75);
      this.progressed();
      const broke = objectives.chop();
      level.props.hitDoor(objectives.hits, player.position);
      level.makeNoise();
      sound.play(broke ? 'doorBreak' : 'chop');
      if (broke) ui.toast('Cửa gỗ đã vỡ, thoát ra thôi!', 3.5);
    }
    const action = player.swing < 1 ? null : objectives.actionAt(level.stance);
    const pressed = this.pressed;
    this.pressed = false;
    // Giữ E để chém liên tục; các việc khác cần bấm từng lần.
    if (action?.kind === 'chop' && (pressed || this.input.acting)) level.startChop();
    else if (action && pressed) {
      if (action.kind === 'take') {
        objectives.take(action.tool);
        this.progressed();
        level.sparks.burst(action.tool.x, 0.8, action.tool.z, 0xffd9a0, 24, 1.8);
        sound.play('pickup');
        if (action.tool.kind === 'rope') ui.toast('Dây này đủ dài để leo xuống giếng', 3.5);
        if (objectives.heavy) ui.toast('Rìu nặng nên không chạy được. Nhấn Q để đặt xuống', 4);
      } else if (action.kind === 'unbolt') {
        objectives.unbolted.add(action.bolt);
        this.progressed();
        sound.play('bolt');
        ui.toast('Đã mở một đường tắt', 2.5);
      } else if (action.kind === 'pull') {
        const result = objectives.pull(action.lever);
        this.progressed();
        sound.play(result === 'reset' ? 'leverReset' : 'lever');
        if (result === 'reset') {
          level.props.rejectLever(action.lever);
          ui.toast(`Sai thứ tự, các cần bật trở lại. ${level.plan.worn ? 'Cửa đá đã mòn, thứ tự phải tìm ở nơi khác' : 'Thứ tự khắc trên cửa đá'}`, 4);
        } else if (result === 'opened') {
          sound.play('stone');
          ui.toast('Cửa đá đang mở!', 3.5);
        } else ui.toast(`Cần giữ nguyên, còn ${level.plan.levers.length - objectives.down.size} cần`, 2.5);
      } else if (action.kind === 'push') {
        objectives.push();
        this.progressed();
        sound.play('stone');
        level.rig.shake(0.6);
        ui.toast('Bức tường chuyển động!', 3.5);
      } else if (action.kind === 'tie') {
        objectives.tie();
        this.progressed();
        sound.play('drop');
        ui.toast('Đã buộc dây. Nhấn E để leo xuống', 3.5);
      } else if (action.kind === 'up' || action.kind === 'down') {
        void this.climb();
        return null;
      } else if (action.kind === 'dive') {
        void this.start(journeyStage(HIDDEN_LEVEL.id)!);
        return null;
      } else sound.play('locked');
      // Vừa làm xong thì lời nhắc cũ không còn đúng.
      return objectives.actionAt(level.stance)?.prompt ?? null;
    }
    return action?.prompt ?? null;
  }

  /** Tiến trò chơi một bước; tách khỏi việc vẽ để có thể kiểm thử. */
  step(dt: number) {
    if (this.screen === 'paused' || this.loading) return;
    if (this.screen !== 'playing') {
      if (this.screen === 'menu') this.level.rig.yaw += dt * 0.12;
      this.level.update(dt, null, 1);
      return;
    }
    const { level, sound, ui } = this;
    this.seconds += dt;
    const { picked, chopped } = level.update(dt, this.input, this.settings.sensitivity);
    const below = level.stage.underground ?? false;
    const { position: { x, z }, heading } = level.player;
    this.recorder.sample(this.seconds, { x, z, heading, below });
    if (this.ghost) {
      this.ghost.update(dt, this.seconds, below, level.rig.camera.position);
      if (this.seconds > this.ghost.seconds && this.seconds - dt <= this.ghost.seconds) ui.toast('Bóng đã ra khỏi mê cung', 3);
    }
    for (const { kind } of picked) {
      sound.play(kind === 'page' ? 'pickup' : kind);
      if (kind === 'page') this.pickPage();
      if (kind !== 'key') continue;
      this.progressed();
      if (level.objectives.addKey()) {
        sound.play('gate');
        ui.toast('Cổng sắt đã mở!', 3.5);
      } else ui.toast(`Còn ${level.plan.keys.length - level.objectives.keys} chìa khóa`, 2);
    }
    const prompt = this.interact(chopped);
    // Vừa leo sang đầu kia của giếng.
    if (this.loading || level !== this.level) return;
    const draft = level.draft;
    sound.setDraft(draft.level, draft.pan);
    sound.setWater(level.water);

    for (const { id, pan, distance } of level.cries()) sound.creature(id, pan, distance);

    if (level.player.travelled - this.lastStep > (level.running ? RUN_STEP : WALK_STEP)) {
      this.lastStep = level.player.travelled;
      sound.footstep(level.theme, level.running);
    }
    if (level.fuel) {
      sound.setFire(level.fuel.brightness);
      if (this.torchWasLit && !level.fuel.lit) {
        sound.play('torchOut');
        const lamp = level.light === 'torch' ? 'Đuốc' : 'Đèn';
        ui.toast(level.items.list.some((i) => i.kind !== 'key' && i.kind !== 'page' && !i.taken)
          ? `${lamp} đã tắt! Hãy tìm củi hoặc dầu đang phát sáng`
          : `${lamp} đã tắt và không còn gì để đốt. Hãy men theo tường, hoặc nhấn H`, 4);
      }
      this.torchWasLit = level.fuel.lit;
    } else {
      sound.setNight(level.night);
      const dark = level.night > 0.5;
      if (dark !== this.wasNight) {
        this.wasNight = dark;
        ui.toast(dark ? 'Trời tối rồi, đèn lồng đã thắp sáng' : 'Trời đang sáng dần', 3.5);
      }
    }

    if (this.seconds - this.lastProgress > HINT.nudge) {
      this.lastProgress = Infinity;
      ui.toast('Bí đường? Nhấn H để xin gợi ý', 4);
    }
    // Sau cùng, để lời báo nước rút không bị câu báo trời tối đè mất.
    this.watchPool();
    this.updateHud(prompt);
    this.checkExit(dt);
  }

  private checkExit(dt: number) {
    this.lockedToast -= dt;
    const { objectives, stance, plan } = this.level;
    const exit = objectives.exitAt(stance);
    if (!exit || exit.depth < DOOR_DEPTH) return;
    const { kind } = exit.route;
    if (objectives.opened.has(kind)) {
      if (exit.depth > OUTSIDE_DEPTH) this.win(exit.route);
    } else if (kind === 'keys' && this.lockedToast <= 0) {
      this.lockedToast = 4;
      this.sound.play('locked');
      this.ui.toast(`Cổng khóa: cần thêm ${plan.keys.length - objectives.keys} chìa khóa`, 2.5);
    }
  }

  /** Lưu kết quả; hành trình tính riêng từng cách thoát, và thoát từ dưới hầm luôn là lối đáy giếng. */
  private record(exit: Route): ResultState {
    const { stage: { theme, difficulty, levelId, spec }, plan: { well } } = this.root;
    const route = this.level.stage.underground && well
      ? { kind: 'rope' as const, seconds: well.seconds + WELL.climbSeconds + exit.seconds } : exit;
    const seconds = Math.max(1, hundredths(this.seconds)) / 100;
    // Nhờ đom đóm dẫn đường thì không được huy chương.
    const medal = !this.hints.used && earnsMedal(seconds, route.seconds);
    const result = { seconds, stars: this.hints.cap(starsFor(seconds, route.seconds)), ...(medal && { medal }) };
    this.lastRoute = route.kind;
    const behindGhost = this.ghost && this.rival === route.kind ? seconds - this.ghost.seconds : null;
    const common = { ...result, hinted: this.hints.used, parSeconds: route.seconds, medalSeconds: route.seconds * MEDAL, behindGhost, route: route.kind, theme, difficulty };
    if (!levelId) {
      const newRecord = this.storage.submit(theme, difficulty, result);
      return { ...common, newRecord, best: this.storage.getRecord(theme, difficulty) ?? result, journey: null, canRace: false };
    }
    const before = this.storage.loadJourney()[levelId] ?? {};
    const first = !spec.routes.some((k) => before[k]);
    const newRecord = this.storage.submitLevel(levelId, route.kind, result);
    const { seed } = this.root.stage;
    const path = this.recorder.encode(seconds);
    if (path) this.storage.saveGhost(levelId, route.kind, { seed, seconds, path });
    const done = this.storage.loadJourney()[levelId] ?? {};
    const index = LEVELS.findIndex((l) => l.id === levelId);
    // Màn ẩn không nằm trong dãy nên không có màn kế.
    const next = index < 0 ? undefined : LEVELS[index + 1];
    return {
      ...common, newRecord, best: done[route.kind] ?? result, canRace: this.storage.loadGhost(levelId, route.kind)?.seed === seed,
      journey: {
        levelId, nextId: next?.id ?? null, unlocked: first && next !== undefined,
        found: spec.routes.filter((k) => done[k]).length, total: spec.routes.length,
      },
    };
  }

  private win(route: Route) {
    const result = this.record(route);
    this.setScreen('results');
    // Lùi vào trong để cảnh kết thấy cả khung cửa.
    this.level.player.position.set(this.level.plan.maze.x(route.cell) * CELL, 0, this.level.plan.maze.y(route.cell) * CELL);
    // Cảnh kết: nhân vật đứng trước cổng sáng, nhìn từ phía sau.
    this.level.rig.setView('third');
    this.level.rig.yaw = -route.dir * (Math.PI / 2);
    this.level.rig.pitch = 0;
    this.input.unlock();
    this.sound.play('win');
    this.sound.stopAmbience();
    this.ui.updateMinimap(null);
    this.ui.showResults(result);
  }

  private updateHud(prompt: string | null) {
    const { level } = this;
    this.ui.updateHud({
      seconds: this.seconds, keys: level.objectives.keys, totalKeys: level.plan.keys.length, torch: level.fuel?.level ?? null, light: level.light,
      tool: level.objectives.held?.kind ?? null, prompt, objectives: level.objectives.list,
      autoRun: this.input.autoRun, heavy: level.objectives.heavy, running: level.running, hour: level.hour,
    });
    if (this.seconds < this.minimapClock) return;
    this.minimapClock = this.seconds + MINIMAP_INTERVAL;
    const visible = this.minimapOn && level.stage.minimap;
    const ghost = this.ghost?.spot(this.seconds, level.stage.underground ?? false);
    this.ui.updateMinimap(visible ? {
      plan: level.plan, visited: level.visited, exits: level.objectives.exits, bolts: level.objectives.bolts,
      ghost: ghost ? { x: ghost.x / CELL, y: ghost.z / CELL } : null,
      well: level.objectives.well, levers: level.objectives.levers,
      marks: level.marks.list.map((m) => ({ x: m.x / CELL, y: m.z / CELL, yaw: m.yaw })),
      tools: level.objectives.tools.filter((t) => t.seen && t !== level.objectives.held).map(({ x, z, kind }) => ({ x: x / CELL, y: z / CELL, kind })),
      x: level.player.position.x / CELL, y: level.player.position.z / CELL, yaw: level.rig.yaw,
    } : null);
  }
}
