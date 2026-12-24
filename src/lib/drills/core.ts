import type { DrillQuestion } from '../../types';

/** 0以上1未満の乱数を返す関数。テストではシード付きのものを渡す */
export type Rand = () => number;

export const int = (rand: Rand, min: number, max: number): number => min + Math.floor(rand() * (max - min + 1));
export const pick = <T>(rand: Rand, list: readonly T[]): T => list[Math.floor(rand() * list.length)];

export function shuffle<T>(rand: Rand, arr: readonly T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export interface Choice {
  label: string;
  value: number;
  /** 誤答の場合、それが違う理由 */
  note?: string;
}

export const OPTION_COUNT = 4;

/** この数値条件では問題が作れないことを表す。生成をやり直す */
export class Retry extends Error {}

const same = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

/**
 * 正解と誤答候補から4択を作る。
 * 誤答のうち、正解と同じ値・同じ表示になるもの（数値の組み合わせで偶然一致したもの）は捨てる
 */
export function choices(
  rand: Rand,
  correct: Choice,
  wrongs: Choice[],
): { options: string[]; answerIndex: number; values: number[]; notes: string[] } {
  const picked: Choice[] = [];
  for (const w of wrongs) {
    if (!Number.isFinite(w.value) || w.value <= 0) continue;
    if ([correct, ...picked].some((c) => same(c.value, w.value) || c.label === w.label)) continue;
    picked.push(w);
    if (picked.length === OPTION_COUNT - 1) break;
  }
  if (picked.length < OPTION_COUNT - 1) throw new Retry();
  const all = shuffle(rand, [correct, ...picked]);
  return {
    options: all.map((c) => c.label),
    answerIndex: all.indexOf(correct),
    values: all.map((c) => c.value),
    notes: all.map((c) => c.note ?? ''),
  };
}

export interface Generator {
  kind: string;
  label: string;
  make: (rand: Rand) => Omit<DrillQuestion, 'kind' | 'kindLabel'>;
}

export function generate(gen: Generator, rand: Rand): DrillQuestion {
  for (let i = 0; i < 50; i++) {
    try {
      return { kind: gen.kind, kindLabel: gen.label, ...gen.make(rand) };
    } catch (e) {
      if (!(e instanceof Retry)) throw e;
    }
  }
  throw new Error(`問題を作れませんでした: ${gen.kind}`);
}
