import { ROUTE_LABELS, type RouteKind } from './levels';
import type { GhostRun, Journey } from './contracts';
import { DEFAULT_SETTINGS, type Settings, type Storage, type GameRecord } from './contracts';
import type { ThemeId, DifficultyId } from './config';

type Store = Pick<globalThis.Storage, 'getItem' | 'setItem'>;
const prefix = 'mecung.v1.';
const themes = ['dungeon', 'garden'] as const;
const difficulties = ['easy', 'medium', 'hard'] as const;

function clamp(value: unknown, min: number, max: number, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(min, Math.min(max, value)) : fallback;
}

function validate(value: unknown): Settings {
  const s = (value ?? {}) as Partial<Settings>;
  const d = DEFAULT_SETTINGS;
  return {
    theme: themes.find(t => t === s.theme) ?? d.theme,
    difficulty: difficulties.find(t => t === s.difficulty) ?? d.difficulty,
    quality: s.quality === 'high' || s.quality === 'low' || s.quality === 'medium' ? s.quality : d.quality,
    view: s.view === 'first' || s.view === 'third' ? s.view : d.view,
    sensitivity: clamp(s.sensitivity, 0.3, 2.5, d.sensitivity),
    volume: clamp(s.volume, 0, 1, d.volume),
    motion: s.motion === 'calm' || s.motion === 'full' ? s.motion : d.motion,
  };
}

function record(value: unknown): GameRecord | null {
  const { seconds, stars, medal } = (value ?? {}) as Partial<GameRecord>;
  return typeof seconds === 'number' && seconds > 0 && Number.isFinite(seconds)
    && (stars === 1 || stars === 2 || stars === 3) ? { seconds, stars, ...(medal === true && { medal }) } : null;
}

const better = (a: GameRecord | undefined, b: GameRecord): GameRecord => a
  ? { seconds: Math.min(a.seconds, b.seconds), stars: a.stars > b.stars ? a.stars : b.stars, ...((a.medal || b.medal) && { medal: true }) } : b;

function ghost(value: unknown): GhostRun | null {
  const { seed, seconds, path } = (value ?? {}) as Partial<GhostRun>;
  return typeof seed === 'number' && typeof seconds === 'number' && seconds > 0 && Number.isFinite(seconds)
    && typeof path === 'string' && path ? { seed, seconds, path } : null;
}

function isRoute(key: string): key is RouteKind {
  return typeof key === 'string' && Object.hasOwn(ROUTE_LABELS, key);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function browserStore() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

// Menu và lõi cùng thấy kỷ lục khi trình duyệt chặn ghi.
const shared = new Map<string, string>();
export function createStorage(store?: Store | null): Storage {
  const memory = store === undefined ? shared : new Map<string, string>();
  const disk = store === undefined ? browserStore() : store;
  /** `undefined` nghĩa là không đọc được, khác với chưa có dữ liệu. */
  function readDisk(key: string): string | null | undefined {
    if (!disk) return undefined;
    // Lỗi có thể chỉ thoáng qua, nên thử lại một lần.
    for (let tries = 0; tries < 2; tries++) {
      try { return disk.getItem(prefix + key); } catch { /* Bị chặn đọc. */ }
    }
    return undefined;
  }
  function parse(raw: string | null | undefined): unknown {
    try { return raw ? JSON.parse(raw) : null; } catch { return null; }
  }
  const read = (key: string) => parse(memory.get(key) ?? readDisk(key));
  /** `readable`: vừa đọc được bản cũ. Không đọc được thì đừng ghi đè lên nó, chỉ giữ tạm trong bộ nhớ. */
  function save(key: string, data: Settings | GameRecord | Journey | GhostRun | string[], readable = readDisk(key) !== undefined) {
    const raw = JSON.stringify(data);
    if (disk && readable) {
      try {
        disk.setItem(prefix + key, raw);
        memory.delete(key);
        return;
      } catch { /* Hết dung lượng hoặc bị chặn. */ }
    }
    memory.set(key, raw);
  }
  const valid = (t: ThemeId, d: DifficultyId) => themes.includes(t) && difficulties.includes(d);
  /**
   * Gộp bản trên đĩa với bản tạm trong bộ nhớ. `readable` phải là của chính lần đọc này:
   * đọc lại lần nữa để hỏi thì có thể nhận câu trả lời khác và ghi đè mất dữ liệu cũ.
   */
  function load<T extends GameRecord | Journey | GhostRun | string[] | null>(key: string, merge: (copies: unknown[]) => T) {
    const raw = readDisk(key), readable = raw !== undefined;
    const data = merge([parse(raw), parse(memory.get(key))]);
    // Trình duyệt đã cho đọc lại thì thử chuyển luôn bản tạm xuống đĩa.
    if (data && readable && memory.has(key)) save(key, data, readable);
    return { data, readable };
  }
  const loadRecord = (t: ThemeId, d: DifficultyId) => load(t + '.' + d, copies => {
    const [a, b] = copies.map(record);
    return a && b ? (b.seconds < a.seconds ? b : a) : a ?? b;
  });
  const loadRoutes = () => load('journey', copies => {
    const journey: Journey = Object.create(null);
    for (const data of copies) {
      if (!isObject(data)) continue;
      for (const [id, routes] of Object.entries(data)) {
        if (!isObject(routes)) continue;
        for (const [route, value] of Object.entries(routes)) {
          const best = record(value);
          if (isRoute(route) && best) (journey[id] ??= {})[route] = better(journey[id]?.[route], best);
        }
      }
    }
    return journey;
  });
  const loadFinds = () => load('finds', copies =>
    [...new Set(copies.flatMap(c => Array.isArray(c) ? c.filter(id => typeof id === 'string') : []))] as string[]);
  const loadRun = (id: string, route: RouteKind) => load(`ghost.${id}.${route}`, copies => {
    const [a, b] = copies.map(ghost);
    // Bản trong bộ nhớ luôn mới hơn bản trên đĩa.
    return b && (!a || a.seed !== b.seed || b.seconds < a.seconds) ? b : a;
  });
  return {
    loadGhost: (id, route) => loadRun(id, route).data,
    saveGhost(id, route, run) {
      const next = ghost(run);
      if (!next) return;
      const { data: old, readable } = loadRun(id, route);
      if (!old || old.seed !== next.seed || next.seconds < old.seconds) save(`ghost.${id}.${route}`, next, readable);
    },
    loadFinds: () => new Set(loadFinds().data),
    addFind(id) {
      const { data, readable } = loadFinds();
      if (data.includes(id)) return false;
      save('finds', [...data, id], readable);
      return true;
    },
    loadJourney: () => loadRoutes().data,
    submitLevel(id, route, value) {
      const next = record(value);
      if (typeof id !== 'string' || !isRoute(route) || !next) return false;
      const { data: journey, readable } = loadRoutes();
      const routes = journey[id] ??= {};
      const old = routes[route];
      routes[route] = better(old, next);
      save('journey', journey, readable);
      return next.seconds < (old?.seconds ?? Infinity);
    },
    loadSettings: () => validate(read('settings')),
    saveSettings: s => save('settings', validate(s)),
    getRecord: (t, d) => valid(t, d) ? loadRecord(t, d).data : null,
    submit(t, d, value) {
      const next = record(value);
      if (!valid(t, d) || !next) return false;
      const { data: old, readable } = loadRecord(t, d);
      const improved = next.seconds < (old?.seconds ?? Infinity);
      if (improved) save(t + '.' + d, next, readable);
      return improved;
    },
  };
}
