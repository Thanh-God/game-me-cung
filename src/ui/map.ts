import type { MinimapState } from '../contracts';
import { DX, DY } from '../maze/generate';

import type { RouteKind, SymbolId, ToolKind } from '../levels';

const colors: Record<RouteKind, string> = {
  keys: '#ffd452', axe: '#ff8054', levers: '#89cfff', rope: '#75ffae', secret: '#ed98ff',
};
const letters: Record<ToolKind, string> = { axe: 'R', rope: 'D' };
const symbols: Record<SymbolId, string> = { sun: '☀', moon: '☾', star: '★', wave: '≈' };

export function drawMap(canvas: HTMLCanvasElement, state: MinimapState | null) {
  if (canvas.hidden !== !state) canvas.hidden = !state;
  if (!state) return;
  const { plan: { maze }, visited, x, y, yaw, exits, tools, bolts, marks } = state;
  const size = Math.round(canvas.clientWidth * window.devicePixelRatio);
  if (!size) return;
  if (canvas.width !== size) canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  const step = size / (maze.width + 1);
  ctx.save();
  ctx.scale(step, step);
  ctx.translate(1, 1);
  ctx.fillStyle = '#bfa57b';
  for (const c of visited) ctx.fillRect(maze.x(c) - .5, maze.y(c) - .5, 1, 1);
  ctx.strokeStyle = '#241e19';
  ctx.lineWidth = .14;
  ctx.beginPath();
  for (const c of visited) {
    for (let i = 0; i < 4; i++) {
      if (!maze.hasWall(c, i)) continue;
      const a = maze.x(c) + DX[i] / 2, b = maze.y(c) + DY[i] / 2;
      ctx.moveTo(a - DY[i] / 2, b + DX[i] / 2);
      ctx.lineTo(a + DY[i] / 2, b - DX[i] / 2);
    }
  }
  ctx.stroke();
  // Cửa then: vạch nâu, chấm sáng ở phía rút được then.
  for (const { cell, dir, open } of bolts) {
    ctx.save();
    ctx.translate(maze.x(cell), maze.y(cell));
    ctx.rotate(dir * Math.PI / 2);
    ctx.fillStyle = open ? '#8d6a45' : '#b4552d';
    if (open) {
      ctx.fillRect(-.5, -.6, .2, .2);
      ctx.fillRect(.3, -.6, .2, .2);
    } else {
      ctx.fillRect(-.5, -.6, 1, .2);
      ctx.fillStyle = '#ffe2a6';
      ctx.fillRect(-.14, -.38, .28, .16);
    }
    ctx.restore();
  }
  for (const m of marks) {
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(-m.yaw);
    ctx.strokeStyle = '#fffdf2';
    ctx.lineWidth = .12;
    ctx.beginPath();
    ctx.moveTo(0, .32);
    ctx.lineTo(0, -.3);
    ctx.moveTo(-.22, -.06);
    ctx.lineTo(0, -.32);
    ctx.lineTo(.22, -.06);
    ctx.stroke();
    ctx.restore();
  }
  for (const { cell, dir, route, open } of exits) {
    ctx.save();
    ctx.translate(maze.x(cell), maze.y(cell));
    ctx.rotate(dir * Math.PI / 2);
    ctx.fillStyle = colors[route];
    ctx.fillRect(-.48, -.68, .22, .35);
    ctx.fillRect(.26, -.68, .22, .35);
    if (!open) {
      ctx.fillRect(-.3, -.63, .6, .25);
      ctx.fillRect(-.1, -.84, .2, .64);
    }
    ctx.restore();
  }
  ctx.font = 'bold .76px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const tool of tools) {
    ctx.fillStyle = '#18383c';
    ctx.beginPath();
    ctx.arc(tool.x, tool.y, .48, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9efff6';
    ctx.fillText(letters[tool.kind], tool.x, tool.y, .81);
  }
  ctx.save();
  if (state.well !== null) {
    ctx.beginPath();
    ctx.arc(maze.x(state.well), maze.y(state.well), .39, 0, Math.PI * 2);
    ctx.strokeStyle = '#42e3ff';
    ctx.fillStyle = '#113550';
    ctx.fill();
    ctx.stroke();
  }
  ctx.font = 'bold 1px sans-serif';
  for (const { cell, dir, symbol, down } of state.levers) {
    const a = maze.x(cell) + DX[dir] * .28, b = maze.y(cell) + DY[dir] * .28;
    ctx.fillStyle = down ? '#135338' : '#37243b';
    ctx.fillRect(a - .5, b - .5, 1, 1);
    ctx.fillStyle = down ? '#83ffac' : '#ffdf80';
    ctx.fillText(symbols[symbol], a, b, .94);
  }
  ctx.restore();
  if (state.ghost) {
    ctx.beginPath();
    ctx.arc(state.ghost.x, state.ghost.y, .36, 0, Math.PI * 2);
    ctx.fillStyle = '#4aa8ff';
    ctx.fill();
    ctx.stroke();
  }
  ctx.translate(x, y);
  ctx.rotate(-yaw);
  ctx.beginPath();
  ctx.moveTo(0, -.57);
  ctx.lineTo(.38, .41);
  ctx.lineTo(0, .24);
  ctx.lineTo(-.38, .41);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = 'white';
  ctx.fill();
  ctx.restore();
}
