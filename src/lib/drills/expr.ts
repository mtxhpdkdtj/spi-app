// 選択肢の式を「表示用の TeX」と「値」の両方で同時に組み立てる。
// 数値を毎回変えても、表示と値が食い違わないようにするため。

export interface Expr {
  tex: string;
  value: number;
  /** 演算子の強さ。括弧が必要かどうかの判定に使う（加減 1 / 乗除 2 / それ以外 9） */
  prec: number;
}

/** 小数第4位で丸め、末尾の0を落として表示する */
export const fmt = (x: number): string => String(Math.round(x * 10000) / 10000);

const wrap = (e: Expr, need: boolean) => (need ? `\\left(${e.tex}\\right)` : e.tex);

export const num = (x: number): Expr => ({ tex: fmt(x), value: x, prec: 9 });

export const add = (a: Expr, b: Expr): Expr => ({ tex: `${a.tex}+${b.tex}`, value: a.value + b.value, prec: 1 });

export const sub = (a: Expr, b: Expr): Expr => ({
  tex: `${a.tex}-${wrap(b, b.prec <= 1)}`,
  value: a.value - b.value,
  prec: 1,
});

export const mul = (a: Expr, b: Expr): Expr => ({
  tex: `${wrap(a, a.prec < 2)}\\times ${wrap(b, b.prec < 2)}`,
  value: a.value * b.value,
  prec: 2,
});

export const div = (a: Expr, b: Expr): Expr => ({
  tex: `${wrap(a, a.prec < 2)}\\div ${wrap(b, b.prec <= 2)}`,
  value: a.value / b.value,
  prec: 2,
});

export const frac = (a: Expr | number, b: Expr | number): Expr => {
  const x = typeof a === 'number' ? num(a) : a;
  const y = typeof b === 'number' ? num(b) : b;
  return { tex: `\\dfrac{${x.tex}}{${y.tex}}`, value: x.value / y.value, prec: 9 };
};

export const pow = (a: Expr, k: number): Expr => ({
  tex: `${wrap(a, a.prec < 9 || /^\\d?frac/.test(a.tex))}^{${k}}`,
  value: a.value ** k,
  prec: 9,
});

const factorial = (n: number): number => (n <= 1 ? 1 : n * factorial(n - 1));
export const permCount = (n: number, r: number): number => factorial(n) / factorial(n - r);
export const combCount = (n: number, r: number): number => permCount(n, r) / factorial(r);

export const fact = (n: number): Expr => ({ tex: `${n}!`, value: factorial(n), prec: 9 });
export const comb = (n: number, r: number): Expr => ({
  tex: `{}_{${n}}\\mathrm{C}_{${r}}`,
  value: combCount(n, r),
  prec: 9,
});
export const perm = (n: number, r: number): Expr => ({
  tex: `{}_{${n}}\\mathrm{P}_{${r}}`,
  value: permCount(n, r),
  prec: 9,
});

/** 文章中に埋め込む TeX */
export const m = (e: Expr | string): string => `$${typeof e === 'string' ? e : e.tex}$`;
