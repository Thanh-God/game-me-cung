// Bot thử game trên trang dev. Mở http://localhost:5183/?mute rồi chạy trong bảng điều khiển:
//   const bot = await import('/scripts/thu-game.js');
//   await bot.kiemTra();      // các lỗi từng gặp
//   await bot.diMan(0);       // thoát màn đầu bằng từng lối; 0 tới 7, 8 là màn ẩn
// Mỗi dòng kết quả có `dat`. Bot ghi kỷ lục vào localStorage của trang đang mở.
const { journeyStage } = await import('/src/core/stage.ts');
const { LEVELS, HIDDEN_LEVEL } = await import('/src/levels.ts');
const { game } = window;
if (!game) throw new Error('Chỉ chạy được trên trang dev');

const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];
const CELL = 4;
const FRAME = 1 / 30;
const step = Object.getPrototypeOf(game).step.bind(game);
const run = (frames) => { for (let i = 0; i < frames; i++) step(FRAME); };
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const key = (code, down, repeat = false) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, repeat }));
const tap = (code) => { key(code, true); key(code, false); };
const at = (cell) => ({ x: game.level.plan.maze.x(cell) * CELL, z: game.level.plan.maze.y(cell) * CELL });
const toast = () => document.querySelector('#toast').textContent;
const prompt = () => game.level.objectives.actionAt(game.level.stance)?.prompt ?? null;

/** Vào một màn và giành quyền điều khiển đồng hồ của game. */
async function begin(id) {
  await game.start(journeyStage(id));
  // Trang mất tiêu điểm lúc đang tải thì game tự tạm dừng.
  if (game.screen === 'paused') game.resume();
  game.step = () => {};
  run(20);
}

function look(x, z) {
  const p = game.level.player.position;
  game.level.rig.yaw = Math.atan2(-(x - p.x), -(z - p.z));
}

function walkTo(x, z, near = 0.4, limit = 500) {
  const { level } = game;
  let there = false;
  key('KeyW', true);
  for (let i = 0; i < limit && game.screen === 'playing' && game.level === level; i++) {
    const p = level.player.position;
    if (Math.hypot(x - p.x, z - p.z) < near) { there = true; break; }
    look(x, z);
    step(FRAME);
  }
  key('KeyW', false);
  return there;
}

/** Đi theo đường ngắn nhất, vòng qua ô có giếng. */
function go(to) {
  const { maze, well } = game.level.plan;
  const blocked = well?.cell ?? -1;
  const dist = new Int32Array(maze.size).fill(-1);
  const queue = [to];
  dist[to] = 0;
  for (const c of queue) {
    for (const d of maze.exits(c)) {
      const n = maze.neighbor(c, d);
      if (n >= 0 && n !== blocked && dist[n] < 0) { dist[n] = dist[c] + 1; queue.push(n); }
    }
  }
  if (game.level.cell === blocked) {
    const side = at(blocked + maze.width);
    walkTo(side.x, side.z, 0.6);
  }
  let { cell } = game.level;
  if (dist[cell] < 0) return false;
  let ok = true;
  while (cell !== to) {
    const from = cell;
    cell = maze.exits(from).map((d) => maze.neighbor(from, d)).find((n) => dist[n] === dist[from] - 1);
    const p = at(cell);
    ok = walkTo(p.x, p.z, 0.6) && ok;
  }
  const p = at(to);
  walkTo(p.x, p.z, 0.15, 60);
  return ok;
}

function press() {
  key('KeyE', true);
  step(FRAME);
  key('KeyE', false);
}

function grab(kind) {
  const tool = game.level.objectives.tools.find((t) => t.kind === kind);
  go(game.level.plan.tools.find((t) => t.kind === kind).cell);
  look(tool.x, tool.z);
  run(2);
  press();
  return game.level.objectives.held?.kind === kind;
}

const routeOf = (kind) => game.level.plan.routes.find((r) => r.kind === kind);

function toDoor(kind) {
  const { cell, dir } = routeOf(kind);
  go(cell);
  const p = at(cell);
  walkTo(p.x + DX[dir] * 0.7, p.z + DY[dir] * 0.7, 0.15, 90);
  look(p.x + DX[dir] * 3, p.z + DY[dir] * 3);
  run(4);
}

function leave(kind) {
  const { cell, dir } = routeOf(kind);
  const p = at(cell);
  walkTo(p.x + DX[dir] * 3, p.z + DY[dir] * 3, 0.1, 300);
  return game.screen === 'results';
}

function toWell() {
  const { well, maze } = game.level.plan;
  go(well.cell + maze.width);
  const p = at(well.cell);
  walkTo(p.x, p.z + 1.5, 0.2, 120);
  look(p.x, p.z);
  run(3);
}

/** Nhấn E ở dây rồi chờ sang mê cung bên kia; `during` chạy ngay khi màn hình tải hiện ra. */
async function climb(during) {
  const from = game.level;
  press();
  during?.();
  for (let i = 0; i < 150 && (game.level === from || game.loading); i++) await wait(60);
  return game.level !== from;
}

function faceRope() {
  const { rope } = game.level.objectives;
  const p = at(game.level.plan.start);
  walkTo(p.x, p.z, 0.2, 60);
  look(rope.x, rope.z);
  run(3);
}

/** Làm mọi việc cần thiết rồi bước qua cửa. */
async function escape(kind) {
  const { plan } = game.level;
  if (kind === 'rope') {
    grab('rope');
    toWell();
    press();
    run(2);
    await climb();
    run(4);
    return escape(game.level.plan.routes[0].kind);
  }
  if (kind === 'keys') for (const cell of plan.keys) go(cell);
  if (kind === 'axe') grab('axe');
  if (kind === 'levers') {
    for (const { cell, dir } of plan.levers) {
      go(cell);
      const p = at(cell);
      look(p.x + DX[dir] * 2, p.z + DY[dir] * 2);
      run(3);
      press();
    }
  }
  toDoor(kind);
  if (kind === 'secret') press();
  if (kind === 'axe') {
    key('KeyE', true);
    run(200);
    key('KeyE', false);
  }
  run(100);
  return leave(kind);
}

/** Thoát màn thứ `index` bằng từng lối. */
export async function diMan(index) {
  const level = [...LEVELS, HIDDEN_LEVEL][index];
  const results = [];
  for (const kind of level.routes) {
    await begin(level.id);
    const out = await escape(kind);
    results.push({ ten: `${level.name}: ${kind}`, dat: out, chiTiet: `${game.seconds.toFixed(1)} giây` });
  }
  return results;
}

/** Theo dõi các lần gọi một hàm trong lúc `work` chạy. */
async function spy(target, name, work) {
  const calls = [];
  const original = target[name];
  target[name] = (...args) => { calls.push(args); return original(...args); };
  try { await work(); } finally { target[name] = original; }
  return calls;
}

/** Nhặt trang sổ, mở sổ, rồi vẽ phấn quanh đài nước để vào màn ẩn. */
async function soTay(check) {
  // Dùng sổ trống riêng để không phụ thuộc và không đụng tới các trang đã nhặt.
  const { storage } = game;
  const { loadFinds, addFind } = storage;
  const finds = new Set();
  storage.loadFinds = () => new Set(finds);
  storage.addFind = (id) => finds.size !== finds.add(id).size;
  try {
    await begin('vuon-nhap-mon');
    const page = game.level.items.list.find((i) => i.kind === 'page');
    go(page.cell);
    run(2);
    check('nhặt được trang sổ', page.taken && finds.has('vuon-nhap-mon'), toast());
    tap('KeyN');
    const book = document.querySelector('#notebook');
    check('phím N mở sổ và tạm dừng', !book.hidden && game.screen === 'paused');
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyN', bubbles: true }));
    check('nhấn N lần nữa thì gấp sổ và chơi tiếp', book.hidden && game.screen === 'playing', game.screen);

    const { level } = game;
    const { pool, player: { position } } = level;
    for (const [dx, dz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
      go(level.collider.cellAt(pool.x + dx, pool.z + dz));
      look(pool.x, pool.z);
      run(3);
      tap('KeyF');
    }
    run(2);
    check('ban ngày nước chỉ rung', !pool.open && toast().startsWith('Mặt nước'), toast());
    for (let i = 0; i < 200 && !pool.open; i++) run(30);
    check('lời báo nước rút không bị đè mất', toast().startsWith('Nước rút'), toast());
    run(120);
    check('trời tối thì nước rút và nhớ màn ẩn', pool.open && finds.has(HIDDEN_LEVEL.id) && level.water === null, level.hour.toFixed(1));
    walkTo(pool.x, pool.z, 1.7, 120);
    look(pool.x, pool.z);
    run(3);
    check('có lời nhắc bước xuống', prompt()?.startsWith('Bước xuống'), `${prompt()} ${Math.hypot(position.x - pool.x, position.z - pool.z).toFixed(1)}`);
    press();
    for (let i = 0; i < 150 && (game.level === level || game.loading); i++) await wait(60);
    // Trang không có tiêu điểm thì trình duyệt trả lại con trỏ và game tự tạm dừng.
    if (game.screen === 'paused') game.resume();
    check('sang được màn ẩn', game.level.stage.levelId === HIDDEN_LEVEL.id && game.screen === 'playing', game.screen);
    const { hour } = game.level;
    run(300);
    check('đêm ở màn ẩn không trôi', game.level.hour === hour && game.level.night === 1, hour);
    await begin('vuon-nhap-mon');
    check('trang đã nhặt không hiện lại', !game.level.items.list.some((i) => i.kind === 'page'));
  } finally {
    Object.assign(storage, { loadFinds, addFind });
  }
}

/** Đi nhanh một lượt, rồi đua với bóng của lượt đó. */
async function bong(check) {
  // Chỗ lưu riêng để không đụng tới bóng và kỷ lục đã có.
  const { storage } = game;
  const { loadGhost, saveGhost } = storage;
  const runs = new Map();
  storage.loadGhost = (id, route) => runs.get(id + route) ?? null;
  storage.saveGhost = (id, route, value) => runs.set(id + route, value);
  const id = 'gieng-co';
  const paths = [];
  const record = async (rival) => {
    await game.start(journeyStage(id), rival);
    if (game.screen === 'paused') game.resume();
    game.step = () => {};
    paths.length = 0;
    run(20);
  };
  try {
    await record(null);
    check('lượt đầu không có bóng', game.ghost === null);
    // Ghi lại chỗ đứng thật để so với bóng; bot đi qua `step` nên bám vào đó.
    const { ui } = game;
    const { updateHud } = ui;
    ui.updateHud = (state) => {
      const { x, z } = game.level.player.position;
      paths.push([game.seconds, x, z, !!game.level.stage.underground]);
      updateHud(state);
    };
    try { await escape('rope'); } finally { ui.updateHud = updateHud; }
    const truth = [...paths];
    const first = runs.get(id + 'rope');
    check('thoát xong thì có bóng để đua', !!first && !document.querySelector('#race').hidden, `${first?.path.length} ký tự`);

    await game.start(game.root.stage, game.lastRoute);
    if (game.screen === 'paused') game.resume();
    game.step = () => {};
    const { ghost } = game;
    let worst = 0;
    for (const [seconds, x, z, below] of truth) {
      const p = ghost.spot(seconds, below);
      // Lệch cả mê cung chỉ được phép trong nhịp ghi quanh lúc leo giếng.
      if (p) worst = Math.max(worst, Math.hypot(p.x - x, p.z - z));
    }
    check('bóng đi đúng đường cũ', worst < 1.3, `lệch nhất ${worst.toFixed(2)} m`);
    const above = truth.find((t) => t[3])[0] + 2;
    game.seconds = above;
    run(1);
    check('bóng xuống giếng thì không còn ở vườn', !ghost.root.visible);
    const parent = ghost.root.parent;
    check('bóng đứng trong cảnh đang chơi', parent === game.level.scene);
    game.seconds = 0;
    grab('rope');
    toWell();
    press();
    run(2);
    await climb();
    run(4);
    check('bóng theo xuống hầm', ghost.root.parent === game.level.scene && !!game.level.stage.underground);
    game.seconds = first.seconds + 5;
    run(40);
    check('bóng tan sau khi đã thoát', !ghost.root.visible);
    await escape(game.level.plan.routes[0].kind);
    check('kết quả nói chậm hơn bóng', document.querySelector('#race-note').textContent.startsWith('Chậm hơn bóng'), document.querySelector('#race-note').textContent);
  } finally {
    Object.assign(storage, { loadGhost, saveGhost });
  }
}

/** Thử lại từng lỗi đã gặp. */
export async function kiemTra() {
  const results = [];
  const check = (ten, dat, chiTiet) => results.push({ ten, dat, chiTiet });
  const near = (a, b, slack) => Math.abs(a - b) <= slack;

  const loading = begin('gieng-co');
  // Rời cửa sổ lúc đang tải: chỉ được tạm dừng một lần, ngay sau khi tải xong.
  game.pause();
  await loading;
  const garden = game.level;
  const auto = game.input.autoRun;
  const huds = await spy(game.ui, 'updateHud', () => grab('rope'));
  const last = huds[huds.length - 1][0];
  check('lời nhắc tắt ngay sau khi nhặt đồ', last.tool === 'rope' && last.prompt === null, last.prompt);
  toWell();
  press();
  run(2);
  check('buộc được dây', prompt() === 'Leo xuống giếng', prompt());

  let before = game.seconds;
  const heard = await spy(game.sound, 'play', () => climb(() => ['KeyF', 'KeyH', 'KeyR'].forEach(tap)));
  check('leo xuống được', game.level !== garden);
  check('không tự tạm dừng sau khi leo', game.screen === 'playing', game.screen);
  if (game.screen === 'paused') game.resume();
  check('phím F, H, R không lọt vào lúc đang tải hầm',
    !garden.marks.list.length && game.input.autoRun === auto && !heard.some(([id]) => id === 'hint' || id === 'chalk'), heard.flat().join(', '));
  check('leo xuống tốn 3 giây', near(game.seconds - before, 3, 0.1), (game.seconds - before).toFixed(2));

  faceRope();
  // Leo lên khi vẫn giữ W và nhân vật ngoài vườn còn đà cũ.
  garden.player.velocity.set(5, 0);
  before = game.seconds;
  key('KeyW', true);
  const order = [];
  const sound = { play: game.sound.play, stopAmbience: game.sound.stopAmbience };
  game.sound.play = (id) => { order.push(id); sound.play(id); };
  game.sound.stopAmbience = () => { order.push('dừng'); sound.stopAmbience(); };
  press();
  Object.assign(game.sound, sound);
  const { camera } = garden.rig;
  const { position } = garden.player;
  check('leo lên được', game.level === garden);
  check('leo lên tốn 3 giây', near(game.seconds - before, 3, 0.1), (game.seconds - before).toFixed(2));
  const away = Math.hypot(camera.position.x - position.x, camera.position.z - position.z);
  check('camera theo ngay sang chỗ mới', away < 3.5, away.toFixed(2));
  check('phím đang giữ vẫn có tác dụng sau khi leo', game.input.move().y === 1);
  check('tiếng leo không bị cắt', order.lastIndexOf('climb') > order.lastIndexOf('dừng'), order.join(', '));
  key('KeyW', false);
  const from = position.clone();
  run(20);
  check('không tự trượt sau khi leo', position.distanceTo(from) < 0.01, position.distanceTo(from).toFixed(2));

  key('KeyW', true);
  game.pause();
  game.resume();
  key('KeyW', true, true);
  check('phím vẫn giữ có tác dụng sau khi tạm dừng', game.input.move().y === 1);
  key('KeyW', false);

  await begin('kho-cui');
  tap('KeyH');
  check('gợi ý đầu chỉ nói hướng', !toast().startsWith('Đi theo'), toast());
  const first = at(game.level.plan.keys[0]);
  game.level.player.position.set(first.x, 0, first.z);
  run(2);
  tap('KeyH');
  check('nhặt chìa xong thì gợi ý lại từ mức nhẹ', game.level.objectives.keys === 1 && !toast().startsWith('Đi theo'), toast());
  tap('KeyH');
  check('nhấn H lần nữa thì đom đóm dẫn đường', toast().startsWith('Đi theo'), toast());

  const skeletons = new Set();
  game.level.scene.traverse((o) => { if (o.isSkinnedMesh) skeletons.add(o.skeleton); });
  let freed = 0;
  for (const s of skeletons) {
    const dispose = s.dispose.bind(s);
    s.dispose = () => { freed++; skeletons.delete(s); dispose(); };
  }
  await begin('vuon-nhap-mon');
  check('khung xương cũ được giải phóng khi đổi màn', freed > 0 && !skeletons.size, freed);
  await soTay(check);
  await bong(check);
  return results;
}
