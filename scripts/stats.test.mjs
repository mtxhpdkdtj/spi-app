import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { REVIEW_SIZE, isIdiomMeaning, pickDailyReview, pickJukugo, pickQuestions, summarizeJukugo } from '../src/lib/stats.ts';

const QUESTIONS = JSON.parse(readFileSync(new URL('../src/data/questions.json', import.meta.url), 'utf8'));
const meaning = QUESTIONS.filter(isIdiomMeaning);
const structure = QUESTIONS.filter((q) => q.category === '熟語' && !isIdiomMeaning(q));

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-12-23T12:00:00Z');
const rec = (correct, daysAgo) => ({
  attempts: 1,
  correctCount: correct ? 1 : 0,
  totalTimeSec: 10,
  lastAnsweredAt: new Date(NOW - daysAgo * DAY).toISOString(),
  lastCorrect: correct,
  missReasons: { knowledge: 0, careless: 0 },
});

test('熟語の意味の問題は277問で、成り立ちの問題は52問', () => {
  assert.equal(meaning.length, 277);
  assert.ok(meaning.every((q) => q.category === '熟語' && q.subCategory === '語句・熟語の意味'));
  assert.equal(structure.length, 52);
  assert.ok(structure.every((q) => q.subCategory === '熟語の構成'));
});

test('熟語の成り立ちモードは成り立ちの問題だけを出す', () => {
  for (let i = 0; i < 20; i++) {
    const set = pickJukugo(QUESTIONS, {});
    assert.equal(set.length, 10);
    assert.ok(set.every((q) => q.subCategory === '熟語の構成'), set.map((q) => q.id).join());
  }
  // 意味の問題を解いた記録があっても、成り立ちの集計には入れない
  const history = { [meaning[0].id]: rec(true, 1), [structure[0].id]: rec(false, 1) };
  assert.deepEqual(summarizeJukugo(QUESTIONS, history), { total: 52, answered: 1, accuracy: 0 });
});

test('「言語」のランダム出題に意味の問題を出さない', () => {
  for (let i = 0; i < 50; i++) {
    const set = pickQuestions(QUESTIONS, 'verbal', {});
    assert.ok(set.every((q) => q.section === 'verbal' && !isIdiomMeaning(q)));
  }
});

test('今日の復習に意味の問題を出さない（間違えた記録があっても）', () => {
  const history = {};
  for (const q of meaning.slice(0, 30)) history[q.id] = rec(false, 5);
  const other = QUESTIONS.find((q) => q.section === 'non-verbal');
  history[other.id] = rec(false, 5);
  const set = pickDailyReview(QUESTIONS, history, NOW);
  assert.equal(set.length, REVIEW_SIZE);
  assert.ok(set.every((q) => !isIdiomMeaning(q)));
  assert.equal(set[0].id, other.id);
  for (let i = 0; i < 30; i++) assert.ok(pickDailyReview(QUESTIONS, {}, NOW).every((q) => !isIdiomMeaning(q)));
});

test('「苦手問題のみ」には、間違えた意味の問題も残す', () => {
  const history = { [meaning[0].id]: rec(false, 1) };
  assert.deepEqual(pickQuestions(QUESTIONS, 'weak', history).map((q) => q.id), [meaning[0].id]);
});
