import '@fontsource/alegreya/800.css';
import '@fontsource/alegreya/400-italic.css';
import '@fontsource/alegreya-sans/400.css';
import '@fontsource/alegreya-sans/500.css';
import '@fontsource/alegreya-sans/700.css';
import './style.css';
import { DIFFICULTIES, THEME_LABELS, STARS, type ThemeId } from '../config';
import { DEFAULT_SETTINGS, type Ui, type UiCallbacks, type Settings, type Screen } from '../contracts';
import { createStorage } from '../storage';
import { findLevel, freeSpec, HIDDEN_LEVEL, levelNumber, LEVELS, ROUTE_LABELS, TOOL_LABELS, type JourneyLevel, type ToolKind } from '../levels';
import type { Objective } from '../contracts';
import { PAGES } from '../notebook';
import { drawMap } from './map';
import { createNotebook } from './notebook';
import { hundredths } from '../maze/placement';

const pad = (n: number) => String(n).padStart(2, '0');
function time(seconds: number) {
  const ticks = hundredths(seconds);
  return pad(Math.floor(ticks / 6000)) + ':' + pad(Math.floor(ticks / 100) % 60) + ',' + pad(ticks % 100);
}

const progress = (found: number, total: number) => `Đã tìm ${found}/${total} lối thoát`;

const keyIcon = `<svg aria-hidden="true" viewBox="0 0 32 32"><path fill-rule="evenodd"
 d="M15 15a8 8 0 1 1 3 3L8 28H3v-5h4v-4h4zm4-5a3 3 0 1 0 6 0 3 3 0 1 0-6 0"/></svg>`;
const icons: Record<string,string> = {
  dungeon: 'M2 21V10a10 10 0 0 1 20 0v11H2Zm5 0V10a5 5 0 0 1 10 0v11M12 1v4M2 11h5m10 0h5M4 5l4 2m12-2-4 2',
  garden: 'M3 21 16 8M7 17C0 7 15 5 21 2c0 12-3 20-14 15Zm4-4v-3m0 3h4',
};
function choices(name: keyof Settings, title: string, values: Record<string,string>) {
  return `<fieldset><legend>${title}</legend><div class="choices">${Object.entries(values).map(([id,label]) =>
    `<label><input type="radio" name="${name}" value="${id}"><span>${icons[id] ?
      `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[id]}"/></svg>` : ''}${label}</span></label>`
  ).join('')}</div></fieldset>`;
}
const toolIcon = `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 21 14 7l2 1.3L7 22zM12 3c3-1 7 1 9 6l-4 2c-1-2-3-3-6-3z"/></svg>`;
const medalIcon = `<svg class="medal" role="img" aria-label="Huy chương Thợ săn" viewBox="0 0 24 24"><path d="M6 1h5l1 5 1-5h5l-3 8H9z"/><path fill-rule="evenodd" d="M12 8a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15Zm0 3 1.3 3 3.2.3-2.4 2.1.7 3.1-2.8-1.7-2.8 1.7.7-3.1-2.4-2.1 3.2-.3z"/></svg>`;
const starRow = (stars: number) => '★'.repeat(stars) + '☆'.repeat(3 - stars);
const view = choices('view', 'Góc nhìn', { first: 'Thứ nhất', third: 'Thứ ba' });
const options = `${choices('quality', 'Đồ họa', { low: 'Thấp', medium: 'Vừa', high: 'Cao' })}
  ${choices('motion', 'Chuyển động camera', { full: 'Đầy đủ', calm: 'Ít rung lắc' })}
  <label class="slider">Độ nhạy chuột<input type="range" name="sensitivity" min="0.3" max="2.5" step="0.05"><output></output></label>
  <label class="slider">Âm lượng<input type="range" name="volume" min="0" max="1" step="0.01"><output></output></label>`;

const controls = `<div class="controls">
  <span><kbd>WASD</kbd> / <kbd>↑ ↓</kbd> Di chuyển</span><span><kbd>Chuột</kbd> / <kbd>← →</kbd> Nhìn</span>
  <span><kbd>Shift</kbd> Giữ để chạy</span><span><kbd>R</kbd> Bật/tắt tự chạy</span>
  <span><kbd>V</kbd> Đổi góc nhìn</span><span><kbd>M</kbd> Bản đồ</span>
  <span><kbd>E</kbd> / <kbd>Chuột trái</kbd> Tương tác</span><span><kbd>Q</kbd> Đặt đồ xuống</span>
  <span><kbd>F</kbd> Vẽ/xóa dấu phấn</span><span><kbd>H</kbd> Xin gợi ý</span>
  <span><kbd>N</kbd> Đọc sổ tay</span>  <span><kbd>Esc</kbd> Tạm dừng</span>
</div>`;
const ropeIcon = `<svg aria-hidden="true" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M12 11a2 2 0 1 0 2 2 4 4 0 1 0-4 4 6 6 0 1 0 6-6M18 16q0 5 4 5"/></svg>`;
const rules = `<ul class="rules">
  <li>Thoát bằng <b>bất kỳ lối nào</b> cũng qua màn. Trong Hành trình, mỗi lối có sao và kỷ lục riêng.</li>
  <li><b>Cổng sắt</b> mở khi đủ chìa. <b>Cửa gỗ</b> phải phá bằng rìu; vụn gỗ dẫn tới chỗ để rìu.</li>
  <li><b>Rìu nặng</b>: đi chậm, không chạy được. Mỗi lần chỉ cầm một món.</li>
  <li><b>Cửa then</b> chỉ rút được từ phía có then, mở rồi thành đường tắt.</li>
  <li><b>Cần gạt</b> mở cửa đá theo thứ tự ký hiệu trên bia. Gạt sai thì tất cả bật lại.</li>
  <li><b>Giếng</b> cần dây thừng. Buộc dây một lần để leo lên xuống và tìm đường thoát dưới hầm. Đặt rìu xuống trước khi leo.</li>
  <li>Để ý bụi, gió lùa và ngọn lửa bị thổi nghiêng. Có thể đẩy <b>tường giả</b> bằng <kbd>E</kbd>.</li>
  <li><b>Đuốc và đèn</b> hao nhiên liệu trong hầm. Củi thêm một ít, dầu làm đầy. Hết sáng vẫn chơi tiếp được.</li>
  <li><b>Gợi ý</b>: nhấn <kbd>H</kbd> để biết hướng, nhấn lần nữa thì đom đóm dẫn đường nhưng được tối đa 2 sao.</li>
  <li><b>Bóng của bạn</b>: qua lối nào thì lượt nhanh nhất ở lối đó thành bóng mờ để đua lại. <b>Huy chương Thợ săn</b> khó hơn 3 sao và không được nhờ đom đóm.</li>
  <li><b>Sổ tay</b>: mỗi màn Hành trình giấu trang sổ ở ngõ cụt xa đường chính. Nhặt là giữ luôn, kể cả khi chưa thoát.</li>
</ul>`;

export function createUi(root: HTMLElement, callbacks: UiCallbacks): Ui {
  const url = new URL(location.href);
  const notice = url.searchParams.has('mute') ? '<p class="muted">Đang tắt tiếng · <a>Bật âm thanh</a></p>' : '';
  const storage = createStorage();
  let settings: Settings = { ...DEFAULT_SETTINGS };
  root.innerHTML = `
    <form class="panel" id="menu" hidden>
      <h1>Thoát khỏi mê cung</h1>
      <div class="modes" role="group" aria-label="Chế độ chơi">
        <button type="button" id="journeyTab" aria-controls="journey">Hành trình</button>
        <button type="button" id="freeTab" aria-controls="free">Chơi tự do</button>
        <button type="button" class="read"></button>
      </div>
      <div id="journey"><div id="levels"></div><p id="idea"></p><div id="routes"></div></div>
      <div id="free" hidden>
      ${choices('theme', 'Bối cảnh', THEME_LABELS)}
      ${choices('difficulty', 'Độ khó', Object.fromEntries(Object.entries(DIFFICULTIES).map(([id,d]) => [id,d.label])))}
      <p id="info"></p></div>
      ${view}
      <p id="record"></p>
      <details name="menu-help"><summary>Luật chơi</summary>${rules}</details>
      <details name="menu-help"><summary>Cài đặt</summary>${options}</details>
      <details name="menu-help"><summary>Phím điều khiển</summary>${controls}</details>${notice}
      <button type="button" class="primary" id="play">Bắt đầu <span aria-hidden="true">→</span></button>
    </form>
    <form class="panel" id="paused" hidden>
      <h2>Tạm dừng</h2>${notice}
      <div id="status"><strong></strong><time></time><div></div></div>
      <button type="button" class="primary" id="resume">Tiếp tục</button>
      <div class="pair"><button type="button" id="restart">Chơi lại màn này</button>
        <button type="button" class="back">Về trình đơn</button></div>
      <button type="button" class="read"></button>
      ${view}
      <details name="pause-help"><summary>Cài đặt</summary>${options}</details>
      <details name="pause-help"><summary>Phím điều khiển</summary>${controls}</details>
      <details name="pause-help"><summary>Luật chơi</summary>${rules}</details>
    </form>
    <section class="panel" id="notebook" tabindex="-1" aria-label="Sổ tay thất lạc" hidden></section>
    <section class="panel" id="results" hidden>
      <h2>Đã thoát mê cung!</h2><p id="level"></p><p id="route"></p>
      <p id="progress"></p><strong id="unlock"></strong>
      <div id="stars" role="img"></div><strong id="finish"></strong>
      <p id="best"></p><p id="capped" hidden>Đã nhờ đom đóm dẫn đường nên được tối đa 2 sao</p><p id="race-note" hidden></p><p id="targets"></p>
      <button class="primary" id="next" hidden>Màn tiếp theo</button>
      <button class="primary" id="new">Mê cung mới</button>
      <button id="race" hidden>Đua với bóng của bạn</button>
      <div class="pair"><button id="retry">Chơi lại</button><button class="back">Menu</button></div>
    </section>
    <div id="playing" hidden>
      <div id="gloom"></div><div id="dot"></div>
      <button id="run" type="button" aria-label="Tự chạy" aria-pressed="false">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="16" cy="4" r="2"/>
          <path d="M5 10l4-4 5 2 3 4h5M14 8l-4 6 6 2-1 6M10 14l-4 5H2"/></svg>
        <strong>Chạy</strong><small></small>
      </button>
      <div class="stats"><time id="timer"></time><div id="keys" role="img"></div>
        <div id="clock" hidden><svg viewBox="0 0 24 24" aria-hidden="true">
          <g><circle cx="12" cy="12" r="5"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/></g>
          <path d="M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z"/></svg><time></time></div>
        <div id="objectives"></div>
        <div id="tool" hidden><strong></strong><span><kbd>Q</kbd> đặt xuống</span></div>
        <div id="torch" hidden><span></span><meter min="0" max="100" aria-label="Nhiên liệu"></meter></div>
      </div>
      <div id="intro" hidden><strong></strong><span></span></div>
      <div id="quick"><span><kbd>F</kbd> Phấn</span><span><kbd>H</kbd> Gợi ý</span><span><kbd>M</kbd> Bản đồ</span></div>
      <div id="prompt" hidden><kbd>E</kbd> <strong></strong></div>
      <canvas id="map" hidden aria-label="Bản đồ khu vực đã đi"></canvas>
    </div>
    <div id="fade"></div>
    <div id="toast" role="status" aria-live="polite"></div>
    <div id="loading" role="status" hidden>Đang dựng mê cung…</div>`;
  const el = (selector: string) => root.querySelector<HTMLElement>(selector)!;
  url.searchParams.delete('mute');
  root.querySelectorAll<HTMLAnchorElement>('.muted a').forEach(a => a.href = url.href);
  const run = el('#run'), clock = el('#clock'), hour = el('#clock time');
  run.onclick = () => { run.blur(); callbacks.onToggleRun(); };
  let lastMinute = -1, auto = false, moving = false;
  let journey = true, selected = LEVELS[0], shown: readonly JourneyLevel[] = LEVELS;
  /** Bối cảnh của ván đang chơi; null khi ở menu. */
  let playing: ThemeId | null = null;
  const list = el('#levels');
  const menuTheme = () => journey ? selected.theme : settings.theme;
  function preview() {
    const theme = menuTheme();
    root.dataset.theme = theme;
    callbacks.onPreview(theme);
  }
  function select(index: number, notify = true) {
    selected = shown[index];
    Array.from(list.children).forEach((row, i) => row.setAttribute('aria-pressed', String(index === i)));
    el('#idea').textContent = selected.idea;
    refreshRoutes();
    if (notify) preview();
  }
  /** Kỷ lục từng lối của màn đang chọn; lối chưa tìm ra thì không nói là lối nào. */
  function refreshRoutes() {
    const saved = storage.loadJourney()[selected.id] ?? {};
    const found = selected.routes.filter(route => saved[route]);
    el('#routes').replaceChildren(...found.map(route => {
      const best = saved[route]!, line = document.createElement('div');
      line.innerHTML = `<span>${ROUTE_LABELS[route]}</span><span class="score">${best.medal ? medalIcon : ''}${starRow(best.stars)}</span><time>${time(best.seconds)}</time>`;
      if (storage.loadGhost(selected.id, route)?.seed === selected.seed) {
        const race = document.createElement('button');
        race.type = 'button';
        race.textContent = 'Đua';
        race.setAttribute('aria-label', `Đua với bóng của bạn qua ${ROUTE_LABELS[route]}`);
        race.onclick = () => callbacks.onPlayLevel(selected.id, route);
        line.append(race);
      }
      return line;
    }));
    const missing = selected.routes.length - found.length;
    if (missing && found.length) {
      const line = document.createElement('div');
      line.className = 'missing';
      line.textContent = `Còn ${missing} lối chưa tìm ra`;
      el('#routes').append(line);
    }
    const finds = storage.loadFinds();
    const lost = PAGES.filter(p => p.levelId === selected.id && !finds.has(p.id)).length;
    // Chưa từng nhặt trang nào thì để người chơi tự bất ngờ.
    if (lost && PAGES.some(p => finds.has(p.id))) {
      const line = document.createElement('div');
      line.className = 'missing';
      line.textContent = `Còn ${lost} trang sổ tay giấu ở đây`;
      el('#routes').append(line);
    }
  }
  function refreshNotebook() {
    const finds = storage.loadFinds(), count = PAGES.filter(p => finds.has(p.id)).length;
    for (const button of root.querySelectorAll<HTMLElement>('.read')) {
      button.hidden = !count;
      button.textContent = `Sổ tay ${count}/${PAGES.length}`;
    }
  }
  function refreshLevels() {
    const saved = storage.loadJourney();
    shown = storage.loadFinds().has(HIDDEN_LEVEL.id) || saved[HIDDEN_LEVEL.id] ? [...LEVELS, HIDDEN_LEVEL] : LEVELS;
    const stars = shown.map(level => level.routes.map(route => saved[level.id]?.[route]?.stars ?? 0).filter(Boolean));
    let target = 0, pending = -1;
    list.replaceChildren(...shown.map((level, i) => {
      const row = document.createElement('button');
      row.type = 'button';
      const hidden = level === HIDDEN_LEVEL;
      row.disabled = !hidden && i > 0 && !stars[i - 1].length;
      // Màn ẩn mở lúc nào cũng được nên không chen vào thứ tự hành trình.
      if (!row.disabled && !hidden) {
        target = i;
        if (!stars[i].length) pending = i;
      }
      const best = Math.max(0, ...stars[i]);
      row.innerHTML = `<b>${pad(levelNumber(level))}</b><span><strong>${level.name}</strong>
        <small>${THEME_LABELS[level.theme]} · ${progress(stars[i].length, level.routes.length)}</small></span>
        <span class="score" aria-label="${best} sao">${starRow(best)}</span>
        ${row.disabled ? '<small class="locked">Đã khóa</small>' : ''}`;
      row.onclick = () => select(i);
      return row;
    }));
    select(pending < 0 ? target : pending, false);
  }
  function mode(active: boolean) {
    journey = active;
    el('#journeyTab').setAttribute('aria-pressed', String(active));
    el('#freeTab').setAttribute('aria-pressed', String(!active));
    el('#journey').hidden = !active;
    el('#free').hidden = el('#record').hidden = active;
    if (active) list.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' });
    preview();
  }
  el('#journeyTab').onclick = () => mode(true);
  el('#freeTab').onclick = () => mode(false);
  el('#play').onclick = () => journey ? callbacks.onPlayLevel(selected.id) : callbacks.onPlay();
  el('#resume').onclick = () => callbacks.onResume();
  el('#race').onclick = () => callbacks.onRace();
  el('#new').onclick = () => callbacks.onNewMaze();
  el('#retry').onclick = el('#restart').onclick = () => callbacks.onRetry();
  root.querySelectorAll<HTMLButtonElement>('.back').forEach(b => b.onclick = () => callbacks.onMenu());

  function record() {
    const best = storage.getRecord(settings.theme, settings.difficulty);
    el('#record').textContent = best ? 'Kỷ lục · ' + time(best.seconds) : '';
  }
  function setSettings(next: Settings) {
    settings = { ...next };
    root.dataset.theme = playing ?? menuTheme();
    root.dataset.view = next.view;
    root.dataset.motion = next.motion;
    const d = DIFFICULTIES[next.difficulty];
    const count = freeSpec(next.difficulty, next.theme).routes.length;
    el('#info').textContent = `${d.size} × ${d.size} ô · ${d.keys} chìa khóa · ${count} lối thoát · ${d.minimap ? 'Có' : 'Không có'} bản đồ`;
    for (const input of root.querySelectorAll('input')) {
      const value = settings[input.name as keyof Settings];
      if (typeof value === 'number') {
        input.value = String(value);
        input.nextElementSibling!.textContent = input.name === 'volume'
          ? Math.round(value * 100) + '%' : value.toFixed(2).replace('.', ',') + '×';
      } else input.checked = input.value === value;
    }
    record();
  }
  root.addEventListener('input', e => {
    const input = e.target;
    if (!(input instanceof HTMLInputElement)) return;
    setSettings({ ...settings, [input.name]: input.type === 'range' ? input.valueAsNumber : input.value });
    callbacks.onSettings({ ...settings });
    if (input.name === 'theme') preview();
  });
  const toast = el('#toast'), loading = el('#loading');
  let timeout: number;
  /** Bảng nằm dưới cuốn sổ, hiện lại khi gấp sổ; null thì gấp sổ là chơi tiếp. */
  let under: HTMLElement | null = null;
  const notebook = el('#notebook');
  const readNotebook = createNotebook(notebook, () => storage.loadFinds(), () => {
    if (!under) return callbacks.onResume();
    notebook.hidden = true;
    under.hidden = false;
    focusPrimary();
  });
  root.querySelectorAll<HTMLButtonElement>('.read').forEach(b => b.onclick = () => {
    under = b.closest<HTMLElement>('.panel')!;
    under.hidden = true;
    readNotebook();
  });
  function focusPrimary() {
    root.querySelector<HTMLElement>('.panel:not([hidden]) .primary:not([hidden])')?.focus({ preventScroll: true });
  }
  function show(screen: Screen) {
    clearTimeout(timeout);
    toast.textContent = '';
    root.dataset.screen = screen;
    refreshNotebook();
    for (const panel of root.querySelectorAll<HTMLElement>('.panel, #playing')) {
      panel.hidden = panel.id !== screen;
      if (!panel.hidden) panel.scrollTop = 0;
    }
    if (screen === 'menu') {
      playing = null;
      record();
      refreshLevels();
      mode(journey);
    }
    focusPrimary();
  }
  const timer = el('#timer'), keys = el('#keys'), torch = el('#torch');
  const gauge = torch.querySelector('meter')!, fuel = el('#torch span');
  const map = el('#map') as HTMLCanvasElement;
  let lastTick = -1, lastKeys = -1, total = -1, lastFuel = -1;
  const tool = el('#tool'), prompt = el('#prompt'), objectives = el('#objectives');
  let held: ToolKind | null = null, action: string | null = null;
  /** null: chưa vẽ lần nào kể từ khi vào mê cung này. */
  let previous: Objective[] | null = null;
  let heavy: boolean | null = null, gloom = '', introTimer: number;
  const runNote = run.querySelector('small')!, shade = el('#gloom'), dot = el('#dot');
  const intro = el('#intro'), fade = el('#fade');
  /** Chạy lại một hiệu ứng CSS từ đầu. */
  function replay(node: Element, name: string) {
    node.classList.remove(name);
    void (node as HTMLElement).offsetWidth;
    node.classList.add(name);
  }
  setSettings(settings);
  return {
    show, setSettings,
    intro(theme, title, text) {
      playing = theme;
      root.dataset.theme = theme;
      const level = [...LEVELS, HIDDEN_LEVEL].find(l => title.endsWith(l.name));
      if (journey && level) selected = level;
      el('#status strong').textContent = title;
      intro.querySelector('strong')!.textContent = title;
      intro.querySelector('span')!.textContent = text;
      intro.hidden = false;
      replay(intro, 'show');
      replay(fade, 'open');
      clearTimeout(introTimer);
      introTimer = window.setTimeout(() => intro.hidden = true, 6000);
      previous = null;
      lastKeys = -1;
    },
    updateHud(state) {
      if (heavy !== state.heavy) {
        heavy = state.heavy;
        run.classList.toggle('heavy', heavy);
        runNote.textContent = heavy ? 'Đang mang đồ nặng' : 'Shift giữ · R bật/tắt';
      }
      // Rìa màn hình tối và đỏ dần khi đuốc sắp tắt.
      const level = state.torch === null || state.torch > .25 ? '' : state.torch > 0 ? 'low' : 'out';
      if (level !== gloom) shade.className = gloom = level;
      if (held !== state.tool) {
        held = state.tool;
        tool.hidden = !held;
        if (held) tool.querySelector('strong')!.innerHTML = (held === 'rope' ? ropeIcon : toolIcon) + TOOL_LABELS[held];
      }
      if (action !== state.prompt) {
        action = state.prompt;
        prompt.hidden = !action;
        dot.classList.toggle('active', !!action);
        if (action) prompt.querySelector('strong')!.textContent = action;
      }
      const tasks = state.objectives;
      const old = previous;
      if (!old || old.length !== tasks.length || tasks.some((t, i) =>
        t.done !== old[i].done || t.text !== old[i].text)) {
        previous = tasks.map(t => ({ ...t }));
        objectives.replaceChildren(...tasks.map(t => {
          const line = document.createElement('div');
          line.classList.toggle('done', t.done);
          line.dataset.route = t.route;
          line.textContent = (t.done ? '✓ ' : '○ ') + t.text;
          return line;
        }));
        if (!tasks.length) objectives.textContent = '○ Tìm một lối ra';
        el('#status div').innerHTML = objectives.innerHTML;
      }
      if (auto !== state.autoRun) {
        auto = state.autoRun;
        run.setAttribute('aria-pressed', String(auto));
      }
      if (moving !== state.running) {
        moving = state.running;
        run.classList.toggle('running', moving);
      }
      const minute = state.hour === null ? -1 : Math.floor(state.hour * 60) % 1440;
      if (minute !== lastMinute) {
        if (clock.hidden !== (minute < 0)) clock.hidden = minute < 0;
        if (minute >= 0) {
          hour.textContent = pad(Math.floor(minute / 60)) + ':' + pad(minute % 60);
          clock.classList.toggle('night', minute < 360 || minute >= 1080);
        }
        lastMinute = minute;
      }
      const tick = Math.floor(state.seconds * 10);
      if (tick !== lastTick) {
        lastTick = tick;
        el('#status time').textContent = timer.textContent = time(state.seconds).slice(0, -1);
      }
      if (lastKeys !== state.keys || total !== state.totalKeys) {
        const gained = lastKeys >= 0 && state.keys > lastKeys;
        lastKeys = state.keys;
        total = state.totalKeys;
        keys.hidden = total === 0;
        keys.innerHTML = keyIcon.repeat(total);
        Array.from(keys.children).forEach((icon, i) => icon.classList.toggle('found', i < lastKeys));
        if (gained) keys.children[lastKeys - 1]?.classList.add('gained');
        keys.setAttribute('aria-label', `${lastKeys} trên ${total} chìa khóa`);
      }
      // Phân biệt đuốc đã tắt với mức còn dưới 1%.
      const percent = state.torch === null ? -1 : state.torch === 0 ? 0 : Math.max(.5, Math.floor(state.torch * 100));
      if (percent !== lastFuel || torch.dataset.light !== state.light) {
        torch.dataset.light = state.light;
        lastFuel = percent;
        if (torch.hidden !== (percent < 0)) torch.hidden = percent < 0;
        if (percent >= 0) {
          gauge.value = percent;
          torch.classList.toggle('low', percent < 25);
          const name = state.light === 'lantern' ? 'Đèn' : 'Đuốc';
          fuel.textContent = name + (percent === 0 ? ' đã tắt' : (percent < 25 ? ' yếu ' : ' ') + (percent < 1 ? '<1' : percent) + '%');
        }
      }
    },
    openNotebook() {
      under = null;
      el('#paused').hidden = true;
      readNotebook();
    },
    updateMinimap: state => drawMap(map, state),
    toast(message, seconds = 2.5) {
      clearTimeout(timeout);
      toast.textContent = message;
      replay(toast, 'pop');
      timeout = window.setTimeout(() => toast.textContent = '', seconds * 1000);
    },
    showResults(r) {
      const j = r.journey, next = j?.nextId ?? null;
      el('#level').textContent = j ? findLevel(j.levelId)?.name ?? ''
        : THEME_LABELS[r.theme] + ' · ' + DIFFICULTIES[r.difficulty].label;
      el('#route').textContent = 'Lối thoát · ' + ROUTE_LABELS[r.route];
      el('#progress').textContent = j ? progress(j.found, j.total) : '';
      el('#unlock').textContent = !j ? '' : j.levelId === HIDDEN_LEVEL.id ? 'Bạn đã đi hết những gì cuốn sổ còn nhớ!' : next === null ? 'Chúc mừng bạn đã hoàn thành Hành trình!'
        : j.unlocked ? 'Đã mở khóa ' + (LEVELS.find(l => l.id === next)?.name ?? 'màn tiếp theo') + '!' : '';
      el('#new').hidden = !!j;
      el('#next').hidden = next === null;
      el('#next').onclick = next === null ? null : () => callbacks.onPlayLevel(next);
      el('#retry').classList.toggle('primary', !!j && next === null);
      el('#stars').innerHTML = [...starRow(r.stars)].map(s => `<span${s === '★' ? ' class="won"' : ''}>${s}</span>`).join('') + (r.medal ? medalIcon : '');
      el('#race').hidden = !r.canRace;
      const note = el('#race-note'), gap = r.behindGhost;
      note.hidden = gap === null;
      if (gap !== null) note.textContent = hundredths(Math.abs(gap)) === 0 ? 'Về cùng lúc với bóng'
        : `${gap < 0 ? 'Nhanh' : 'Chậm'} hơn bóng ${time(Math.abs(gap))}`;
      note.classList.toggle('won', gap !== null && gap < 0);
      el('#capped').hidden = !r.hinted;
      el('#best').classList.toggle('new', r.newRecord);
      el('#stars').setAttribute('aria-label', r.stars + ' sao' + (r.medal ? ', huy chương Thợ săn' : ''));
      el('#finish').textContent = time(r.seconds);
      el('#best').textContent = (r.newRecord ? 'Kỷ lục mới! ' : 'Kỷ lục · ') + time(r.best.seconds);
      el('#targets').innerHTML = `Huy chương Thợ săn nếu hoàn thành trong ${time(r.medalSeconds)}<br>
        3 sao nếu hoàn thành trong ${time(r.parSeconds * STARS.three)}<br>
        2 sao nếu hoàn thành trong ${time(r.parSeconds * STARS.two)}<br>Lâu hơn được 1 sao`;
      show('results');
      replay(fade, 'escape');
    },
    setLoading(active) {
      loading.hidden = !active;
      for (const panel of root.querySelectorAll<HTMLElement>('.panel')) panel.inert = active;
      if (!active) focusPrimary();
    },
  };
}
