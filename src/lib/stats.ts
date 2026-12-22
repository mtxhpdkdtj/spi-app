import type { History, ListFilter, Question, QuizMode, Section } from '../types';

/** 目安時間（秒）: これを平均解答時間が超えると「時間注意」 */
export const TARGET_TIME_SEC: Record<Section, number> = { verbal: 30, 'non-verbal': 75 };
export const SECTION_LABEL: Record<Section, string> = { verbal: '言語', 'non-verbal': '非言語' };
export const QUESTIONS_PER_SET = 10;
export const REVIEW_SIZE = 10;
const REVIEW_INTERVAL_MS = 3 * 24 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------
// 1問単位の集計
// ---------------------------------------------------------------------------

export interface QuestionStats {
  attempts: number;
  correctCount: number;
  /** 0〜1。未回答は null */
  accuracy: number | null;
  /** 未回答・時間記録なしは null */
  avgTimeSec: number | null;
  lastAnsweredAt: number | null;
}

export function getStats(history: History, id: string): QuestionStats {
  const rec = history[id];
  if (!rec || rec.attempts <= 0) {
    return { attempts: 0, correctCount: 0, accuracy: null, avgTimeSec: null, lastAnsweredAt: null };
  }
  const t = rec.lastAnsweredAt ? Date.parse(rec.lastAnsweredAt) : NaN;
  return {
    attempts: rec.attempts,
    correctCount: rec.correctCount,
    accuracy: rec.correctCount / rec.attempts,
    avgTimeSec: rec.totalTimeSec > 0 ? rec.totalTimeSec / rec.attempts : null,
    lastAnsweredAt: Number.isNaN(t) ? null : t,
  };
}

/** 苦手: 正答率50%未満 */
export function isWeak(history: History, id: string): boolean {
  const s = getStats(history, id);
  return s.accuracy !== null && s.accuracy < 0.5;
}

/** 時間注意: 平均解答時間が目安時間を超過 */
export function isSlow(history: History, q: Question): boolean {
  const s = getStats(history, q.id);
  return s.avgTimeSec !== null && s.avgTimeSec > TARGET_TIME_SEC[q.section];
}

/** 1回以上間違えたことがある（ホームの「苦手問題のみ」モード用） */
export function hasMissed(history: History, id: string): boolean {
  const s = getStats(history, id);
  return s.attempts > 0 && s.correctCount < s.attempts;
}

// ---------------------------------------------------------------------------
// 全体サマリー
// ---------------------------------------------------------------------------

export interface Summary {
  totalAnswers: number;
  accuracy: number | null; // 0〜1
  avgTimeSec: number | null;
}

export function summarize(history: History): Summary {
  let totalAnswers = 0;
  let totalCorrect = 0;
  let timeSum = 0;
  let timedAnswers = 0;
  for (const rec of Object.values(history)) {
    totalAnswers += rec.attempts;
    totalCorrect += rec.correctCount;
    if (rec.totalTimeSec > 0) {
      timeSum += rec.totalTimeSec;
      timedAnswers += rec.attempts;
    }
  }
  return {
    totalAnswers,
    accuracy: totalAnswers > 0 ? totalCorrect / totalAnswers : null,
    avgTimeSec: timedAnswers > 0 ? timeSum / timedAnswers : null,
  };
}

// ---------------------------------------------------------------------------
// 単元別サマリー
// ---------------------------------------------------------------------------

export interface CategorySummary {
  category: string;
  section: Section;
  questionCount: number;
  attempts: number;
  correctCount: number;
  accuracy: number | null;
  avgTimeSec: number | null;
  slow: boolean;
}

/** 単元別サマリー。回答済みの単元を正答率が低い順に、未回答の単元を最後に並べる */
export function summarizeByCategory(all: Question[], history: History): CategorySummary[] {
  const map = new Map<string, CategorySummary & { timeSum: number; timedAttempts: number }>();
  for (const q of all) {
    let c = map.get(q.category);
    if (!c) {
      c = {
        category: q.category,
        section: q.section,
        questionCount: 0,
        attempts: 0,
        correctCount: 0,
        accuracy: null,
        avgTimeSec: null,
        slow: false,
        timeSum: 0,
        timedAttempts: 0,
      };
      map.set(q.category, c);
    }
    c.questionCount += 1;
    const rec = history[q.id];
    if (rec && rec.attempts > 0) {
      c.attempts += rec.attempts;
      c.correctCount += rec.correctCount;
      if (rec.totalTimeSec > 0) {
        c.timeSum += rec.totalTimeSec;
        c.timedAttempts += rec.attempts;
      }
    }
  }
  const list: CategorySummary[] = [...map.values()].map(({ timeSum, timedAttempts, ...c }) => {
    const avg = timedAttempts > 0 ? timeSum / timedAttempts : null;
    return {
      ...c,
      accuracy: c.attempts > 0 ? c.correctCount / c.attempts : null,
      avgTimeSec: avg,
      slow: avg !== null && avg > TARGET_TIME_SEC[c.section],
    };
  });
  return list.sort((a, b) => {
    if (a.accuracy === null && b.accuracy === null) return a.category.localeCompare(b.category, 'ja');
    if (a.accuracy === null) return 1;
    if (b.accuracy === null) return -1;
    return a.accuracy - b.accuracy || b.attempts - a.attempts;
  });
}

// ---------------------------------------------------------------------------
// 一覧のフィルタ＆ソート
// ---------------------------------------------------------------------------

export const DEFAULT_FILTER: ListFilter = { status: 'all', difficulty: 'all', category: 'all', sort: 'id' };

export function filterQuestions(all: Question[], history: History, f: ListFilter): Question[] {
  const filtered = all.filter((q) => {
    if (f.category !== 'all' && q.category !== f.category) return false;
    if (f.difficulty !== 'all' && q.difficulty !== f.difficulty) return false;
    switch (f.status) {
      case 'unanswered':
        return getStats(history, q.id).attempts === 0;
      case 'weak':
        return isWeak(history, q.id);
      case 'slow':
        return isSlow(history, q);
      default:
        return true;
    }
  });
  if (f.sort === 'id') return filtered;

  // null（未回答など）は常に末尾
  const nullsLast = (a: number | null, b: number | null, dir: 1 | -1) => {
    if (a === null && b === null) return 0;
    if (a === null) return 1;
    if (b === null) return -1;
    return (a - b) * dir;
  };
  return [...filtered].sort((a, b) => {
    const sa = getStats(history, a.id);
    const sb = getStats(history, b.id);
    if (f.sort === 'accuracy') return nullsLast(sa.accuracy, sb.accuracy, 1);
    if (f.sort === 'time') return nullsLast(sa.avgTimeSec, sb.avgTimeSec, -1);
    return nullsLast(sa.lastAnsweredAt, sb.lastAnsweredAt, 1);
  });
}

// ---------------------------------------------------------------------------
// 出題
// ---------------------------------------------------------------------------

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const JUKUGO_CATEGORY = '熟語';

/**
 * 熟語の意味を問う問題（scripts/import-idioms.mjs が jukugo_001〜 の ID で作る）。
 * 同じ語を暗記モードで忘却曲線にそって復習しているので、
 * 今日の復習・ランダム出題・熟語の成り立ちモードには出さない（一覧からは個別に解ける）
 */
export const isIdiomMeaning = (q: Question): boolean => q.id.startsWith('jukugo_');

/** 熟語の成り立ちを問う問題 */
const isJukugoStructure = (q: Question): boolean => q.category === JUKUGO_CATEGORY && !isIdiomMeaning(q);

/** 「言語」のランダム出題の対象 */
export const isVerbalPool = (q: Question): boolean => q.section === 'verbal' && !isIdiomMeaning(q);

/**
 * 熟語の成り立ちモード（最大10問）
 * 1. 前回不正解・正答率50%未満 2. 未回答 3. 正解済み（最終回答が古い順）
 * の優先度で選び、出題順はシャッフルする
 */
export function pickJukugo(all: Question[], history: History): Question[] {
  const pool = all.filter(isJukugoStructure);
  const lastAt = (q: Question) => getStats(history, q.id).lastAnsweredAt ?? 0;
  const missed = pool.filter((q) => {
    const rec = history[q.id];
    return !!rec && rec.attempts > 0 && (rec.lastCorrect === false || isWeak(history, q.id));
  });
  const missedIds = new Set(missed.map((q) => q.id));
  const unanswered = pool.filter((q) => getStats(history, q.id).attempts === 0);
  const rest = pool
    .filter((q) => !missedIds.has(q.id) && getStats(history, q.id).attempts > 0)
    .sort((a, b) => lastAt(a) - lastAt(b));
  return shuffle([...shuffle(missed), ...shuffle(unanswered), ...rest].slice(0, QUESTIONS_PER_SET));
}

/** 熟語の成り立ちの問題の集計（ホーム表示用） */
export function summarizeJukugo(all: Question[], history: History) {
  const pool = all.filter(isJukugoStructure);
  let attempts = 0;
  let correct = 0;
  let answered = 0;
  for (const q of pool) {
    const rec = history[q.id];
    if (!rec || rec.attempts <= 0) continue;
    answered++;
    attempts += rec.attempts;
    correct += rec.correctCount;
  }
  return { total: pool.length, answered, accuracy: attempts > 0 ? correct / attempts : null };
}

export function pickQuestions(all: Question[], mode: QuizMode, history: History): Question[] {
  if (mode === 'jukugo') return pickJukugo(all, history);
  const pool = all.filter((q) => {
    if (mode === 'verbal') return isVerbalPool(q);
    if (mode === 'nonverbal') return q.section === 'non-verbal';
    return hasMissed(history, q.id);
  });
  return shuffle(pool).slice(0, QUESTIONS_PER_SET);
}

/**
 * 今日の自動復習（最大10問）
 * 1. 苦手（正答率50%未満 or 目安時間超過）… 最終回答が古い順
 * 2. 前回正解から3日以上経過 … 最終回答が古い順
 * 3. 未回答 … 難易度1〜2を優先（同難易度帯の中はランダム）
 * 熟語の意味の問題は暗記モードで復習するので含めない
 */
export function pickDailyReview(questions: Question[], history: History, now = Date.now()): Question[] {
  const all = questions.filter((q) => !isIdiomMeaning(q));
  // 日時不明（v1 から移行したデータ）は「十分に古い」とみなす
  const lastAt = (q: Question) => getStats(history, q.id).lastAnsweredAt ?? 0;
  const byOldest = (a: Question, b: Question) => lastAt(a) - lastAt(b);

  const answered = all.filter((q) => getStats(history, q.id).attempts > 0);
  const tier1 = answered.filter((q) => isWeak(history, q.id) || isSlow(history, q)).sort(byOldest);
  const inTier1 = new Set(tier1.map((q) => q.id));

  const tier2 = answered
    .filter((q) => {
      if (inTier1.has(q.id)) return false;
      const rec = history[q.id];
      // 前回正解（不明な旧データは正答実績があれば対象）
      const lastWasCorrect = rec.lastCorrect ?? rec.correctCount > 0;
      return lastWasCorrect && now - lastAt(q) >= REVIEW_INTERVAL_MS;
    })
    .sort(byOldest);

  const unanswered = all.filter((q) => getStats(history, q.id).attempts === 0);
  const tier3 = [
    ...shuffle(unanswered.filter((q) => q.difficulty <= 2)),
    ...shuffle(unanswered.filter((q) => q.difficulty === 3)),
  ];

  return [...tier1, ...tier2, ...tier3].slice(0, REVIEW_SIZE);
}

// ---------------------------------------------------------------------------
// 表示用フォーマット
// ---------------------------------------------------------------------------

export function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function formatSec(sec: number | null): string {
  if (sec === null) return '—';
  return `${sec.toFixed(1)}秒`;
}

export function formatSecShort(sec: number | null): string {
  if (sec === null) return '—';
  return `${Math.round(sec)}秒`;
}

export function formatPercent(ratio: number | null): string {
  if (ratio === null) return '—';
  return `${Math.round(ratio * 100)}%`;
}

export function formatDate(ts: number | null): string {
  if (ts === null) return '—';
  const d = new Date(ts);
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const stars = (d: number) => `★${d}`;

/** 一覧用の問題文プレビュー。定型の指示文を飛ばして、問題固有の部分を先頭から表示する */
export function questionPreview(q: Question, max = 20): string {
  const parts = q.question.split(/\n\s*\n/);
  const body = (parts.length > 1 ? parts.slice(1).join(' ') : q.question)
    .replace(/\$\$?/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return body.length > max ? `${body.slice(0, max)}…` : body;
}
