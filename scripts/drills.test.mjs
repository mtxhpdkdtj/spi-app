import test from 'node:test';
import assert from 'node:assert/strict';
import katex from 'katex';
import { DRILL_GENERATORS, DRILL_SIZE, buildDrill, recordDrill, sanitizeDrillStats, summarizeDrill } from '../src/lib/drills/index.ts';
import { generate } from '../src/lib/drills/core.ts';
import { add, div, frac, mul, num, pow, sub } from '../src/lib/drills/expr.ts';
import { FORMULAS } from '../src/lib/formulas.ts';

// シード付き乱数（mulberry32）
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 文中の $...$ / $$...$$ をすべて KaTeX で描画できるか */
function assertTex(text, where) {
  for (const m of text.matchAll(/\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g)) {
    const tex = m[1] ?? m[2];
    assert.doesNotThrow(() => katex.renderToString(tex, { throwOnError: true, strict: 'ignore' }), `${where}: ${tex}`);
  }
}

test('式は表示と値が一致する（括弧の付け方を含む）', () => {
  const a = sub(num(10), add(num(2), num(3)));
  assert.equal(a.tex, '10-\\left(2+3\\right)');
  assert.equal(a.value, 5);
  const b = div(num(12), mul(num(2), num(3)));
  assert.equal(b.tex, '12\\div \\left(2\\times 3\\right)');
  assert.equal(b.value, 2);
  const c = mul(add(num(1), num(0.3)), num(0.8));
  assert.equal(c.tex, '\\left(1+0.3\\right)\\times 0.8');
  assert.ok(Math.abs(c.value - 1.04) < 1e-12);
  assert.equal(pow(frac(5, 6), 2).tex, '\\left(\\dfrac{5}{6}\\right)^{2}');
  assert.ok(Math.abs(sub(num(1), pow(frac(5, 6), 2)).value - 11 / 36) < 1e-12);
});

for (const [type, gens] of Object.entries(DRILL_GENERATORS)) {
  for (const gen of gens) {
    test(`${type}:${gen.kind} は、どの数値でも正解が1つだけの4択になる`, () => {
      const rand = seeded(gen.kind.length * 7919);
      for (let i = 0; i < 400; i++) {
        const q = generate(gen, rand);
        const where = `${gen.kind} #${i}`;
        assert.equal(q.options.length, 4, where);
        assert.equal(new Set(q.options).size, 4, `${where} 選択肢が重複: ${q.options}`);
        assert.ok(q.answerIndex >= 0 && q.answerIndex < 4, where);
        // 正解と同じ値の誤答があると、正解が2つになる
        const correct = q.values[q.answerIndex];
        const dup = q.values.filter((v) => Math.abs(v - correct) <= 1e-9 * Math.max(1, Math.abs(correct)));
        assert.equal(dup.length, 1, `${where} 正解と同じ値の誤答: ${q.options}`);
        // 立式ドリルは、手順・見分け方と、すべての誤答の理由がそろっている
        if (type === 'setup') {
          assert.ok(q.guide.steps.length >= 3 && q.guide.point, where);
          q.guide.notes.forEach((note, j) => assert.equal(note === '', j === q.answerIndex, `${where} 選択肢${j}: ${note}`));
        }
        const guide = q.guide ? [...q.guide.steps, q.guide.point, ...q.guide.notes] : [];
        for (const text of [q.prompt, q.explanation, ...q.options, ...guide]) {
          assert.ok(!/NaN|undefined|Infinity|null/.test(text), `${where}: ${text}`);
          assertTex(text, where);
        }
        assert.ok(q.values.every((v) => Number.isFinite(v) && v > 0), `${where}: ${q.values}`);
      }
    });
  }
}

test('暗算の答えは独立に計算した値と一致する', () => {
  const gen = DRILL_GENERATORS.mental.find((g) => g.kind === 'percent');
  const rand = seeded(1);
  for (let i = 0; i < 200; i++) {
    const q = generate(gen, rand);
    const [, n, p] = q.prompt.match(/^(\d+) の ([\d.]+)%/);
    assert.equal(Number(q.options[q.answerIndex]), (Number(n) * Number(p)) / 100, q.prompt);
  }
  // 比の配分は誤答も整数にして、端数で消去できないようにしている
  const ratio = DRILL_GENERATORS.mental.find((g) => g.kind === 'ratio');
  for (let i = 0; i < 200; i++) {
    const q = generate(ratio, rand);
    const [, total, a, b] = q.prompt.match(/^(\d+)円を (\d+):(\d+)/).map(Number);
    assert.equal(q.values[q.answerIndex], (total * Math.min(a, b)) / (a + b), q.prompt);
    assert.ok(q.values.every(Number.isInteger), q.options.join());
  }
  const mult = DRILL_GENERATORS.mental.find((g) => g.kind === 'multiply');
  for (let i = 0; i < 200; i++) {
    const q = generate(mult, rand);
    const [, a, b] = q.prompt.match(/^(\d+) × (\d+)/);
    assert.equal(Number(q.options[q.answerIndex]), Number(a) * Number(b), q.prompt);
  }
});

/** 0〜n-1 から r 個を選ぶ組をすべて列挙する */
function subsets(n, r, from = 0) {
  if (r === 0) return [[]];
  const out = [];
  for (let i = from; i <= n - r; i++) for (const rest of subsets(n, r - 1, i + 1)) out.push([i, ...rest]);
  return out;
}
/** n 人の並び方をすべて列挙し、0番と1番が隣り合うものを数える */
function countAdjacent(n) {
  let count = 0;
  const walk = (line, used) => {
    if (line.length === n) {
      if (Math.abs(line.indexOf(0) - line.indexOf(1)) === 1) count++;
      return;
    }
    for (let i = 0; i < n; i++) if (!(used & (1 << i))) walk([...line, i], used | (1 << i));
  };
  walk([], 0);
  return count;
}
const adjacent = Object.fromEntries([4, 5, 6, 7, 8].map((k) => [k, countAdjacent(k)]));

// 正解の値 v を問題文の条件に当てはめる（または数え上げる）。[計算結果, 問題文の値] が一致すればよい。
// 引数は、問題文に出てくる数を順に並べたもの
const CHECKS = {
  'list-price': (v, c, d, g) => [(v * (10 - d)) / 10 - c, g],
  'share-reverse': (v, x, y, c) => [(((v * x) / 100) * y) / 100, c],
  installment: (v, one, a, k) => [one / a + v * k, 1],
  minutes: (v, speed, t) => [v / (speed / 60), t],
  'time-gap': (v, a, b, t) => [v / a - v / b, t],
  'pass-by': (v, l1, v1, l2, v2) => [v * v1 + v * v2, l1 + l2],
  'work-rest': (v, a, b, k) => [k / a + v / b, 1],
  dilute: (v, x, a, w) => [((a + w) * v) / 100, (a * x) / 100],
  'add-salt': (v, x, a, s) => [((a + s) * v) / 100, (a * x) / 100 + s],
  'draw-twice': (v, t, r) => {
    const pairs = subsets(t, 2);
    return [v, pairs.filter(([i, j]) => i < r && j < r).length / pairs.length];
  },
  'one-each': (v, r, w) => {
    const pairs = subsets(r + w, 2);
    return [v, pairs.filter(([i, j]) => i < r && j >= r).length / pairs.length];
  },
  'at-least-comb': (v, b, g, k) => [v, subsets(b + g, k).filter((s) => s.some((i) => i >= b)).length],
  adjacent: (v, k) => [v, adjacent[k]],
  'total-average': (v, a, x, b, y) => [v * (a + b), a * x + b * y],
  'next-score': (v, full, k, x, k1, y) => [(k * x + v) / k1, y],
  'two-prices': (v, one, p, one2, q, k, total) => [p * (k - v) + q * v, total],
  surplus: (v, one, a, r, one2, b, s) => [a * v + r, b * v - s],
  trees: (v, length, d) => [(v - 1) * d, length],
};

test('立式ドリルの追加の型は、正解の値が問題文の条件を満たす', () => {
  for (const [kind, check] of Object.entries(CHECKS)) {
    const gen = DRILL_GENERATORS.setup.find((g) => g.kind === kind);
    assert.ok(gen, kind);
    const rand = seeded(kind.length * 104729);
    for (let i = 0; i < 200; i++) {
      const q = generate(gen, rand);
      const v = q.values[q.answerIndex];
      const [got, want] = check(v, ...q.prompt.match(/\d+(?:\.\d+)?/g).map(Number));
      assert.ok(Math.abs(got - want) < 1e-6 * Math.max(1, Math.abs(want)), `${kind}: ${q.prompt} ${got} ≠ ${want}`);
      // 個数・人数・本数を答える問題は、割り切れる数値になっている
      if (['two-prices', 'surplus', 'trees', 'share-reverse', 'time-gap'].includes(kind)) {
        assert.ok(Math.abs(v - Math.round(v)) < 1e-6, `${kind}: ${v}`);
      }
    }
  }
});

test('立式ドリルは36種類で、種類の ID と名前が重複しない', () => {
  const gens = DRILL_GENERATORS.setup;
  assert.equal(gens.length, 36);
  assert.equal(new Set(gens.map((g) => g.kind)).size, 36);
  assert.equal(new Set(gens.map((g) => g.label)).size, 36);
});

test('1セットは10問で、同じ型が続かない', () => {
  for (const type of ['mental', 'setup']) {
    const set = buildDrill(type, {}, seeded(42));
    assert.equal(set.length, DRILL_SIZE);
    for (let i = 1; i < set.length; i++) assert.notEqual(set[i].kind, set[i - 1].kind);
  }
});

test('苦手な型ほど多く出る', () => {
  const stats = {};
  for (const g of DRILL_GENERATORS.mental) {
    stats[`mental:${g.kind}`] = { attempts: 10, correct: g.kind === 'estimate' ? 0 : 10, totalTimeSec: 50 };
  }
  const rand = seeded(7);
  let weak = 0;
  for (let i = 0; i < 100; i++) weak += buildDrill('mental', stats, rand).filter((q) => q.kind === 'estimate').length;
  // 8種類が均等なら 1セットあたり約1.25問。苦手な型は重みが4倍なので、それより明らかに多い
  assert.ok(weak / 100 > 2.5, String(weak / 100));
});

test('成績の記録・集計・検証', () => {
  let s = {};
  s = recordDrill(s, 'setup', 'profit', true, 10);
  s = recordDrill(s, 'setup', 'profit', false, 20);
  s = recordDrill(s, 'setup', 'profit', false, 30);
  s = recordDrill(s, 'setup', 'work', true, 5);
  assert.deepEqual(s['setup:profit'], { attempts: 3, correct: 1, totalTimeSec: 60 });
  const sum = summarizeDrill('setup', s);
  assert.deepEqual([sum.attempts, sum.accuracy, sum.avgTimeSec, sum.weakest], [4, 0.5, 16.25, '損益算（利益）']);
  assert.equal(summarizeDrill('mental', s).accuracy, null);
  assert.deepEqual(sanitizeDrillStats(JSON.parse(JSON.stringify(s))), s);
  assert.deepEqual(sanitizeDrillStats({ a: { attempts: 1, correct: 2 }, b: null, c: { attempts: 2, correct: 1, totalTimeSec: 3 } }), {
    c: { attempts: 2, correct: 1, totalTimeSec: 3 },
  });
  assert.equal(sanitizeDrillStats([]), null);
});

test('公式カードは ID が重複せず、すべての数式を描画できる', () => {
  assert.equal(new Set(FORMULAS.map((f) => f.id)).size, FORMULAS.length);
  for (const f of FORMULAS) {
    assert.ok(f.fronts.length >= 1, f.id);
    for (const text of [...f.fronts, f.formula, f.tip]) assertTex(text, f.id);
  }
});
