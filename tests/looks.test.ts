import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { freeSpec } from '../src/levels';
import { createLevel } from '../src/maze/placement';
import * as animals from '../src/world/creatures/models';
import { limb, lump, sculpt } from '../src/world/creatures/sculpt';
import { CELL } from '../src/config';
import { scatterGravel } from '../src/world/gravel';
import { BED, MORTAR, stoneCourses, stoneSlabs } from '../src/world/masonry';
import { cornerPosts, wallFaces } from '../src/world/MazeMesh';
import { vineFaces, vineGeometry } from '../src/world/plants/vines';
import { createRng } from '../src/maze/rng';
import { DX, DY } from '../src/maze/generate';

describe('nặn hình con vật', () => {
  it('hai khối chạm nhau thành một bề mặt kín, mặt hướng ra ngoài', () => {
    const g = sculpt([lump(0xff0000, [0, 0, 0], [0.1, 0.12, 0.2], [0.4, 0, 0]), limb(0x0000ff, [0, 0.05, -0.1], [0, 0.2, -0.3], 0.05, 0.03)], 0.02, 0.05);
    const index = [...g.index!.array];
    const edges = new Map<string, number>();
    for (let i = 0; i < index.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        const key = `${index[i + k]}-${index[i + ((k + 1) % 3)]}`;
        edges.set(key, (edges.get(key) ?? 0) + 1);
      }
    }
    // Mặt kín: mỗi cạnh được đi qua đúng một lần theo mỗi chiều.
    const open = [...edges.keys()].filter((key) => edges.get(key) !== edges.get(key.split('-').reverse().join('-')));
    expect(open).toEqual([]);

    const p = g.attributes.position;
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    let volume = 0;
    for (let i = 0; i < index.length; i += 3) {
      a.fromBufferAttribute(p, index[i]);
      b.fromBufferAttribute(p, index[i + 1]);
      c.fromBufferAttribute(p, index[i + 2]);
      volume += a.dot(b.cross(c)) / 6;
    }
    // Khối bầu dục chính đã là 0,01 m³; thể tích dương nghĩa là các mặt quay ra ngoài.
    expect(volume).toBeGreaterThan(0.0095);
    expect(volume).toBeLessThan(0.013);
  });

  const paint = animals.createPaint(0xffffff);
  it.each([
    ['chuột', animals.rat(paint, 0x444444)], ['thỏ', animals.rabbit(paint, 0x888888)], ['cáo', animals.fox(paint)],
    ['quạ', animals.crow(paint)], ['cú', animals.owl(paint)], ['nhện', animals.spider(paint)],
  ])('%s đứng đúng trên mặt đất', (_, { group, legs }: { group: THREE.Group; legs?: THREE.Mesh[] }) => {
    // Bỏ cánh vì cánh dang ra không liên quan tới chỗ đứng.
    const box = new THREE.Box3();
    group.updateMatrixWorld(true);
    group.children.filter((o) => legs || o.scale.x === 1 && o !== group.children.at(-2)).forEach((o) => box.expandByObject(o, true));
    expect(box.min.y).toBeGreaterThan(-0.015);
    expect(box.min.y).toBeLessThan(0.02);
  });
});

describe('tường đá xếp nổi', () => {
  it('đá không nhô quá mặt tường và phủ đủ mọi mặt', () => {
    const plan = createLevel(3, freeSpec('easy', 'dungeon'));
    const { group } = stoneCourses(plan, 3.2, new THREE.MeshStandardMaterial());
    let copies = 0;
    group.traverse((o) => {
      if (!(o instanceof THREE.InstancedMesh)) return;
      copies += o.count;
      o.geometry.computeBoundingBox();
      const { min, max } = o.geometry.boundingBox!;
      expect(min.y).toBeGreaterThan(-0.02);
      expect(max.y).toBeLessThan(3.23);
      // Mảng tường mỏng, còn cột thì dày bằng cả thân cột.
      if (max.z - min.z < 0.3) {
        expect(max.z).toBeLessThan(0.03);
        expect(min.z).toBeGreaterThan(-MORTAR - 0.001);
      } else expect(max.z).toBeLessThan(0.45);
    });
    expect(copies).toBe(wallFaces(plan).length + cornerPosts(plan).length);
  });
});

describe('mặt đất', () => {
  /** Mọi đỉnh của lớp phủ, tính theo hệ tọa độ của cảnh. */
  const heights = (group: THREE.Object3D) => {
    const all: number[] = [];
    const at = new THREE.Matrix4();
    const v = new THREE.Vector3();
    group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const { position } = o.geometry.attributes;
      for (let n = 0; n < (o instanceof THREE.InstancedMesh ? o.count : 1); n++) {
        if (o instanceof THREE.InstancedMesh) o.getMatrixAt(n, at);
        for (let i = 0; i < position.count; i++) all.push(v.fromBufferAttribute(position, i).applyMatrix4(at).y);
      }
    });
    return all;
  };

  it('phiến đá sàn và trần không che dấu phấn, không lòi khỏi khối hầm', () => {
    const { group } = stoneSlabs(createLevel(3, freeSpec('easy', 'dungeon')), 3.2, new THREE.MeshStandardMaterial());
    const all = heights(group);
    // Dấu phấn nằm ở độ cao 0,03.
    expect(all.filter((y) => y > 0.02 && y < 3.15)).toEqual([]);
    expect(all.filter((y) => y < -BED - 1e-6 || y > 3.2 + BED + 1e-6)).toEqual([]);
  });

  it('ô nào cũng được lát cả sàn lẫn trần, mặt đá quay vào trong', () => {
    const { maze, ...plan } = createLevel(3, freeSpec('easy', 'dungeon'));
    const { group } = stoneSlabs({ maze, ...plan }, 3.2, new THREE.MeshStandardMaterial());
    group.updateMatrixWorld(true);
    const ray = new THREE.Raycaster();
    for (let c = 0; c < maze.size; c++) {
      for (const way of [-1, 1]) {
        // Tia có thể lọt đúng mạch vữa nên thử vài điểm.
        const hits = [-1.1, -0.35, 0.4, 1.2].filter((d) => {
          ray.set(new THREE.Vector3(maze.x(c) * CELL + d, 1.6, maze.y(c) * CELL + d * 0.7), new THREE.Vector3(0, way, 0));
          return ray.intersectObject(group).length > 0;
        });
        expect(hits.length, `ô ${c}`).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('sỏi chỉ nhô lên vài phân', () => {
    const top = heights(scatterGravel(createLevel(3, freeSpec('easy', 'garden'))).group).reduce((a, b) => Math.max(a, b));
    expect(top).toBeGreaterThan(0.01);
    expect(top).toBeLessThan(0.06);
  });
});

describe('dây leo trong hầm', () => {
  it('nằm gọn trên mặt tường, không chìm vào đá và không chắn lối', () => {
    const g = vineGeometry(createRng(3), 3);
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    expect(min.x).toBeGreaterThan(-CELL / 2);
    expect(max.x).toBeLessThan(CELL / 2);
    expect(min.y).toBeGreaterThan(0);
    expect(max.y).toBeLessThanOrEqual(3);
    expect(min.z).toBeGreaterThan(0);
    expect(max.z).toBeLessThan(0.3);
    // Mặt trước của mọi lá phải quay ra lối đi, nếu không lá sẽ đen thui.
    const p = g.attributes.position;
    let away = 0;
    for (let i = 0; i < p.count; i += 3) {
      const area = (p.getX(i + 1) - p.getX(i)) * (p.getY(i + 2) - p.getY(i)) - (p.getX(i + 2) - p.getX(i)) * (p.getY(i + 1) - p.getY(i));
      if (area < 0) away++;
    }
    expect(away / (p.count / 3)).toBeLessThan(0.02);
  });

  it('chừa chỗ treo đuốc, cần gạt và công cụ', () => {
    let grown = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const plan = createLevel(seed, freeSpec('medium', 'dungeon'));
      const torches = wallFaces(plan).filter((_, i) => i % 5 === 0);
      const faces = vineFaces(plan, torches);
      grown += faces.length;
      expect(faces.filter((f) => torches.some((t) => t.x === f.x && t.z === f.z && t.dir === f.dir))).toEqual([]);
      for (const { cell, dir } of [...plan.levers, ...plan.tools]) {
        const x = plan.maze.x(cell) * CELL + DX[dir], z = plan.maze.y(cell) * CELL + DY[dir];
        expect(faces.some((f) => f.dir === dir && Math.hypot(f.x - x, f.z - z) < 1.2)).toBe(false);
      }
    }
    expect(grown).toBeGreaterThan(30);
  });
});
