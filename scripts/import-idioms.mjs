// src/data/idioms.json（語句・熟語の意味リスト）を 5 択問題に変換して
// src/data/questions.json の「熟語」カテゴリに取り込む。
//
//   node scripts/import-idioms.mjs [idioms.json のパス]
//
// - 何度実行しても同じ結果になる（乱数はシード固定）。既存の jukugo_* 問題は置き換える
// - ID は idiom-001 → jukugo_001 のように元データの番号を引き継ぐ（解答履歴を保つため）
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const srcPath = resolve(process.argv[2] ?? resolve(root, 'src/data/idioms.json'));
const questionsPath = resolve(root, 'src/data/questions.json');

const ID_PREFIX = 'jukugo_';
const CATEGORY = '熟語';
const SUB_CATEGORY = '語句・熟語の意味';
const OPTION_COUNT = 5;

// --- シード付き乱数 (mulberry32) -------------------------------------------
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(str) {
  let h = 2166136261;
  for (const ch of str) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return h >>> 0;
}
function shuffle(arr, rand) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// --- 例文の整形 -------------------------------------------------------------
// "［　］の精神⇔墨守" → { sentence: "進取の精神", antonym: "墨守" }
// "兄に［　］する＝匹敵" → { sentence: "兄に比肩する", synonym: "匹敵" }
function parseExample(item) {
  if (!item.example) return {};
  let text = item.example;
  let synonym;
  let antonym;
  const syn = text.match(/＝(.+)$/);
  if (syn) {
    synonym = syn[1].trim();
    text = text.slice(0, syn.index);
  }
  const ant = text.match(/⇔(.+)$/);
  if (ant) {
    antonym = ant[1].trim();
    text = text.slice(0, ant.index);
  }
  return { sentence: text.replace('［　］', item.word).trim(), synonym, antonym };
}

// 誤答候補は「表記の種類（ひらがな語 / 漢字を含む語）」と文字数が近いものを優先する
const isKana = (w) => /^[぀-ゟ゠-ヿー]+$/.test(w);
function pickDistractors(item, all, rand) {
  const others = all.filter((x) => x.id !== item.id);
  const sameScript = others.filter((x) => isKana(x.word) === isKana(item.word));
  const score = (x) =>
    Math.abs([...x.word].length - [...item.word].length) * 2 + Math.abs(x.difficulty - item.difficulty);
  // 近い順に並べた上位から無作為に選ぶ（毎回同じ紛らわしさに偏らないように）
  const ranked = shuffle(sameScript.length >= OPTION_COUNT - 1 ? sameScript : others, rand).sort(
    (a, b) => score(a) - score(b),
  );
  const top = ranked.slice(0, Math.max(12, OPTION_COUNT - 1));
  return shuffle(top, rand).slice(0, OPTION_COUNT - 1);
}

function toQuestion(item, all) {
  const num = item.id.replace(/^idiom-/, '');
  const rand = rng(hash(item.id));
  const distractors = pickDistractors(item, all, rand);
  const choices = shuffle([item, ...distractors], rand);
  const ex = parseExample(item);

  const lines = [`「${item.word}（${item.reading}）」：${item.meaning}`];
  if (ex.sentence) lines.push(`例：${ex.sentence}`);
  if (ex.synonym) lines.push(`類義語：${ex.synonym}`);
  if (ex.antonym) lines.push(`対義語：${ex.antonym}`);
  const others = distractors.map((d) => `・${d.word}（${d.reading}）→ ${d.meaning}`);

  return {
    id: `${ID_PREFIX}${num}`,
    section: 'verbal',
    category: CATEGORY,
    subCategory: SUB_CATEGORY,
    difficulty: item.difficulty,
    question: `次の意味に最も合致する語句を選びなさい。\n\n「${item.meaning}」`,
    options: choices.map((c) => c.word),
    answerIndex: choices.indexOf(item),
    targetTimeSec: 15,
    explanation: `${lines.join('\n')}\n\n${others.join('\n')}`,
  };
}

// 「（※…要確認）」は元データ作成時のメモなので、問題には出さない
const idioms = JSON.parse(readFileSync(srcPath, 'utf8')).map((item) => ({
  ...item,
  meaning: item.meaning.replace(/（※[^）]*）/g, ''),
}));
const generated = idioms.map((item) => toQuestion(item, idioms));

// 既存の問題は手書きの書式のまま残し、生成した問題を末尾に追記する。
// 前回生成した jukugo_* は常に末尾にあるので、そこから先を作り直す
const text = readFileSync(questionsPath, 'utf8').replace(/\r\n/g, '\n');
const marker = text.search(new RegExp(`\\{\\n\\s*"id": "${ID_PREFIX}`));
const head = (marker >= 0 ? text.slice(0, marker) : text.slice(0, text.lastIndexOf(']'))).replace(/[\s,]+$/, '');
const body = generated
  .map((q) =>
    JSON.stringify(q, null, 2)
      .replace(/"options": \[\n([\s\S]*?)\n\s*\]/, (_, o) => `"options": [${o.split('\n').map((s) => s.trim()).join(' ')}]`)
      .replace(/^/gm, '  '),
  )
  .join(',\n');
const out = `${head},\n${body}\n]\n`;

const existingCount = JSON.parse(head + '\n]').length;
if (JSON.parse(out).length !== existingCount + generated.length) throw new Error('出力件数が合いません');
writeFileSync(questionsPath, out);
console.log(`${generated.length} 問を取り込みました（合計 ${existingCount + generated.length} 問）`);
