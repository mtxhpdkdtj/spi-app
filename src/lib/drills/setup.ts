// 立式ドリル: 文章題を読んで、最初に立てるべき式を選ぶ。計算はしない。
// 誤答は、よくある取り違え（足すべきところで掛ける、基準を取り違える など）から作る
import { type Choice, type Generator, Retry, choices, int, pick } from './core.ts';
import {
  type Expr,
  add,
  comb,
  div,
  fact,
  fmt,
  frac,
  m,
  mul,
  num,
  perm,
  pow,
  sub,
} from './expr.ts';

const TARGET_SEC = 15;
const opt = (e: Expr): Choice => ({ label: m(e), value: e.value });
const n = num;

function template(
  kind: string,
  label: string,
  make: (rand: () => number) => { prompt: string; correct: Expr; wrongs: Expr[]; explanation: string },
): Generator {
  return {
    kind,
    label,
    make(rand) {
      const { prompt, correct, wrongs, explanation } = make(rand);
      return {
        prompt: `${prompt}\n\nこれを求める式は？`,
        ...choices(rand, opt(correct), wrongs.map(opt)),
        explanation,
        targetSec: TARGET_SEC,
      };
    },
  };
}

const rate = (k: number) => k / 10;

export const SETUP_GENERATORS: Generator[] = [
  template('profit', '損益算（利益）', (rand) => {
    const c = int(rand, 8, 50) * 100;
    const r = int(rand, 2, 5);
    const d = int(rand, 1, 3);
    // 損失になる組み合わせは「利益」の問題として不自然なので作り直す
    if ((1 + rate(r)) * (1 - rate(d)) <= 1) throw new Retry();
    const up = n(1 + rate(r));
    const off = n(1 - rate(d));
    return {
      prompt: `原価${c}円の商品に${r}割の利益を見込んで定価をつけ、定価の${d}割引きで売った。このときの利益`,
      correct: sub(mul(mul(n(c), up), off), n(c)),
      wrongs: [
        sub(mul(n(c), n(1 + rate(r) - rate(d))), n(c)),
        sub(mul(n(c), up), mul(n(c), off)),
        mul(mul(n(c), n(rate(r))), off),
      ],
      explanation: `定価は原価の ${fmt(1 + rate(r))} 倍、売価は定価の ${fmt(1 - rate(d))} 倍。割合は足し引きせず掛け合わせ、最後に原価を引く`,
    };
  }),

  template('cost', '損益算（原価の逆算）', (rand) => {
    const r = int(rand, 1, 5);
    const c = int(rand, 5, 40) * 100;
    const p = c * (1 + rate(r));
    return {
      prompt: `原価の${r}割の利益を見込んで、定価を${fmt(p)}円とした。この商品の原価`,
      correct: div(n(p), n(1 + rate(r))),
      wrongs: [mul(n(p), n(1 - rate(r))), div(n(p), n(1 - rate(r))), sub(n(p), n(r * 100))],
      explanation: `定価 = 原価 × ${fmt(1 + rate(r))} なので、原価 = 定価 ÷ ${fmt(1 + rate(r))}。「定価の${r}割引き」とは基準が違う`,
    };
  }),

  template('remain', '割合（残りの割合）', (rand) => {
    const a = int(rand, 3, 6);
    const b = int(rand, 3, 6);
    const ra = frac(1, a);
    const rb = frac(1, b);
    return {
      prompt: `代金の ${m(ra)} を頭金で払い、次に残額の ${m(rb)} を払った。まだ払っていない額は代金全体のどれだけか`,
      correct: mul(sub(n(1), ra), sub(n(1), rb)),
      wrongs: [sub(sub(n(1), ra), rb), mul(sub(n(1), ra), rb), sub(n(1), mul(ra, rb))],
      explanation: `「残額の」は、その時点の残り ${m(sub(n(1), ra))} が基準。残りの割合どうしを掛ける`,
    };
  }),

  template('average-speed', '速度算（平均の速さ）', (rand) => {
    const v1 = pick(rand, [3, 4, 5, 6, 8, 10, 12, 15]);
    const v2 = pick(rand, [3, 4, 5, 6, 8, 10, 12, 15]);
    if (v1 === v2) throw new Retry();
    return {
      prompt: `A地点からB地点へ時速${v1}kmで行き、同じ道を時速${v2}kmで戻った。往復の平均の速さ（時速）`,
      correct: div(n(2), add(frac(1, v1), frac(1, v2))),
      wrongs: [div(add(n(v1), n(v2)), n(2)), div(add(frac(1, v1), frac(1, v2)), n(2)), add(frac(1, v1), frac(1, v2))],
      explanation: `平均の速さ = 往復の距離 ÷ かかった時間。片道を1とすると時間は ${m(add(frac(1, v1), frac(1, v2)))}、距離は2。速さの平均 ${m(div(add(n(v1), n(v2)), n(2)))} にはならない`,
    };
  }),

  template('meet', '速度算（出会い）', (rand) => {
    const d = int(rand, 6, 36) * 100;
    const a = int(rand, 6, 10) * 10;
    const b = int(rand, 6, 10) * 10;
    if (a === b) throw new Retry();
    return {
      prompt: `${d}m離れた2人が、分速${a}mと分速${b}mで向かい合って同時に出発した。出会うまでの時間（分）`,
      correct: div(n(d), add(n(a), n(b))),
      wrongs: [div(n(d), n(Math.abs(b - a))), add(div(n(d), n(a)), div(n(d), n(b))), div(mul(n(d), n(2)), add(n(a), n(b)))],
      explanation: `向かい合うと、1分ごとに2人の距離は ${a}+${b} m ずつ縮む。距離 ÷ 速さの和`,
    };
  }),

  template('catch-up', '速度算（追いつき）', (rand) => {
    const a = int(rand, 5, 8) * 10;
    const b = a + int(rand, 2, 8) * 10;
    const t = int(rand, 3, 15);
    return {
      prompt: `弟が分速${a}mで家を出た${t}分後に、兄が分速${b}mで同じ道を追いかけた。兄が弟に追いつくまでの時間（分）`,
      correct: div(mul(n(a), n(t)), sub(n(b), n(a))),
      wrongs: [div(mul(n(a), n(t)), add(n(a), n(b))), div(mul(n(b), n(t)), sub(n(b), n(a))), div(mul(n(t), sub(n(b), n(a))), n(a))],
      explanation: `兄が出発した時点の差は ${a}×${t} m。1分ごとに ${b}−${a} m ずつ縮む。差 ÷ 速さの差`,
    };
  }),

  template('river', '速度算（流水算）', (rand) => {
    const v = int(rand, 8, 15);
    const w = int(rand, 1, 4);
    const d = int(rand, 2, 12) * 6;
    return {
      prompt: `静水時の速さが時速${v}kmの船で、流れの速さが時速${w}kmの川を${d}km往復した。かかった時間（時間）`,
      correct: add(div(n(d), add(n(v), n(w))), div(n(d), sub(n(v), n(w)))),
      wrongs: [div(mul(n(d), n(2)), n(v)), mul(div(n(d), add(n(v), n(w))), n(2)), mul(div(n(d), sub(n(v), n(w))), n(2))],
      explanation: `下りは ${v}+${w}、上りは ${v}−${w} km/時。上りと下りを別々に計算して足す`,
    };
  }),

  template('train', '速度算（通過算）', (rand) => {
    const l = int(rand, 10, 30) * 10;
    const b = int(rand, 30, 150) * 10;
    const v = int(rand, 10, 30);
    if (b <= l) throw new Retry();
    return {
      prompt: `長さ${l}mの列車が秒速${v}mで、長さ${b}mの鉄橋を渡り始めてから渡り終えるまでの時間（秒）`,
      correct: div(add(n(l), n(b)), n(v)),
      wrongs: [div(n(b), n(v)), div(sub(n(b), n(l)), n(v)), div(n(l), n(v))],
      explanation: `先頭が橋に入ってから最後尾が橋を出るまでに進む距離は、鉄橋の長さ＋列車の長さ`,
    };
  }),

  template('work', '仕事算', (rand) => {
    const a = int(rand, 4, 20);
    const b = int(rand, 4, 30);
    if (a >= b) throw new Retry();
    return {
      prompt: `Aだけだと${a}日、Bだけだと${b}日かかる仕事を、2人で一緒にするときにかかる日数`,
      correct: div(n(1), add(frac(1, a), frac(1, b))),
      wrongs: [div(add(n(a), n(b)), n(2)), div(n(1), sub(frac(1, a), frac(1, b))), add(frac(1, a), frac(1, b))],
      explanation: `仕事全体を1とすると、1日の仕事量はAが ${m(frac(1, a))}、Bが ${m(frac(1, b))}。全体 ÷ 2人の1日の仕事量の和`,
    };
  }),

  template('tank', '仕事算（給水と排水）', (rand) => {
    const a = int(rand, 4, 15);
    const b = int(rand, 6, 30);
    if (a >= b) throw new Retry();
    return {
      prompt: `空の水槽を給水管Aだけで満水にするのに${a}分、満水の水槽を排水管Bだけで空にするのに${b}分かかる。空の水槽にAで給水しながらBで排水したとき、満水になるまでの時間（分）`,
      correct: div(n(1), sub(frac(1, a), frac(1, b))),
      wrongs: [div(n(1), add(frac(1, a), frac(1, b))), sub(n(b), n(a)), div(add(n(a), n(b)), n(2))],
      explanation: `1分あたり ${m(frac(1, a))} 入って ${m(frac(1, b))} 出ていく。全体 ÷ 給水量と排水量の差`,
    };
  }),

  template('mix', '濃度算', (rand) => {
    const x = int(rand, 2, 12);
    const y = int(rand, 2, 12);
    const a = int(rand, 1, 6) * 100;
    const b = int(rand, 1, 6) * 100;
    if (x === y) throw new Retry();
    return {
      prompt: `${x}%の食塩水${a}gと${y}%の食塩水${b}gを混ぜた。できた食塩水の濃度（%）`,
      correct: div(add(mul(n(a), n(x)), mul(n(b), n(y))), add(n(a), n(b))),
      wrongs: [
        div(add(n(x), n(y)), n(2)),
        div(add(mul(n(a), n(x)), mul(n(b), n(y))), n(100)),
        div(add(n(a * x), n(b * y)), mul(n(a), n(b))),
      ],
      explanation: `食塩の量どうしを足してから、食塩水全体の重さで割る。濃度どうしを平均するのは、重さが同じときだけ`,
    };
  }),

  template('at-least-one', '確率（少なくとも1回）', (rand) => {
    const k = int(rand, 2, 4);
    const face = int(rand, 1, 6);
    return {
      prompt: `サイコロを${k}回投げて、${face}の目が少なくとも1回出る確率`,
      correct: sub(n(1), pow(frac(5, 6), k)),
      wrongs: [frac(k, 6), pow(frac(1, 6), k), sub(n(1), pow(frac(1, 6), k))],
      explanation: `「少なくとも1回」は、1 −（1回も出ない確率）。1回も出ない確率は ${m(pow(frac(5, 6), k))}`,
    };
  }),

  template('same-color', '確率（同時に取り出す）', (rand) => {
    const r = int(rand, 2, 6);
    const w = int(rand, 2, 6);
    const t = r + w;
    return {
      prompt: `赤玉${r}個と白玉${w}個が入った袋から、同時に2個取り出す。2個が同じ色である確率`,
      correct: frac(add(comb(r, 2), comb(w, 2)), comb(t, 2)),
      wrongs: [
        add(pow(frac(r, t), 2), pow(frac(w, t), 2)),
        frac(comb(r, 2), comb(t, 2)),
        frac(mul(comb(r, 2), comb(w, 2)), comb(t, 2)),
      ],
      explanation: `「赤2個」と「白2個」は同時には起きないので、場合の数を足す。同時に取り出すので戻さない（2乗にはならない）`,
    };
  }),

  template('officers', '場合の数（役割を決める）', (rand) => {
    const k = int(rand, 5, 12);
    return {
      prompt: `${k}人の中から、委員長と副委員長を1人ずつ選ぶ方法の数`,
      correct: perm(k, 2),
      wrongs: [comb(k, 2), mul(n(k), n(2)), pow(n(k), 2)],
      explanation: `委員長と副委員長は役割が違うので、選ぶ順番で区別する順列`,
    };
  }),

  template('choose', '場合の数（組を選ぶ）', (rand) => {
    const k = int(rand, 6, 12);
    const r = int(rand, 2, 4);
    return {
      prompt: `${k}人の中から、${r}人の代表を選ぶ方法の数`,
      correct: comb(k, r),
      wrongs: [perm(k, r), mul(n(k), n(r)), fact(r)],
      explanation: `代表に役割の違いはないので、選ぶ順番を区別しない組み合わせ`,
    };
  }),

  template('circle', '場合の数（円順列）', (rand) => {
    const k = int(rand, 4, 8);
    return {
      prompt: `${k}人が円形のテーブルに等間隔に座る並び方の数（回転して同じになるものは同じとみなす）`,
      correct: fact(k - 1),
      wrongs: [fact(k), div(fact(k - 1), n(2)), mul(n(k), n(k - 1))],
      explanation: `1人を固定すると、残り${k - 1}人を一列に並べるのと同じ`,
    };
  }),

  template('sets', '集合', (rand) => {
    const total = int(rand, 10, 40) * 10;
    const both = int(rand, 2, 10) * 5;
    const a = both + int(rand, 2, 12) * 5;
    const b = both + int(rand, 2, 12) * 5;
    if (a + b - both >= total) throw new Retry();
    return {
      prompt: `${total}人に調査した。Aを持っている人は${a}人、Bを持っている人は${b}人、両方持っている人は${both}人。どちらも持っていない人数`,
      correct: sub(n(total), sub(add(n(a), n(b)), n(both))),
      wrongs: [sub(n(total), add(n(a), n(b))), sub(n(total), add(add(n(a), n(b)), n(both))), sub(add(n(a), n(b)), n(both))],
      explanation: `AかBの少なくとも一方を持つ人は ${a}+${b}−${both}（両方の人を2回数えないよう引く）。全体からそれを引く`,
    };
  }),

  template('group', '料金の割引', (rand) => {
    const p = int(rand, 5, 20) * 100;
    const k = int(rand, 5, 20);
    const d = int(rand, 1, 4);
    const total = k + int(rand, 3, 20);
    return {
      prompt: `入館料は1人${p}円で、${k}人を超えた分は1人あたり${d}割引きになる。${total}人で入館したときの合計`,
      correct: add(mul(n(p), n(k)), mul(mul(n(p), n(1 - rate(d))), n(total - k))),
      wrongs: [
        mul(mul(n(p), n(1 - rate(d))), n(total)),
        add(mul(n(p), n(k)), mul(mul(n(p), n(rate(d))), n(total - k))),
        sub(mul(n(p), n(total)), mul(n(p), n(1 - rate(d)))),
      ],
      explanation: `定価の人（${k}人）と割引きの人（${total}−${k}人）に分けて計算する。${d}割引きは ×${fmt(1 - rate(d))}`,
    };
  }),
];
