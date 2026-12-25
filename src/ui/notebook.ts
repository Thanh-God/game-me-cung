import { findLevel, levelNumber, type SymbolId } from '../levels';
import { PAGES, type Page } from '../notebook';

const SYMBOLS: Record<SymbolId, string> = {
  sun: '<circle r="6"/><path d="M0-10v-5M0 10v5M10 0h5M-10 0h-5M7-7l4-4M-7 7l-4 4M7 7l4 4M-7-7l-4-4"/>',
  moon: '<path d="M5-12A12 12 0 1 0 5 12 10 10 0 0 1 5-12Z"/>',
  star: '<path d="M0-14 4-4 14-4 6 2 9 12 0 6-9 12-6 2-14-4-4-4Z"/>',
  wave: '<path d="M-14-7q5-6 10 0t10 0 8-2M-14 1q5-6 10 0t10 0 8-2M-14 9q5-6 10 0t10 0 8-2"/>',
};
const at = (x: number, y: number, body: string, more = '') => `<g transform="translate(${x} ${y}) ${more}">${body}</g>`;
const strokes = (count: number) => Array.from({ length: count }, (_, i) => `M${(i - (count - 1) / 2) * 8} 0v11`).join('');
const arrow = (x: number, y: number, turn: number) => at(x, y, '<path class="chalk" d="M0 17V-15M-10-4 0-16 10-4"/>', `rotate(${turn})`);
const star = (x: number, y: number, size = 0.5) => at(x, y, SYMBOLS.star, `scale(${size})`);
/** Đài nước nhìn ngang. */
const fountain = '<path d="M-52 34h104l-7 26h-90zM-8 34V4h16v30M-26-6h52L16 6h-32zM0-6v-16"/>';
const spray = '<path class="thin" d="M0-22q-20-16-27 12M0-22q20-16 27 12M0-24v-10M-24 2v28M24 2v28"/>';
const bricks = '<path class="thin" d="M0 28h70M0 56h70M0 84h70M0 112h70M35 0v28M18 28v28M52 28v28M35 56v28M18 84v28M52 84v28M35 112v28"/>';

/** Tranh của từng trang, khung 240 × 170. */
const DRAWINGS: Record<string, string> = {
  'vuon-nhap-mon': `<path d="M90 6v52H8M150 6v52h82M8 116h82v48M150 164v-48h82"/>${arrow(120, 88, 90)}
    <path class="thin" d="M120 150v-22M120 44V22" stroke-dasharray="5 6"/>`,
  'kho-cui': `<path d="M18 132V44q26-26 52 0v88z"/><path class="thin" d="M31 130V38M44 130V32M57 130V38"/><path class="bold" d="M20 62h48M20 112h48M24 110 64 64"/>
    <path d="M84 132l9-4M100 120l8 5M116 128l9-5M131 114l8 6M146 124l9-5M160 112l8 5" />
    <path d="M182 134q-6-22 0-26h38q6 4 0 26zM196 108l10-60M206 50q16-10 22 8-12 2-24 6z"/>`,
  // Nhìn từ trên xuống: cánh cửa giữa hai bức tường, then ở phía dưới, đường vòng nét đứt.
  'thanh-co': `<path d="M6 62h74v22H6zM160 62h38v22h-38z"/><path d="M80 68h80v10H80z"/><path class="bold" d="M70 92h100"/>
    <path d="M92 84v16M148 84v16"/><path class="chalk" d="M120 142v-26M112 124l8-9 8 9"/>
    <path class="thin" d="M120 24h70q34 0 34 48 0 66-60 72h-30M142 136l-9 8 9 8" stroke-dasharray="6 6"/><circle cx="112" cy="24" r="6"/>`,
  'vuon-tuong': `<path d="M22 150V34q98-34 196 0v116z"/>${[52, 98, 144, 190].map((x, i) => `<circle cx="${x}" cy="76" r="19"/>
    ${at(x, 76, '<path class="thin" d="M-7 0h14"/>')}${at(x, 108, `<path class="bold" d="${strokes(i + 1)}"/>`)}`).join('')}`,
  'gieng-co': `${at(120, 88, fountain + spray)}<path class="thin" d="M12 148h216"/>
    ${[34, 206].map((x, i) => at(x, 72 + i * 16, '<circle r="9"/><path d="M0 9v30M0 30h9M0 38h7"/>')).join('')}
    <path class="thin" d="M14 26q14-14 28 0t28 0M170 26q14-14 28 0t28 0"/>`,
  'gieng-co/gieng': `${at(18, 14, bricks)}<path class="bold" d="M88 14v140"/><path d="M168 154V96M160 96h16l-3-12h-10z"/>
    <path d="M168 84q-2-16 14-20 14-2 26-14-2 26-18 32-12 6-22 2z"/><path class="thin" d="M98 40h40M98 66h48M98 92h34M98 118h46M138 40l-7-5M146 66l-7-5M132 92l-7-5M144 118l-7-5"/>`,
  'hanh-lang-gio': `<circle cx="120" cy="86" r="30"/><circle cx="120" cy="86" r="22"/><circle cx="120" cy="86" r="6"/>
    <path class="thin" d="M108 80q6-5 12 0t12 0M108 94q6-5 12 0t12 0"/>${arrow(120, 28, 180)}${arrow(120, 146, 0)}${arrow(58, 86, 90)}${arrow(182, 86, -90)}`,
  'vuon-nua-dem': `${at(120, 104, fountain)}${at(44, 42, SYMBOLS.sun, 'scale(1.3)')}<path class="bold" d="M22 64 66 20"/>
    ${at(180, 38, SYMBOLS.moon, 'scale(1.4)')}${star(104, 30, 0.6)}${star(136, 52, 0.4)}${star(214, 66, 0.5)}${star(146, 18, 0.35)}${star(210, 18, 0.35)}`,
  'vuon-nua-dem/gieng': `<path d="M24 34h192l-22 40H46z"/><path class="thin" d="M36 46h30M174 46h30M46 60h26M168 60h26"/>
    <path d="M46 74q74 116 148 0"/>${star(120, 98, 0.8)}${star(88, 92, 0.45)}${star(152, 90, 0.5)}${star(104, 122, 0.35)}${star(140, 118, 0.4)}
    <path class="thin" d="M120 4v22M112 18l8 9 8-9"/>`,
  'dai-me-cung': `<path d="M16 150V44q56-26 112 0v106z"/>${[36, 60, 84, 108].map((x) => `<circle cx="${x}" cy="82" r="10"/>`).join('')}
    <path class="thin" d="M28 118l18-8M58 124l22-9M96 116l18-6"/>${[0, 1, 2, 3].map((i) => at(152 + i * 11, 48 + i * 17, '<path class="page" d="M0 0h32v42H0z"/><path class="bold" d="M24 5v7"/>')).join('')}`,
};

function sheet(page: Page | undefined, found: ReadonlySet<string>, number: number) {
  if (!page) return '<article class="sheet blank"></article>';
  if (!found.has(page.id)) {
    const level = findLevel(page.levelId)!;
    return `<article class="sheet lost"><p>Trang ${number} đã bị xé mất</p>
      <small>${page.below ? 'Rơi đâu đó dưới giếng' : 'Rơi đâu đó'} ở màn ${levelNumber(level)}, ${level.name}</small></article>`;
  }
  const { corner } = page;
  return `<article class="sheet"><h3>${page.title}</h3>
    <svg class="ink" viewBox="0 0 240 170" aria-hidden="true">${DRAWINGS[page.id]}</svg><p>${page.text}</p>
    ${corner ? `<svg class="ink corner" viewBox="-20 -18 40 54" role="img" aria-label="Ký hiệu và ${corner.strokes} vạch">
      ${SYMBOLS[corner.symbol]}${at(0, 21, `<path class="bold" d="${strokes(corner.strokes)}"/>`)}</svg>` : ''}
    <small>${number}</small></article>`;
}

/** Cuốn sổ mở hai trang một. `closed` được gọi khi người chơi gấp sổ. */
export function createNotebook(panel: HTMLElement, finds: () => ReadonlySet<string>, closed: () => void) {
  panel.innerHTML = `<div class="spread"></div>
    <div class="turn"><button type="button" class="prev">Trang trước</button><span></span><button type="button" class="forth">Trang sau</button></div>
    <button type="button" class="primary">Gấp sổ</button>
    <svg width="0" height="0" aria-hidden="true"><filter id="hand"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="4"/></filter></svg>`;
  const get = <T extends HTMLElement>(selector: string) => panel.querySelector<T>(selector)!;
  const [prev, forth] = [get<HTMLButtonElement>('.prev'), get<HTMLButtonElement>('.forth')];
  const last = Math.ceil(PAGES.length / 2) - 1;
  let open = 0;
  let known: ReadonlySet<string> | null = null;

  function turn(to: number) {
    open = Math.max(0, Math.min(last, to));
    const found = finds();
    get('.spread').innerHTML = [0, 1].map((i) => sheet(PAGES[open * 2 + i], found, open * 2 + i + 1)).join('');
    get('.turn span').textContent = `Đã nhặt ${PAGES.filter((p) => found.has(p.id)).length}/${PAGES.length} trang`;
    prev.disabled = open === 0;
    forth.disabled = open === last;
    // Nút vừa bị khóa sẽ mất tiêu điểm, kéo theo mất luôn phím tắt.
    if (!panel.contains(document.activeElement) || (document.activeElement as HTMLButtonElement).disabled) panel.focus({ preventScroll: true });
  }
  prev.onclick = () => turn(open - 1);
  forth.onclick = () => turn(open + 1);
  get('.primary').onclick = closed;
  panel.addEventListener('keydown', (e) => {
    if (e.code === 'ArrowLeft') turn(open - 1);
    else if (e.code === 'ArrowRight') turn(open + 1);
    else if (e.code === 'Escape' || e.code === 'KeyN') closed();
    else return;
    // Không để phím N này mở lại sổ ngay sau khi gấp.
    e.stopPropagation();
    e.preventDefault();
  });
  return () => {
    const found = finds();
    // Mở đúng trang vừa nhặt; không có trang mới thì mở lại chỗ đang đọc.
    const fresh = PAGES.findIndex((p) => found.has(p.id) && known && !known.has(p.id));
    if (fresh >= 0) open = Math.floor(fresh / 2);
    else if (!known) open = Math.floor(Math.max(0, PAGES.findIndex((p) => found.has(p.id))) / 2);
    known = found;
    panel.hidden = false;
    turn(open);
    panel.focus({ preventScroll: true });
  };
}
