import type { History, Learning, MissReason, MissReasons, QuestionRecord } from '../types';

/** 旧形式（v1）: { attempts, correct, times: number[] } */
const LEGACY_KEY_V1 = 'spi-app/history/v1';
/** 新形式（v2）: QuestionRecord */
const STORAGE_KEY = 'spi-app/history/v2';

export const emptyRecord = (): QuestionRecord => ({
  attempts: 0,
  correctCount: 0,
  totalTimeSec: 0,
  lastAnsweredAt: null,
  lastCorrect: null,
  missReasons: { knowledge: 0, careless: 0 },
});

function readKey(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

/**
 * 履歴を読み込む。
 * v2 が無く v1 が残っている場合は v1 → v2 へ自動移行して保存する。
 * （v1 のデータは安全のため削除せずに残す）
 */
export function loadHistory(): History {
  const v2 = readKey(STORAGE_KEY);
  if (v2 !== null) return sanitizeHistory(v2) ?? {};

  const v1 = readKey(LEGACY_KEY_V1);
  if (v1 === null) return {};
  const migrated = sanitizeHistory(v1) ?? {};
  saveHistory(migrated);
  return migrated;
}

export function saveHistory(history: History): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
  } catch {
    // 容量超過・プライベートモード等は無視（アプリ動作は継続）
  }
}

export function clearHistory(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LEGACY_KEY_V1);
  } catch {
    /* noop */
  }
}

/** 解答を1件記録して新しい履歴を返す（保存も行う） */
export function recordAnswer(
  history: History,
  questionId: string,
  correct: boolean,
  timeSec: number,
): History {
  const prev = history[questionId] ?? emptyRecord();
  const safeTime = isNonNegNumber(timeSec) ? timeSec : 0;
  const next: History = {
    ...history,
    [questionId]: {
      ...prev,
      attempts: prev.attempts + 1,
      correctCount: prev.correctCount + (correct ? 1 : 0),
      totalTimeSec: round1(prev.totalTimeSec + safeTime),
      lastAnsweredAt: new Date().toISOString(),
      lastCorrect: correct,
    },
  };
  saveHistory(next);
  return next;
}

/**
 * ミス原因を記録する。同じ問題の解説画面内で選び直した場合に備え、
 * 直前の選択（prev）を取り消してから新しい選択（next）を加算する。
 */
export function recordMissReason(
  history: History,
  questionId: string,
  next: MissReason | null,
  prev: MissReason | null,
): History {
  const rec = history[questionId];
  if (!rec) return history;
  const reasons: MissReasons = { ...rec.missReasons };
  if (prev) reasons[prev] = Math.max(0, reasons[prev] - 1);
  if (next) reasons[next] += 1;
  const updated: History = { ...history, [questionId]: { ...rec, missReasons: reasons } };
  saveHistory(updated);
  return updated;
}

// ---------------------------------------------------------------------------
// 検証・マイグレーション
// ---------------------------------------------------------------------------

const isNonNegNumber = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0;

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const round1 = (n: number) => Math.round(n * 10) / 10;

const toCount = (v: unknown): number => (isNonNegNumber(v) ? Math.floor(v) : 0);

function toIsoOrNull(v: unknown): string | null {
  if (typeof v !== 'string' && typeof v !== 'number') return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/**
 * 1問分のレコードを v2 スキーマに正規化する。v1（correct / times）と v2 の両方を受け付ける。
 * 回答回数が不正なものは null（破棄）。
 */
export function normalizeRecord(rec: unknown): QuestionRecord | null {
  if (!isPlainObject(rec)) return null;
  if (!isNonNegNumber(rec.attempts)) return null;
  const attempts = Math.floor(rec.attempts);

  // 正答数: v2 = correctCount, v1 = correct
  const rawCorrect = isNonNegNumber(rec.correctCount) ? rec.correctCount : rec.correct;
  const correctCount = Math.min(toCount(rawCorrect), attempts);

  // 累計時間: v2 = totalTimeSec, v1 = times[]（最新100件までしか残っていない場合があるため
  // 記録件数が回答回数より少なければ平均値 × 回答回数で補正する）
  let totalTimeSec = 0;
  if (isNonNegNumber(rec.totalTimeSec)) {
    totalTimeSec = rec.totalTimeSec;
  } else if (Array.isArray(rec.times)) {
    const times = rec.times.filter(isNonNegNumber);
    if (times.length > 0) {
      const sum = times.reduce((s, t) => s + t, 0);
      totalTimeSec = times.length >= attempts ? sum : (sum / times.length) * attempts;
    }
  }

  const mr = isPlainObject(rec.missReasons) ? rec.missReasons : {};

  return {
    attempts,
    correctCount,
    totalTimeSec: round1(totalTimeSec),
    lastAnsweredAt: toIsoOrNull(rec.lastAnsweredAt),
    lastCorrect: typeof rec.lastCorrect === 'boolean' ? rec.lastCorrect : null,
    missReasons: { knowledge: toCount(mr.knowledge), careless: toCount(mr.careless) },
  };
}

/** 外部から読み込んだJSONを検証し、正しい履歴データだけを取り出す。不正なら null */
export function sanitizeHistory(data: unknown): History | null {
  // バックアップファイル形式 { app, version, history } と生データの両方を受け付ける
  const source = isPlainObject(data) && 'history' in data ? data.history : data;
  if (!isPlainObject(source)) return null;

  const result: History = {};
  for (const [id, rec] of Object.entries(source)) {
    const normalized = normalizeRecord(rec);
    if (normalized) result[id] = normalized;
  }
  return result;
}

/** バックアップをJSONファイルとして保存する */
export function downloadBackup(history: History, learning: Learning): void {
  const json = JSON.stringify(buildBackup(history, learning), null, 2);
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const a = document.createElement('a');
  a.href = url;
  a.download = `spi-history-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildBackup(history: History, learning: Learning) {
  return {
    app: 'spi-app',
    version: 5,
    exportedAt: new Date().toISOString(),
    history,
    // 熟語の暗記の記録は v3 から "memory" という名前で保存している
    memory: learning.idiom,
    formulas: learning.formula,
    drills: learning.drills,
    phrases: learning.phrases,
    phraseMemory: learning.phrase,
  };
}
