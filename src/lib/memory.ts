// 熟語の暗記モード: 忘却曲線（FSRS-6）にもとづく復習スケジュール。
//
// 語ごとに「安定度 stability（= 思い出せる確率が90%に落ちるまでの日数）」を持ち、
// 思い出せるほど忘却曲線がゆるやかになり、次の復習までの間隔が伸びる。
// 日付はすべて「学習日」の通し番号（整数）で扱い、時刻のずれで復習日がぶれないようにする。
import { FSRS6Algorithm, FSRS6_DEFAULT_WEIGHTS, FSRS6_MODEL_BOUNDS } from 'ts-fsrs/models/fsrs-6';
import type { Grade, History, Idiom, MemoryCard, MemoryStore, PromptKind } from '../types';

/** 暗記カードにできるもの（熟語・公式） */
export interface SrsItem {
  id: string;
  difficulty: number;
  /** 同じ内容のクイズ問題。間違えたことがあれば先に覚える */
  questionId?: string;
}

/** 思い出せる確率がここまで下がる頃に復習する */
const TARGET_RETENTION = 0.9;
/** 試験対策なので、間隔が伸びても最低この日数に1回は見直す */
export const MAX_INTERVAL_DAYS = 30;
/** 安定度がこの日数以上なら「定着」とみなす */
export const MATURE_DAYS = 21;
/** 1セッションの最大語数（復習を優先し、残りを新しい語に使う） */
export const SESSION_SIZE = 20;
export const NEW_PER_DAY_OPTIONS = [5, 10, 20] as const;
const DEFAULT_NEW_PER_DAY = 10;

const DAY_MS = 24 * 60 * 60 * 1000;
/** 深夜の学習を前日の分として扱うため、午前4時に日付を切り替える */
const DAY_START_HOUR = 4;

const fsrs = new FSRS6Algorithm([...FSRS6_DEFAULT_WEIGHTS], false, FSRS6_MODEL_BOUNDS);

export const emptyMemory = (): MemoryStore => ({ newPerDay: DEFAULT_NEW_PER_DAY, cards: {} });

/** 端末の現地時間での学習日番号 */
export function studyDay(now = new Date()): number {
  const d = new Date(now);
  d.setHours(d.getHours() - DAY_START_HOUR);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS);
}

/** いま思い出せる見込み（0〜1） */
export function recallChance(card: MemoryCard, today: number): number {
  return fsrs.forgetting_curve(Math.max(0, today - card.last), card.stability);
}

/** 評価後のカードを返す（元のカードは変更しない） */
export function gradeCard(card: MemoryCard | undefined, grade: Grade, today: number): MemoryCard {
  const elapsed = card ? Math.max(0, today - card.last) : 0;
  const state = fsrs.next_state(
    card ? { stability: card.stability, difficulty: card.difficulty } : null,
    elapsed,
    grade,
  );
  // 「忘れた」語は必ず翌日にもう一度確認する
  const raw = grade === 1 ? 1 : Math.round(fsrs.next_interval(state.stability, TARGET_RETENTION));
  const interval = Math.min(MAX_INTERVAL_DAYS, Math.max(1, raw));
  return {
    stability: state.stability,
    difficulty: state.difficulty,
    first: card?.first ?? today,
    last: today,
    due: today + interval,
    reps: (card?.reps ?? 0) + 1,
    lapses: (card?.lapses ?? 0) + (card && grade === 1 ? 1 : 0),
  };
}

/** 復習のたびに問い方を変え、特定の出題文と答えの組を覚えてしまうのを防ぐ */
export function promptKind(idiom: Idiom, card: MemoryCard | undefined): PromptKind {
  const kinds: PromptKind[] = idiom.cloze ? ['meaning', 'word', 'cloze'] : ['meaning', 'word'];
  return kinds[(card?.reps ?? 0) % kinds.length];
}

export interface TodayPlan<T extends SrsItem = SrsItem> {
  due: T[];
  fresh: T[];
}

/**
 * 今日の学習内容。
 * 復習: 思い出せる見込みが低い（忘れかけている）順
 * 新規: クイズで間違えたことがある語 → 難易度の低い順。1日の上限まで
 */
export function planToday<T extends SrsItem>(
  items: T[],
  store: MemoryStore,
  history: History,
  today: number,
  extraNew = 0,
): TodayPlan<T> {
  const due = items
    .filter((i) => store.cards[i.id] && store.cards[i.id].due <= today)
    .sort((a, b) => recallChance(store.cards[a.id], today) - recallChance(store.cards[b.id], today));

  const startedToday = Object.values(store.cards).filter((c) => c.first === today).length;
  const quota = extraNew > 0 ? extraNew : Math.max(0, store.newPerDay - startedToday);
  const missed = (i: T) => {
    const rec = i.questionId ? history[i.questionId] : undefined;
    return rec && rec.correctCount < rec.attempts ? 0 : 1;
  };
  const fresh = items
    .filter((i) => !store.cards[i.id])
    .sort((a, b) => missed(a) - missed(b) || a.difficulty - b.difficulty)
    .slice(0, quota);
  return { due, fresh };
}

/** 1セッション分を取り出す。復習を優先し、空きがあれば新しい語を入れる */
export function buildSession<T extends SrsItem>(plan: TodayPlan<T>): T[] {
  return [...plan.due, ...plan.fresh].slice(0, SESSION_SIZE);
}

export interface MemorySummary {
  total: number;
  unseen: number;
  learning: number;
  mature: number;
  /** 学習した語を、いま思い出せる見込みの平均。未学習なら null */
  recall: number | null;
  /** 次に復習が来る日（今日より後）とその語数 */
  next: { inDays: number; count: number } | null;
}

export function summarizeMemory(items: SrsItem[], store: MemoryStore, today: number): MemorySummary {
  const cards = items.map((i) => store.cards[i.id]).filter((c): c is MemoryCard => !!c);
  const mature = cards.filter((c) => c.stability >= MATURE_DAYS).length;
  const upcoming = cards.map((c) => c.due).filter((d) => d > today);
  const nextDue = upcoming.length > 0 ? Math.min(...upcoming) : null;
  return {
    total: items.length,
    unseen: items.length - cards.length,
    learning: cards.length - mature,
    mature,
    recall: cards.length > 0 ? cards.reduce((s, c) => s + recallChance(c, today), 0) / cards.length : null,
    next:
      nextDue === null
        ? null
        : { inDays: nextDue - today, count: upcoming.filter((d) => d === nextDue).length },
  };
}

export const formatDays = (n: number): string => (n === 1 ? '明日' : `${n}日後`);

// ---------------------------------------------------------------------------
// 保存・検証
// ---------------------------------------------------------------------------

export const IDIOM_STORE_KEY = 'spi-app/memory/v1';
export const FORMULA_STORE_KEY = 'spi-app/formula/v1';

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown): v is number => Number.isInteger(v);
const isPositive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

/** 保存データやバックアップを検証し、正しいカードだけを取り出す。形式が違えば null */
export function sanitizeMemory(data: unknown): MemoryStore | null {
  if (!isObject(data) || !isObject(data.cards)) return null;
  const cards: Record<string, MemoryCard> = {};
  for (const [id, c] of Object.entries(data.cards)) {
    if (!isObject(c)) continue;
    const { stability, difficulty, first, last, due, reps, lapses } = c;
    if (!isPositive(stability) || !isPositive(difficulty)) continue;
    if (!isInt(first) || !isInt(last) || !isInt(due) || !isInt(reps) || reps < 1) continue;
    cards[id] = { stability, difficulty, first, last, due, reps, lapses: isInt(lapses) ? lapses : 0 };
  }
  const newPerDay = NEW_PER_DAY_OPTIONS.find((n) => n === data.newPerDay) ?? DEFAULT_NEW_PER_DAY;
  return { newPerDay, cards };
}

export function loadMemory(key: string): MemoryStore {
  try {
    return sanitizeMemory(JSON.parse(localStorage.getItem(key) ?? 'null')) ?? emptyMemory();
  } catch {
    return emptyMemory();
  }
}

export function saveMemory(key: string, store: MemoryStore): void {
  try {
    localStorage.setItem(key, JSON.stringify(store));
  } catch {
    // 容量超過・プライベートモード等は無視（アプリ動作は継続）
  }
}
