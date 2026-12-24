import { ROUTE_LABELS, type RouteKind } from './levels';
import type { Journey } from './contracts';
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
  const { seconds, stars } = (value ?? {}) as Partial<GameRecord>;
  return typeof seconds === 'number' && seconds > 0 && Number.isFinite(seconds)
    && (stars === 1 || stars === 2 || stars === 3) ? { seconds, stars } : null;
}

const better = (a: GameRecord | undefined, b: GameRecord): GameRecord => a
  ? { seconds: Math.min(a.seconds, b.seconds), stars: a.stars > b.stars ? a.stars : b.stars } : b;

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
    try { return disk.getItem(prefix + key); } catch { return undefined; }
  }
  function parse(raw: string | null | undefined): unknown {
    try { return raw ? JSON.parse(raw) : null; } catch { return null; }
  }
  /** Bản trên đĩa và bản tạm trong bộ nhớ; cả hai cùng có khi trình duyệt vừa cho lưu lại. */
  const copies = (key: string) => [parse(readDisk(key)), parse(memory.get(key))];
  const read = (key: string) => parse(memory.get(key) ?? readDisk(key));
  function save(key: string, data: Settings | GameRecord | Journey) {
    const raw = JSON.stringify(data);
    // Không đọc được bản cũ thì cũng đừng ghi đè lên nó.
    if (disk && readDisk(key) !== undefined) {
      try {
        disk.setItem(prefix + key, raw);
        memory.delete(key);
        return;
      } catch { /* Hết dung lượng hoặc bị chặn. */ }
    }
    memory.set(key, raw);
  }
  const valid = (t: ThemeId, d: DifficultyId) => themes.includes(t) && difficulties.includes(d);
  function getRecord(t: ThemeId, d: DifficultyId) {
    if (!valid(t, d)) return null;
    const [a, b] = copies(t + '.' + d).map(record);
    return a && b ? (b.seconds < a.seconds ? b : a) : a ?? b;
  }
  function loadJourney(): Journey {
    const journey: Journey = Object.create(null);
    for (const data of copies('journey')) {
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
  }
  return {
    loadJourney,
    submitLevel(id, route, value) {
      const next = record(value);
      if (typeof id !== 'string' || !isRoute(route) || !next) return false;
      const journey = loadJourney();
      const routes = journey[id] ??= {};
      const old = routes[route];
      routes[route] = better(old, next);
      save('journey', journey);
      return next.seconds < (old?.seconds ?? Infinity);
    },
    loadSettings: () => validate(read('settings')),
    saveSettings: s => save('settings', validate(s)),
    getRecord,
    submit(t, d, value) {
      const next = record(value);
      if (!valid(t, d) || !next) return false;
      const key = t + '.' + d, old = getRecord(t, d);
      const improved = next.seconds < (old?.seconds ?? Infinity);
      if (improved) save(key, next);
      // Kỷ lục cũ còn nằm tạm trong bộ nhớ thì nhân dịp này thử ghi xuống đĩa.
      else if (old && memory.has(key)) save(key, old);
      return improved;
    },
  };
}
