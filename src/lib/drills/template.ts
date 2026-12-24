// 立式ドリルの問題のひな形。
// 解説は、初めて見る人が読んで次から自力で式を選べるように、考え方・手順・見分け方・誤答の理由に分けて書く
import { type Choice, type Generator, choices } from './core.ts';
import { type Expr, m } from './expr.ts';

const TARGET_SEC = 15;
const opt = (e: Expr, note?: string): Choice => ({ label: m(e), value: e.value, note });

export interface Template {
  prompt: string;
  correct: Expr;
  /** 誤答の式と、それが違う理由（その式が実際には何を表しているか） */
  wrongs: [Expr, string][];
  /** 考え方: なぜその式になるのか */
  idea: string;
  /** 式の立て方: この問題の数値を使った手順。最後の手順で正解の式にたどり着く */
  steps: string[];
  /** 次に同じ型の問題を見分けるコツ */
  point: string;
}

/** 問題のひな形から出題を作る */
export function template(kind: string, label: string, make: (rand: () => number) => Template): Generator {
  return {
    kind,
    label,
    make(rand) {
      const { prompt, correct, wrongs, idea, steps, point } = make(rand);
      const { notes, ...rest } = choices(rand, opt(correct), wrongs.map(([e, note]) => opt(e, note)));
      return {
        prompt: `${prompt}\n\nこれを求める式は？`,
        ...rest,
        explanation: idea,
        guide: { steps, point, notes },
        targetSec: TARGET_SEC,
      };
    },
  };
}

/** k割を小数にする */
export const rate = (k: number) => k / 10;
