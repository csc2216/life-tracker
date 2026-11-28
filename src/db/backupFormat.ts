/*
 * Pure backup-file format: versioning, migration of old formats, validation.
 * No Dexie import here so it can be unit-tested in node.
 *
 * When the export format changes:
 *   1. bump BACKUP_VERSION
 *   2. add MIGRATORS[oldVersion] that converts oldVersion → oldVersion + 1
 *   Never edit an existing migrator — old files on people's phones depend on it.
 */
import {
  EVENT_TYPES,
  QUICK_BUTTON_IDS,
  REMINDER_IDS,
  type ButtonImage,
  type CalCategory,
  type CalEvent,
  type Card,
  type LogEvent,
  type QuickButtonId,
  type ReminderId,
  type Settings,
} from './types';
import { settingsV1toV2, splitDoneSubtasks } from './migrations';
import { newId } from '../lib/id';

export const BACKUP_VERSION = 5;
/** Largest photo accepted from a backup file (data URL length). */
export const MAX_IMAGE_CHARS = 1_000_000;

export interface BackupFile {
  app: 'life-tracker';
  version: typeof BACKUP_VERSION;
  appVersion?: string;
  exportedAt: number;
  events: LogEvent[];
  cards: Card[];
  /** Partial: missing fields fall back to defaults when imported. */
  settings: Partial<Settings>;
  images: ButtonImage[];
  /**
   * Calendar (v5+). Absent when the file came from an older app, so importing
   * an old backup never wipes calendar data that the file doesn't know about.
   */
  calendar?: { events: CalEvent[]; categories: CalCategory[] };
}

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * v0 = files from before versioning existed: either a bare array of events,
 * or an object with events/cards/settings but no `version`.
 */
const MIGRATORS: Record<number, (raw: unknown) => Raw> = {
  0: (raw) => {
    const obj: Raw = Array.isArray(raw) ? { events: raw } : (raw as Raw);
    return {
      app: 'life-tracker',
      version: 1,
      exportedAt: typeof obj.exportedAt === 'number' ? obj.exportedAt : 0,
      events: obj.events ?? [],
      cards: obj.cards ?? [],
      settings: obj.settings ?? {},
    };
  },
  1: (raw) => {
    const obj = raw as Raw;
    return { ...obj, version: 2, settings: isObj(obj.settings) ? settingsV1toV2(obj.settings) : {} };
  },
  2: (raw) => {
    const obj = raw as Raw;
    const cards = Array.isArray(obj.cards) ? obj.cards.filter(isObj) : [];
    return { ...obj, version: 3, cards: splitDoneSubtasks(cards, newId, Date.now()) };
  },
  3: (raw) => ({ ...(raw as Raw), version: 4, images: [] }),
  // v5 added the calendar; older files simply have none (left undefined on purpose).
  4: (raw) => ({ ...(raw as Raw), version: 5 }),
};

function detectVersion(raw: unknown): number {
  if (Array.isArray(raw)) return 0;
  if (!isObj(raw)) throw new Error('備份檔內容不是物件');
  if (raw.app !== undefined && raw.app !== 'life-tracker') throw new Error('這不是 Life Tracker 的備份檔');
  if (raw.version === undefined) {
    if (!Array.isArray(raw.events)) throw new Error('這不是 Life Tracker 的備份檔');
    return 0;
  }
  if (typeof raw.version !== 'number' || !Number.isInteger(raw.version) || raw.version < 0) {
    throw new Error(`無法辨識的備份版本：${String(raw.version)}`);
  }
  return raw.version;
}

/** Upgrade any supported older format to the current one, step by step. */
export function migrateBackup(raw: unknown): { data: Raw; fromVersion: number } {
  const fromVersion = detectVersion(raw);
  if (fromVersion > BACKUP_VERSION) {
    throw new Error(`這份備份來自較新的 App（格式 v${fromVersion}），請先更新 App 再匯入`);
  }
  let cur: unknown = raw;
  for (let v = fromVersion; v < BACKUP_VERSION; v++) {
    const step = MIGRATORS[v];
    if (!step) throw new Error(`缺少 v${v} → v${v + 1} 的轉換`);
    cur = step(cur);
  }
  return { data: cur as Raw, fromVersion };
}

function toTimestamp(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const t = Date.parse(v);
    if (Number.isFinite(t)) return t;
  }
  return undefined;
}

/** Bad photos are skipped (and counted) rather than failing the whole import. */
function validImages(raw: unknown): { images: ButtonImage[]; skipped: number } {
  const list = Array.isArray(raw) ? raw : [];
  const images: ButtonImage[] = [];
  for (const x of list) {
    if (
      isObj(x) &&
      QUICK_BUTTON_IDS.includes(x.id as QuickButtonId) &&
      typeof x.dataUrl === 'string' &&
      x.dataUrl.startsWith('data:image/') &&
      x.dataUrl.length <= MAX_IMAGE_CHARS
    ) {
      images.push({ id: x.id as QuickButtonId, dataUrl: x.dataUrl, updatedAt: typeof x.updatedAt === 'number' ? x.updatedAt : 0 });
    }
  }
  return { images, skipped: list.length - images.length };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;
const optStr = (v: unknown) => (typeof v === 'string' && v ? v : undefined);

function validCalendar(raw: unknown): BackupFile['calendar'] {
  if (!isObj(raw)) return undefined;
  const catsRaw = Array.isArray(raw.categories) ? raw.categories : [];
  const categories: CalCategory[] = catsRaw.map((c, i) => {
    if (!isObj(c) || typeof c.id !== 'string' || typeof c.name !== 'string') throw new Error(`第 ${i + 1} 個行事曆分類格式錯誤`);
    return { id: c.id, name: c.name, color: typeof c.color === 'string' ? c.color : '#64748b', order: typeof c.order === 'number' ? c.order : i };
  });
  const evRaw = Array.isArray(raw.events) ? raw.events : [];
  const events: CalEvent[] = evRaw.map((e, i) => {
    if (!isObj(e) || typeof e.id !== 'string' || typeof e.title !== 'string' || typeof e.date !== 'string' || !DATE_RE.test(e.date)) {
      throw new Error(`第 ${i + 1} 個行程格式錯誤`);
    }
    const endDate = typeof e.endDate === 'string' && DATE_RE.test(e.endDate) && e.endDate >= e.date ? e.endDate : e.date;
    const time = typeof e.time === 'string' && TIME_RE.test(e.time) ? e.time : undefined;
    const endTime = time && typeof e.endTime === 'string' && TIME_RE.test(e.endTime) ? e.endTime : undefined;
    return {
      id: e.id,
      title: e.title,
      date: e.date,
      endDate,
      ...(time ? { time } : {}),
      ...(endTime ? { endTime } : {}),
      ...(optStr(e.categoryId) ? { categoryId: e.categoryId as string } : {}),
      tags: Array.isArray(e.tags) ? e.tags.filter((t): t is string => typeof t === 'string' && !!t) : [],
      reminders: Array.isArray(e.reminders) ? e.reminders.filter((r): r is ReminderId => REMINDER_IDS.includes(r as ReminderId)) : [],
      ...(optStr(e.location) ? { location: e.location as string } : {}),
      ...(optStr(e.note) ? { note: e.note as string } : {}),
      createdAt: typeof e.createdAt === 'number' ? e.createdAt : 0,
    };
  });
  return { events, categories };
}

function validate(data: Raw): BackupFile & { skippedImages: number } {
  if (!Array.isArray(data.events)) throw new Error('備份缺少 events');

  const events: LogEvent[] = data.events.map((e, i) => {
    const ts = isObj(e) ? toTimestamp(e.timestamp) : undefined;
    if (!isObj(e) || typeof e.id !== 'string' || !EVENT_TYPES.includes(e.type as LogEvent['type']) || ts === undefined) {
      throw new Error(`第 ${i + 1} 筆紀錄格式錯誤`);
    }
    return {
      id: e.id,
      type: e.type as LogEvent['type'],
      timestamp: ts,
      ...(typeof e.note === 'string' && e.note ? { note: e.note } : {}),
    };
  });

  const cardsRaw = data.cards ?? [];
  if (!Array.isArray(cardsRaw)) throw new Error('cards 格式錯誤');
  const cards = cardsRaw.map((c, i) => {
    if (!isObj(c) || typeof c.id !== 'string' || typeof c.title !== 'string') {
      throw new Error(`第 ${i + 1} 張卡片格式錯誤`);
    }
    return { tasks: [], ...c } as unknown as Card;
  });

  const { images, skipped: skippedImages } = validImages(data.images);

  // lastExportedAt is device-local and never imported.
  const { lastExportedAt: _ignored, id: _id, ...settings } = (isObj(data.settings) ? data.settings : {}) as Partial<Settings>;
  void _ignored;
  void _id;

  return {
    app: 'life-tracker',
    version: BACKUP_VERSION,
    appVersion: typeof data.appVersion === 'string' ? data.appVersion : undefined,
    exportedAt: typeof data.exportedAt === 'number' ? data.exportedAt : 0,
    events,
    cards,
    settings,
    images,
    calendar: validCalendar(data.calendar),
    skippedImages,
  };
}

/** Parse, migrate and validate; throws Error with a user-facing (Chinese) message. */
export function parseBackup(text: string): BackupFile & { fromVersion: number; skippedImages: number } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('不是有效的 JSON 檔案');
  }
  const { data, fromVersion } = migrateBackup(raw);
  return { ...validate(data), fromVersion };
}
