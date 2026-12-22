// 暗算・数値感覚ドリル。数値は毎回作るので、答えを覚えてしまうことがない
import { type Choice, type Generator, Retry, choices, int, pick, shuffle } from './core.ts';
import { combCount, fmt, permCount } from './expr.ts';

const TARGET_SEC = 8;
const yen = (x: number) => `${fmt(x)}`;

// ---------------------------------------------------------------------------
// 分数と百分率
// ---------------------------------------------------------------------------

const FRACTIONS: [number, number][] = [
  [1, 2], [1, 3], [2, 3], [1, 4], [3, 4], [1, 5], [2, 5], [3, 5], [1, 6], [5, 6],
  [1, 8], [3, 8], [5, 8], [7, 8], [1, 9], [1, 12], [1, 16],
];

function pctLabel(a: number, b: number): string {
  const v = (a / b) * 100;
  const exact = Math.round(v * 100) / 100;
  return Math.abs(exact - v) < 1e-9 ? `${fmt(exact)}%` : `約${(Math.round(v * 10) / 10).toFixed(1)}%`;
}
const fracTex = ([a, b]: [number, number]) => `$\\frac{${a}}{${b}}$`;

/** 1/b の百分率を、覚えやすい基準から導く説明 */
const UNIT_HINT: Record<number, string> = {
  2: '1/2 = 50%',
  3: '1/3 ≒ 33.3%',
  4: '1/4 = 25%（1/2 の半分）',
  5: '1/5 = 20%',
  6: '1/6 ≒ 16.7%（1/3 の半分）',
  8: '1/8 = 12.5%（1/4 の半分）',
  9: '1/9 ≒ 11.1%',
  12: '1/12 ≒ 8.3%（1/6 の半分）',
  16: '1/16 = 6.25%（1/8 の半分）',
};

const fraction: Generator = {
  kind: 'fraction',
  label: '分数と百分率',
  make(rand) {
    const target = pick(rand, FRACTIONS);
    const value = target[0] / target[1];
    // 値が近い分数ほど紛らわしいので、近いものから誤答を選ぶ
    const near = shuffle(
      rand,
      FRACTIONS.filter((f) => f !== target)
        .sort((x, y) => Math.abs(x[0] / x[1] - value) - Math.abs(y[0] / y[1] - value))
        .slice(0, 6),
    );
    const toPct = rand() < 0.5;
    const asChoice = (f: [number, number]): Choice => ({
      label: toPct ? pctLabel(...f) : fracTex(f),
      value: f[0] / f[1],
    });
    const [a, b] = target;
    return {
      prompt: toPct ? `${fracTex(target)} を百分率で表すと？` : `${pctLabel(a, b).replace('約', '')} に最も近い分数は？`,
      ...choices(rand, asChoice(target), near.map(asChoice)),
      explanation: `${UNIT_HINT[b]} を覚えておけば、${a === 1 ? 'そのまま使えます' : `その${a}倍で ${pctLabel(a, b)}`}。`,
      targetSec: TARGET_SEC,
    };
  },
};

// ---------------------------------------------------------------------------
// 割引き・割増しの掛け算
// ---------------------------------------------------------------------------

const multiplier: Generator = {
  kind: 'multiplier',
  label: '割引き・割増し',
  make(rand) {
    const a = int(rand, 1, 4);
    const b = int(rand, 1, 4);
    const [sa, sb] = pick(rand, [
      [-1, 1],
      [1, -1],
      [-1, -1],
    ] as const);
    const word = (s: number, k: number) => `${k}割${s < 0 ? '引き' : '増し'}`;
    const f = (s: number, k: number) => 1 + (s * k) / 10;
    const value = f(sa, a) * f(sb, b);
    const c = (v: number): Choice => ({ label: `${fmt(v)}倍`, value: v });
    const tail = sa < 0 && sb < 0 ? `、さらに${word(sb, b)}` : `の${word(sb, b)}`;
    return {
      prompt: `${word(sa, a)}${tail}は、もとの何倍？`,
      ...choices(rand, c(value), [
        c(1 + (sa * a + sb * b) / 10),
        c(f(-sa, a) * f(-sb, b)),
        c(f(sa, a) * f(-sb, b)),
        c(f(-sa, a) * f(sb, b)),
      ]),
      explanation: `割合は足さずに掛けます。${fmt(f(sa, a))} × ${fmt(f(sb, b))} = ${fmt(value)}`,
      targetSec: TARGET_SEC,
    };
  },
};

// ---------------------------------------------------------------------------
// ○○の△%
// ---------------------------------------------------------------------------

const percent: Generator = {
  kind: 'percent',
  label: '百分率の計算',
  make(rand) {
    const n = pick(rand, [120, 160, 240, 280, 360, 480, 560, 640, 720, 840, 960, 250, 450, 750]);
    const p = pick(rand, [5, 15, 25, 35, 45, 12.5, 7.5, 60, 75]);
    const value = (n * p) / 100;
    if (!Number.isInteger(value * 10)) throw new Retry();
    const c = (v: number): Choice => ({ label: yen(v), value: v });
    const ten = n / 10;
    const hint =
      p === 25 || p === 75 || p === 12.5
        ? `${fmt(p)}% = ${p === 25 ? '1/4' : p === 75 ? '3/4' : '1/8'} なので、${n} × ${p === 25 ? '1/4' : p === 75 ? '3/4' : '1/8'} = ${fmt(value)}`
        : `10% は ${fmt(ten)} なので、${fmt(p)}% は ${fmt(ten)} × ${fmt(p / 10)} = ${fmt(value)}`;
    return {
      prompt: `${n} の ${fmt(p)}% は？`,
      ...choices(rand, c(value), [c(value / 10), c((n * (p + 5)) / 100), c((n * (p - 5)) / 100), c(value * 10)]),
      explanation: hint,
      targetSec: TARGET_SEC,
    };
  },
};

// ---------------------------------------------------------------------------
// もとにする量の逆算
// ---------------------------------------------------------------------------

const PCT_FRACTION: Record<number, string> = {
  20: '1/5', 25: '1/4', 40: '2/5', 60: '3/5', 75: '3/4', 80: '4/5', 120: '6/5', 125: '5/4', 150: '3/2',
};

const reverse: Generator = {
  kind: 'reverse',
  label: 'もとの数の逆算',
  make(rand) {
    const p = pick(rand, [20, 25, 40, 60, 75, 80, 120, 125, 150]);
    const x = int(rand, 2, 24) * 20;
    const v = (x * p) / 100;
    if (!Number.isInteger(v)) throw new Retry();
    const c = (val: number): Choice => ({ label: fmt(val), value: val });
    const [num, den] = PCT_FRACTION[p].split('/');
    return {
      prompt: `ある数の ${p}% が ${v} のとき、ある数は？`,
      ...choices(rand, c(x), [c((v * p) / 100), c(v + (v * (100 - p)) / 100), c((v * 100) / (100 + p)), c(v * 2)]),
      explanation: `${p}% = ${PCT_FRACTION[p]} なので、${v} ÷ ${PCT_FRACTION[p]} = ${v} × ${num === '1' ? den : `${den}/${num}`} = ${x}`,
      targetSec: TARGET_SEC,
    };
  },
};

// ---------------------------------------------------------------------------
// 比の配分
// ---------------------------------------------------------------------------

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

const ratio: Generator = {
  kind: 'ratio',
  label: '比の配分',
  make(rand) {
    const a = int(rand, 1, 7);
    const b = int(rand, 1, 7);
    if (a === b || gcd(a, b) !== 1) throw new Retry();
    const s = a + b;
    const total = s * int(rand, 2, 30) * 10;
    const small = Math.min(a, b);
    const big = Math.max(a, b);
    const unit = total / s;
    const c = (v: number): Choice => ({ label: `${fmt(v)}円`, value: v });
    // 誤答も「1つ分の何倍か」の整数にして、端数で見分けられないようにする
    return {
      prompt: `${total}円を ${a}:${b} に分けると、少ないほうは？`,
      ...choices(
        rand,
        c(unit * small),
        shuffle(rand, [c(unit * big), c(unit * (small + 1)), c(unit * (big - 1)), c(unit * (small + 2)), c(total / big)]).filter(
          (x) => Number.isInteger(x.value),
        ),
      ),
      explanation: `全体を ${a}+${b} = ${s} 等分すると1つ分は ${total} ÷ ${s} = ${total / s}。少ないほうはその${small}つ分で ${(total * small) / s}円`,
      targetSec: TARGET_SEC,
    };
  },
};

// ---------------------------------------------------------------------------
// 暗算のテクニック
// ---------------------------------------------------------------------------

const multiply: Generator = {
  kind: 'multiply',
  label: '掛け算の工夫',
  make(rand) {
    const type = int(rand, 0, 2);
    let a: number;
    let b: number;
    let hint: string;
    if (type === 0) {
      a = 25;
      b = int(rand, 3, 24) * 4;
      hint = `25 = 100 ÷ 4 なので、${b} ÷ 4 × 100 = ${(b / 4) * 100}`;
    } else if (type === 1) {
      // 十の位が同じで、一の位の和が10
      const t = int(rand, 2, 9);
      const u = int(rand, 1, 4);
      a = t * 10 + u;
      b = t * 10 + (10 - u);
      hint = `十の位が同じで一の位の和が10のときは、${t} × ${t + 1} = ${t * (t + 1)} の後ろに ${u} × ${10 - u} = ${String(u * (10 - u)).padStart(2, '0')} を並べる`;
    } else {
      a = pick(rand, [99, 98, 101, 102]);
      b = int(rand, 12, 89);
      const d = a - 100;
      hint = `${a} = 100 ${d < 0 ? '−' : '+'} ${Math.abs(d)} なので、${b}00 ${d < 0 ? '−' : '+'} ${b} × ${Math.abs(d)} = ${a * b}`;
    }
    const v = a * b;
    const c = (x: number): Choice => ({ label: fmt(x), value: x });
    return {
      prompt: `${a} × ${b} = ？`,
      ...choices(rand, c(v), shuffle(rand, [c(v + 10), c(v - 10), c(v + 100), c(v - 100), c(v + 20)])),
      explanation: hint,
      targetSec: 10,
    };
  },
};

const counting: Generator = {
  kind: 'counting',
  label: '場合の数の値',
  make(rand) {
    const type = int(rand, 0, 2);
    const c = (x: number): Choice => ({ label: `${fmt(x)}通り`, value: x });
    if (type === 0) {
      const n = int(rand, 5, 10);
      const r = int(rand, 2, 4);
      const v = combCount(n, r);
      return {
        prompt: `$_{${n}}\\mathrm{C}_{${r}}$ は？`,
        ...choices(rand, c(v), [c(permCount(n, r)), c(combCount(n, r - 1)), c(combCount(n, r + 1)), c(n * r)]),
        explanation: `${n}から${r}個の数を掛けて、${r}! で割る。${Array.from({ length: r }, (_, i) => n - i).join('×')} ÷ ${r}! = ${v}`,
        targetSec: TARGET_SEC,
      };
    }
    if (type === 1) {
      const n = int(rand, 4, 9);
      const r = int(rand, 2, 3);
      const v = permCount(n, r);
      return {
        prompt: `$_{${n}}\\mathrm{P}_{${r}}$ は？`,
        ...choices(rand, c(v), [c(combCount(n, r)), c(n ** r), c(permCount(n, r - 1)), c(n * r)]),
        explanation: `${n}から1ずつ減らして${r}個掛ける。${Array.from({ length: r }, (_, i) => n - i).join('×')} = ${v}`,
        targetSec: TARGET_SEC,
      };
    }
    const n = int(rand, 4, 7);
    const v = permCount(n - 1, n - 1);
    return {
      prompt: `${n}人が円形のテーブルに座る並び方は？`,
      ...choices(rand, c(v), [c(permCount(n, n)), c(v / 2), c(n * (n - 1)), c(permCount(n - 2, n - 2))]),
      explanation: `円順列は1人を固定して残りを並べるので (${n}−1)! = ${v}`,
      targetSec: TARGET_SEC,
    };
  },
};

// ---------------------------------------------------------------------------
// 概算
// ---------------------------------------------------------------------------

const APPROX: { v: number; as: string; f: number }[] = [
  { v: 0.48, as: '1/2', f: 0.5 },
  { v: 0.52, as: '1/2', f: 0.5 },
  { v: 0.24, as: '1/4', f: 0.25 },
  { v: 0.26, as: '1/4', f: 0.25 },
  { v: 0.33, as: '1/3', f: 1 / 3 },
  { v: 0.67, as: '2/3', f: 2 / 3 },
  { v: 0.74, as: '3/4', f: 0.75 },
  { v: 0.198, as: '1/5', f: 0.2 },
  { v: 1.49, as: '1.5', f: 1.5 },
  { v: 2.04, as: '2', f: 2 },
];

/** 上から2桁に丸める */
const round2 = (x: number) => {
  const k = 10 ** (Math.floor(Math.log10(x)) - 1);
  return Math.round(x / k) * k;
};

const estimate: Generator = {
  kind: 'estimate',
  label: '概算',
  make(rand) {
    const a = int(rand, 300, 999);
    const b = pick(rand, APPROX);
    const v = a * b.v;
    const c = (x: number): Choice => ({ label: `約${fmt(round2(x))}`, value: round2(x) });
    return {
      prompt: `${a} × ${b.v} に最も近いのは？`,
      ...choices(rand, c(v), shuffle(rand, [c(v * 0.6), c(v * 1.5), c(v * 2.2), c(v * 0.4), c(v * 3)])),
      explanation: `${b.v} ≒ ${b.as} と見て、${a} × ${b.as} ≒ ${fmt(Math.round(a * b.f))}。選択肢が離れていれば、細かく計算しなくても選べます`,
      targetSec: 6,
    };
  },
};

export const MENTAL_GENERATORS: Generator[] = [
  fraction,
  multiplier,
  percent,
  reverse,
  ratio,
  multiply,
  counting,
  estimate,
];
