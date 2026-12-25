// 英語フレーズ: 利用者が端末上で追加・編集する暗記カードのデータ。
// 復習の間隔は熟語・公式と同じ仕組み（lib/memory.ts）で決める。
import type { Phrase } from '../types';

export const PHRASE_LIST_KEY = 'spi-app/phrases/v1';
export const PHRASE_STORE_KEY = 'spi-app/phrase-memory/v1';

/** 大文字小文字・記号の違いだけなら同じフレーズとみなす */
export const phraseKey = (en: string): string =>
  en
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

export interface PhraseText {
  en: string;
  ja: string;
  scene: string;
}

const HAS_JAPANESE = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;

/**
 * 「英語 | 日本語 | 使う場面」の行を読み取る。区切りは | ｜ タブ。
 * 英語と日本語の順が逆でも直す。読み取れない行は rest に残す。
 */
export function parsePhrases(text: string): { items: PhraseText[]; rest: string[] } {
  const items: PhraseText[] = [];
  const rest: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const cells = line
      .trim()
      .replace(/^\|/, '')
      .replace(/^(?:[-*・]|\d+[.)])\s+/, '')
      .split(/[|｜\t]/)
      .map((c) => c.trim());
    // 表の罫線（|---|---|）は飛ばす
    if (cells.some(Boolean) && cells.every((c) => /^:?-*:?$/.test(c))) continue;
    let [en = '', ja = ''] = cells;
    if (HAS_JAPANESE.test(en) && !HAS_JAPANESE.test(ja)) [en, ja] = [ja, en];
    if (en && ja && !HAS_JAPANESE.test(en)) items.push({ en, ja, scene: cells[2] ?? '' });
    else rest.push(line);
  }
  return { items, rest };
}

/** 登録済みのものを除いて追加する */
export function addPhrases(
  list: Phrase[],
  items: PhraseText[],
  today: number,
  now = Date.now(),
): { list: Phrase[]; added: number; skipped: number } {
  const seen = new Set(list.map((p) => phraseKey(p.en)));
  const fresh: Phrase[] = [];
  for (const item of items) {
    const key = phraseKey(item.en);
    if (seen.has(key)) continue;
    seen.add(key);
    fresh.push({ id: `phrase-${now.toString(36)}-${fresh.length}`, ...item, difficulty: 1, added: today });
  }
  return { list: [...list, ...fresh], added: fresh.length, skipped: items.length - fresh.length };
}

/** 保存データやバックアップを検証し、正しいフレーズだけを取り出す。形式が違えば null */
export function sanitizePhrases(data: unknown): Phrase[] | null {
  if (!Array.isArray(data)) return null;
  const ids = new Set<string>();
  const list: Phrase[] = [];
  for (const p of data) {
    if (typeof p !== 'object' || p === null) continue;
    const { id, en, ja, scene, added } = p as Record<string, unknown>;
    if (typeof id !== 'string' || !id || ids.has(id)) continue;
    if (typeof en !== 'string' || !en || typeof ja !== 'string' || !ja) continue;
    ids.add(id);
    list.push({
      id,
      en,
      ja,
      scene: typeof scene === 'string' ? scene : '',
      difficulty: 1,
      added: Number.isInteger(added) ? (added as number) : 0,
    });
  }
  return list;
}

export function loadPhrases(): Phrase[] {
  try {
    return sanitizePhrases(JSON.parse(localStorage.getItem(PHRASE_LIST_KEY) ?? 'null')) ?? [];
  } catch {
    return [];
  }
}

/** 入力した内容が失われるので、保存できなかったときは false を返して画面で知らせる */
export function savePhrases(list: Phrase[]): boolean {
  try {
    localStorage.setItem(PHRASE_LIST_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// バックアップの案内
// ---------------------------------------------------------------------------

const BACKUP_DAY_KEY = 'spi-app/last-backup-day';
const BACKUP_EVERY_DAYS = 30;

export function markBackup(today: number): void {
  try {
    localStorage.setItem(BACKUP_DAY_KEY, String(today));
  } catch {
    /* noop */
  }
}

/** 前回のバックアップ（なければ最初のフレーズ追加）から30日たったか */
export function needsBackup(list: Phrase[], today: number, last = readBackupDay()): boolean {
  if (list.length === 0) return false;
  return today - (last ?? Math.min(...list.map((p) => p.added))) >= BACKUP_EVERY_DAYS;
}

function readBackupDay(): number | null {
  try {
    const n = Number(localStorage.getItem(BACKUP_DAY_KEY) ?? NaN);
    return Number.isInteger(n) ? n : null;
  } catch {
    return null;
  }
}
