import { useEffect, useRef, useState } from 'react';
import type { DrillQuestion, DrillType } from '../types';
import { DRILL_TITLE } from '../lib/drills';
import { formatClock, formatSec } from '../lib/stats';
import MathText from './MathText';

interface Props {
  type: DrillType;
  questions: DrillQuestion[];
  onAnswer: (q: DrillQuestion, correct: boolean, timeSec: number) => void;
  onRetry: () => void;
  onHome: () => void;
}

interface Result {
  q: DrillQuestion;
  correct: boolean;
  timeSec: number;
}

const LABELS = ['A', 'B', 'C', 'D'];

/** 暗算ドリル・立式ドリルの出題画面。1問ごとに時間を計り、すぐに解き方を見せる */
export default function Drill({ type, questions, onAnswer, onRetry, onHome }: Props) {
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [results, setResults] = useState<Result[]>([]);
  const startRef = useRef(Date.now());

  const q = questions[index];
  const answered = selected !== null;
  const finished = results.length === questions.length && index === questions.length;

  useEffect(() => {
    startRef.current = Date.now();
    setElapsed(0);
    setSelected(null);
    window.scrollTo({ top: 0 });
  }, [index]);

  // アプリがバックグラウンドにある間は時間に含めない
  useEffect(() => {
    if (answered || finished) return;
    let hiddenAt: number | null = null;
    const onVisibility = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt !== null) {
        startRef.current += Date.now() - hiddenAt;
        hiddenAt = null;
      }
    };
    const id = window.setInterval(() => setElapsed(Math.floor((Date.now() - startRef.current) / 1000)), 250);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [index, answered, finished]);

  if (finished) {
    return <DrillResult type={type} results={results} onRetry={onRetry} onHome={onHome} />;
  }

  const handleSelect = (i: number) => {
    if (answered) return;
    const timeSec = Math.round((Date.now() - startRef.current) / 100) / 10;
    const correct = i === q.answerIndex;
    setSelected(i);
    setElapsed(Math.floor(timeSec));
    setResults((rs) => [...rs, { q, correct, timeSec }]);
    onAnswer(q, correct, timeSec);
  };

  const handleHome = () => {
    if (results.length > 0 && !window.confirm('ドリルを中断してホームへ戻りますか？（解いた問題は記録されています）')) return;
    onHome();
  };

  const isCorrect = selected === q.answerIndex;
  const last = results[results.length - 1];

  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur pt-[env(safe-area-inset-top)]">
        <div className="flex h-14 items-center justify-between px-2">
          <button
            type="button"
            onClick={handleHome}
            className="flex h-11 items-center rounded-lg px-3 text-sm font-medium text-blue-600 active:bg-blue-50"
          >
            ‹ ホーム
          </button>
          <div className="text-sm font-semibold tabular-nums text-slate-700">
            {index + 1} / {questions.length}問
          </div>
          <div
            className={`min-w-[72px] px-3 text-right font-mono text-base font-semibold tabular-nums ${
              elapsed > q.targetSec ? 'text-rose-600' : 'text-slate-800'
            }`}
            aria-label="経過時間"
          >
            ⏱ {formatClock(elapsed)}
          </div>
        </div>
        <div className="h-1 bg-slate-100">
          <div
            className="h-1 bg-indigo-600 transition-all"
            style={{ width: `${((index + (answered ? 1 : 0)) / questions.length) * 100}%` }}
          />
        </div>
      </header>

      <main className="flex-1 px-4 pb-32 pt-4">
        <div className="mb-3 flex items-center gap-2 text-xs">
          <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 font-semibold text-indigo-800">{q.kindLabel}</span>
          <span className="text-slate-500">目標 {q.targetSec}秒</span>
        </div>
        <MathText text={q.prompt} className="mb-5 text-[17px] leading-relaxed text-slate-900" />

        <div className="grid gap-2.5">
          {q.options.map((opt, i) => {
            let style = 'border-slate-200 bg-white active:bg-slate-50';
            let mark = '';
            if (answered) {
              if (i === q.answerIndex) {
                style = 'border-emerald-600 bg-emerald-50 text-emerald-950';
                mark = '○';
              } else if (i === selected) {
                style = 'border-rose-600 bg-rose-50 text-rose-950';
                mark = '×';
              } else {
                style = 'border-slate-200 bg-white opacity-50';
              }
            }
            return (
              <button
                key={i}
                type="button"
                disabled={answered}
                onClick={() => handleSelect(i)}
                className={`flex min-h-[56px] w-full items-center gap-3 rounded-xl border-2 px-4 py-2 text-left text-base ${style}`}
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-bold text-slate-600">
                  {LABELS[i]}
                </span>
                <MathText text={opt} className="min-w-0 flex-1 overflow-x-auto" />
                {mark && <span className="text-xl font-bold">{mark}</span>}
              </button>
            );
          })}
        </div>

        {answered && (
          <div aria-live="polite" className="mt-5 rounded-xl bg-white p-4 ring-1 ring-slate-200">
            <p className={`mb-2 font-bold ${isCorrect ? 'text-emerald-700' : 'text-rose-700'}`}>
              {isCorrect ? '正解' : '不正解'}
              <span className="ml-2 text-sm font-normal tabular-nums text-slate-500">
                {last.timeSec.toFixed(1)}秒 / 目標{q.targetSec}秒
              </span>
            </p>
            <MathText text={q.explanation} className="text-[15px] leading-relaxed text-slate-800" />
          </div>
        )}
      </main>

      {answered && (
        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white/95 px-4 pt-3 backdrop-blur pb-[calc(env(safe-area-inset-bottom)+12px)]">
          <div className="mx-auto max-w-xl">
            <button
              type="button"
              onClick={() => setIndex((i) => i + 1)}
              className="h-14 w-full rounded-2xl bg-indigo-600 text-lg font-bold text-white shadow-sm active:bg-indigo-700"
            >
              {index === questions.length - 1 ? '結果を見る' : '次の問題へ'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function DrillResult(props: { type: DrillType; results: Result[]; onRetry: () => void; onHome: () => void }) {
  const { results } = props;
  const correct = results.filter((r) => r.correct).length;
  const avg = results.reduce((s, r) => s + r.timeSec, 0) / results.length;
  const slow = results.filter((r) => r.correct && r.timeSec > r.q.targetSec).length;

  return (
    <div className="flex min-h-full flex-col px-4 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-8">
      <p className="text-sm font-semibold text-indigo-700">{DRILL_TITLE[props.type]}</p>
      <h1 className="text-2xl font-bold text-slate-900">
        {results.length}問中 {correct}問正解
      </h1>
      <p className="mt-1 text-slate-600">
        平均 {formatSec(avg)}
        {slow > 0 && `・正解したが目標時間を超えた問題 ${slow}問`}
      </p>

      <ul className="mt-6 divide-y divide-slate-100 rounded-xl bg-white ring-1 ring-slate-200">
        {results.map((r, i) => (
          <li key={i} className="flex items-center gap-3 px-4 py-3 text-sm">
            <span className={`text-lg font-bold ${r.correct ? 'text-emerald-700' : 'text-rose-600'}`}>
              {r.correct ? '○' : '×'}
            </span>
            <span className="flex-1 truncate text-slate-700">{r.q.kindLabel}</span>
            <span className={`tabular-nums ${r.timeSec > r.q.targetSec ? 'text-rose-600' : 'text-slate-500'}`}>
              {r.timeSec.toFixed(1)}秒
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-auto flex flex-col gap-3 pt-8">
        <button
          type="button"
          onClick={props.onRetry}
          className="h-14 w-full rounded-2xl bg-indigo-600 text-lg font-bold text-white shadow-sm active:bg-indigo-700"
        >
          もう1セット（新しい問題）
        </button>
        <button
          type="button"
          onClick={props.onHome}
          className="h-12 w-full rounded-2xl text-base font-semibold text-blue-600 active:bg-blue-50"
        >
          ホームへ戻る
        </button>
      </div>
    </div>
  );
}
