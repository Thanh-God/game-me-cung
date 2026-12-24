import { randInt, type Rng } from './rng';

/** Bắc, Đông, Nam, Tây. Bắc là -Z trong không gian 3D. */
export const DX = [0, 1, 0, -1];
export const DY = [-1, 0, 1, 0];
export const opposite = (dir: number) => (dir + 2) % 4;

export class Maze {
  /** Mỗi ô giữ 4 bit tường, bit thứ `dir` bật nghĩa là có tường ở hướng đó. */
  readonly walls: Uint8Array;

  constructor(readonly width: number, readonly height: number) {
    this.walls = new Uint8Array(width * height).fill(15);
  }

  get size() { return this.width * this.height; }
  index(x: number, y: number) { return y * this.width + x; }
  x(cell: number) { return cell % this.width; }
  y(cell: number) { return Math.floor(cell / this.width); }
  inside(x: number, y: number) { return x >= 0 && y >= 0 && x < this.width && y < this.height; }
  hasWall(cell: number, dir: number) { return (this.walls[cell] & (1 << dir)) !== 0; }

  neighbor(cell: number, dir: number): number {
    const x = this.x(cell) + DX[dir];
    const y = this.y(cell) + DY[dir];
    return this.inside(x, y) ? this.index(x, y) : -1;
  }

  carve(cell: number, dir: number) {
    const next = this.neighbor(cell, dir);
    if (next < 0) throw new Error('Không thể phá tường biên');
    this.walls[cell] &= ~(1 << dir);
    this.walls[next] &= ~(1 << opposite(dir));
  }

  exits(cell: number) {
    return [0, 1, 2, 3].filter((d) => !this.hasWall(cell, d));
  }

  isDeadEnd(cell: number) { return this.exits(cell).length === 1; }
}

export function generateMaze(width: number, height: number, rng: Rng): Maze {
  const maze = new Maze(width, height);
  const seen = new Uint8Array(maze.size);
  const stack = [randInt(rng, maze.size)];
  seen[stack[0]] = 1;

  while (stack.length) {
    const cell = stack[stack.length - 1];
    const options = [0, 1, 2, 3].filter((d) => {
      const n = maze.neighbor(cell, d);
      return n >= 0 && !seen[n];
    });
    if (!options.length) { stack.pop(); continue; }
    const dir = options[randInt(rng, options.length)];
    const next = maze.neighbor(cell, dir);
    maze.carve(cell, dir);
    seen[next] = 1;
    stack.push(next);
  }
  return maze;
}
