import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  MAX_INTERVAL_DAYS,
  SESSION_SIZE,
  buildSession,
  emptyMemory,
  gradeCard,
  planToday,
  promptKind,
  recallChance,
  sanitizeMemory,
  studyDay,
  summarizeMemory,
} from '../src/lib/memory.ts';

const DAY = 20000;
const idiom = (n, over = {}) => ({
  id: `idiom-${n}`,
  questionId: `jukugo_${n}`,
  difficulty: 1,
  cloze: '［　］な人',
  ...over,
});
const interval = (c) => c.due - c.last;

test('日付は午前4時に切り替わる', () => {
  const at = (d, h, m = 0) => studyDay(new Date(2026, 11, d, h, m));
  assert.equal(at(21, 3, 59), at(20, 12));
  assert.equal(at(21, 4), at(20, 12) + 1);
  assert.equal(studyDay(new Date(2027, 0, 1, 12)), at(31, 12) + 1);
});

test('評価が高いほど間隔が長く、忘れた語は翌日に出る', () => {
  const first = [1, 2, 3, 4].map((g) => interval(gradeCard(undefined, g, DAY)));
  assert.deepEqual(first, [1, 1, 2, 8]);
  const old = { ...gradeCard(undefined, 3, DAY), stability: 40 };
  assert.equal(interval(gradeCard(old, 1, DAY + 30)), 1);
});

test('思い出せるたびに間隔が伸び、上限で止まる', () => {
  let c = gradeCard(undefined, 3, DAY);
  const seen = [interval(c)];
  for (let i = 0; i < 5; i++) seen.push(interval((c = gradeCard(c, 3, c.due))));
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i] >= seen[i - 1], seen.join());
  assert.ok(seen[1] > seen[0]);
  assert.equal(seen.at(-1), MAX_INTERVAL_DAYS);
});

test('思い出せる見込みは日数とともに下がり、復習日の頃に約90%になる', () => {
  const c = gradeCard(gradeCard(undefined, 3, DAY), 3, DAY + 2);
  assert.equal(recallChance(c, c.last), 1);
  assert.ok(Math.abs(recallChance(c, c.due) - 0.9) < 0.02);
  assert.ok(recallChance(c, c.due + 20) < recallChance(c, c.due));
});

test('忘れた回数と初回の日付を引き継ぐ', () => {
  const a = gradeCard(undefined, 1, DAY);
  assert.equal(a.lapses, 0);
  const b = gradeCard(a, 1, DAY + 1);
  assert.deepEqual([b.lapses, b.reps, b.first], [1, 2, DAY]);
});

test('問い方は復習ごとに変わる。例文が無い語は穴埋めにしない', () => {
  const kinds = (i) => [0, 1, 2, 3].map((reps) => promptKind(i, reps ? { reps } : undefined));
  assert.deepEqual(kinds(idiom(1)), ['meaning', 'word', 'cloze', 'meaning']);
  assert.deepEqual(kinds(idiom(1, { cloze: null })), ['meaning', 'word', 'meaning', 'word']);
});

test('復習は忘れかけの語から、新しい語は間違えた語と易しい語から上限まで', () => {
  const list = Array.from({ length: 40 }, (_, n) => idiom(n, { difficulty: n < 5 ? 3 : 1 }));
  const base = gradeCard(undefined, 3, DAY - 10);
  const store = {
    newPerDay: 5,
    cards: {
      'idiom-10': { ...base, stability: 9, due: DAY },
      'idiom-11': { ...base, stability: 2, due: DAY - 8 },
      'idiom-12': { ...base, due: DAY + 1 },
      'idiom-13': { ...base, first: DAY, due: DAY + 1 },
    },
  };
  const history = { jukugo_3: { attempts: 2, correctCount: 1 }, jukugo_4: { attempts: 1, correctCount: 1 } };
  const plan = planToday(list, store, history, DAY);
  assert.deepEqual(plan.due.map((i) => i.id), ['idiom-11', 'idiom-10']);
  assert.deepEqual(plan.fresh.map((i) => i.id), ['idiom-3', 'idiom-5', 'idiom-6', 'idiom-7']);
  assert.equal(planToday(list, store, history, DAY, 5).fresh.length, 5);
});

test('1セッションは復習を優先する', () => {
  const due = Array.from({ length: 18 }, (_, n) => idiom(n));
  const fresh = Array.from({ length: 10 }, (_, n) => idiom(n + 100));
  const s = buildSession({ due, fresh });
  assert.equal(s.length, SESSION_SIZE);
  assert.deepEqual(s.slice(0, 18), due);
});

test('集計と次の復習日', () => {
  const list = [idiom(1), idiom(2), idiom(3)];
  const c = gradeCard(undefined, 3, DAY);
  const cards = { 'idiom-1': c, 'idiom-2': { ...c, stability: 30 } };
  const s = summarizeMemory(list, { newPerDay: 10, cards }, DAY);
  assert.deepEqual([s.unseen, s.learning, s.mature, s.recall], [1, 1, 1, 1]);
  assert.deepEqual(s.next, { inDays: 2, count: 2 });
  assert.equal(summarizeMemory(list, emptyMemory(), DAY).recall, null);
});

test('保存データは往復しても変わらず、壊れたカードだけを捨てる', () => {
  const c = gradeCard(undefined, 3, DAY);
  const store = { newPerDay: 20, cards: { 'idiom-1': c } };
  assert.deepEqual(sanitizeMemory(JSON.parse(JSON.stringify(store))), store);
  assert.deepEqual(sanitizeMemory({ newPerDay: 999, cards: { a: c, b: { ...c, due: 'x' }, c: null } }), {
    newPerDay: 10,
    cards: { a: c },
  });
  for (const bad of [undefined, null, [], {}, { cards: [] }]) assert.equal(sanitizeMemory(bad), null);
});

test('クイズの問題に元データのメモが混ざっていない', () => {
  const text = readFileSync(new URL('../src/data/questions.json', import.meta.url), 'utf8');
  assert.ok(!text.includes('要確認'));
});
