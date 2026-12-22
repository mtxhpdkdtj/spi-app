import type { DrillQuestion, DrillStats, DrillType } from '../../types';
import { type Generator, type Rand, generate } from './core.ts';
import { MENTAL_GENERATORS } from './mental.ts';
import { SETUP_GENERATORS } from './setup.ts';

export const DRILL_SIZE = 10;

export const DRILL_GENERATORS: Record<DrillType, Generator[]> = {
  mental: MENTAL_GENERATORS,
  setup: SETUP_GENERATORS,
};

export const DRILL_TITLE: Record<DrillType, string> = {
  mental: '暗算ドリル',
  setup: '立式ドリル',
};

const statKey = (type: DrillType, kind: string) => `${type}:${kind}`;

/** 正答率が低い型ほど多く出す。まだ解いていない型も優先する */
function weight(stats: DrillStats, key: string): number {
  const s = stats[key];
  if (!s || s.attempts === 0) return 3;
  return 1 + 3 * (1 - s.correct / s.attempts);
}

/** 1セット分を作る。同じ型が続かないようにする */
export function buildDrill(type: DrillType, stats: DrillStats, rand: Rand = Math.random): DrillQuestion[] {
  const gens = DRILL_GENERATORS[type];
  const out: DrillQuestion[] = [];
  let prev: Generator | null = null;
  while (out.length < DRILL_SIZE) {
    const pool = gens.filter((g) => g !== prev);
    const weights = pool.map((g) => weight(stats, statKey(type, g.kind)));
    let r = rand() * weights.reduce((s, w) => s + w, 0);
    let gen = pool[pool.length - 1];
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i];
      if (r < 0) {
        gen = pool[i];
        break;
      }
    }
    out.push(generate(gen, rand));
    prev = gen;
  }
  return out;
}

export function recordDrill(
  stats: DrillStats,
  type: DrillType,
  kind: string,
  correct: boolean,
  timeSec: number,
): DrillStats {
  const key = statKey(type, kind);
  const s = stats[key] ?? { attempts: 0, correct: 0, totalTimeSec: 0 };
  return {
    ...stats,
    [key]: {
      attempts: s.attempts + 1,
      correct: s.correct + (correct ? 1 : 0),
      totalTimeSec: Math.round((s.totalTimeSec + timeSec) * 10) / 10,
    },
  };
}

export interface DrillSummary {
  attempts: number;
  accuracy: number | null;
  avgTimeSec: number | null;
  /** 正答率が低い型（3回以上解いたもの）の名前 */
  weakest: string | null;
}

export function summarizeDrill(type: DrillType, stats: DrillStats): DrillSummary {
  let attempts = 0;
  let correct = 0;
  let time = 0;
  let weakest: { label: string; acc: number } | null = null;
  for (const g of DRILL_GENERATORS[type]) {
    const s = stats[statKey(type, g.kind)];
    if (!s) continue;
    attempts += s.attempts;
    correct += s.correct;
    time += s.totalTimeSec;
    const acc = s.correct / s.attempts;
    if (s.attempts >= 3 && acc < 1 && (!weakest || acc < weakest.acc)) weakest = { label: g.label, acc };
  }
  return {
    attempts,
    accuracy: attempts > 0 ? correct / attempts : null,
    avgTimeSec: attempts > 0 ? time / attempts : null,
    weakest: weakest?.label ?? null,
  };
}

// ---------------------------------------------------------------------------
// 保存・検証
// ---------------------------------------------------------------------------

const STORAGE_KEY = 'spi-app/drill/v1';

const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

export function sanitizeDrillStats(data: unknown): DrillStats | null {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return null;
  const out: DrillStats = {};
  for (const [key, s] of Object.entries(data)) {
    if (typeof s !== 'object' || s === null) continue;
    const { attempts, correct, totalTimeSec } = s as Record<string, unknown>;
    if (!isCount(attempts) || attempts === 0 || !isCount(correct) || correct > attempts) continue;
    const t = typeof totalTimeSec === 'number' && Number.isFinite(totalTimeSec) && totalTimeSec >= 0 ? totalTimeSec : 0;
    out[key] = { attempts, correct, totalTimeSec: t };
  }
  return out;
}

export function loadDrillStats(): DrillStats {
  try {
    return sanitizeDrillStats(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')) ?? {};
  } catch {
    return {};
  }
}

export function saveDrillStats(stats: DrillStats): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // 容量超過・プライベートモード等は無視（アプリ動作は継続）
  }
}
