import { useEffect } from 'react';
import type { History, Question } from '../types';
import {
  SECTION_LABEL,
  TARGET_TIME_SEC,
  formatDate,
  formatPercent,
  formatSec,
  getStats,
  isSlow,
  stars,
} from '../lib/stats';
import MathText from './MathText';

interface Props {
  question: Question;
  history: History;
  onClose: () => void;
  onRetry: () => void;
}

const LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

/** 問題の詳細（問題文・選択肢・解説・成績・ミス原因内訳）を表示する全画面シート */
export default function QuestionDetail({ question: q, history, onClose, onRetry }: Props) {
  const s = getStats(history, q.id);
  const miss = history[q.id]?.missReasons ?? { knowledge: 0, careless: 0 };
  const wrong = s.attempts - s.correctCount;
  const unlabeled = Math.max(0, wrong - miss.knowledge - miss.careless);
  const slow = isSlow(history, q);

  // 背面の一覧がスクロールしないようにする
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-slate-50" role="dialog" aria-modal="true" aria-label="問題の詳細">
      <header className="border-b border-slate-200 bg-white pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-14 max-w-xl items-center justify-between px-2">
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 items-center rounded-lg px-3 text-sm font-medium text-blue-600 active:bg-blue-50"
          >
            ‹ 一覧
          </button>
          <span className="font-mono text-sm text-slate-500">{q.id}</span>
          <span className="w-16" />
        </div>
      </header>

      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-xl px-4 pb-32 pt-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                q.section === 'verbal' ? 'bg-blue-100 text-blue-700' : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              {SECTION_LABEL[q.section]} / {q.category}
            </span>
            <span className="text-xs font-semibold text-amber-500">{stars(q.difficulty)}</span>
            <span className="text-xs text-slate-400">目安 {TARGET_TIME_SEC[q.section]}秒</span>
          </div>

          {/* 成績 */}
          <section className="mb-4 grid grid-cols-3 gap-2 rounded-2xl bg-white p-3 text-center ring-1 ring-slate-200">
            <MiniStat label="正答" value={s.attempts > 0 ? `${s.correctCount}/${s.attempts}回` : '未回答'} />
            <MiniStat label="正答率" value={formatPercent(s.accuracy)} />
            <MiniStat label="平均時間" value={formatSec(s.avgTimeSec)} warn={slow} />
            <p className="col-span-3 text-[11px] text-slate-400">最終回答: {formatDate(s.lastAnsweredAt)}</p>
          </section>

          {/* ミス原因の内訳 */}
          {wrong > 0 && (
            <section className="mb-4 rounded-2xl bg-white p-3 ring-1 ring-slate-200">
              <h3 className="mb-2 text-xs font-bold text-slate-500">ミス原因の内訳（不正解 {wrong}回）</h3>
              <div className="flex gap-2 text-center text-xs">
                <MissBox label="📚 知識・解法不足" n={miss.knowledge} />
                <MissBox label="✏️ 計算・読み違い" n={miss.careless} />
                <MissBox label="未記録" n={unlabeled} muted />
              </div>
            </section>
          )}

          <MathText text={q.question} className="mb-4 text-[16px] leading-relaxed text-slate-900" />

          <ol className="mb-4 flex flex-col gap-2">
            {q.options.map((opt, i) => {
              const correct = i === q.answerIndex;
              return (
                <li
                  key={i}
                  className={`flex items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-[15px] ${
                    correct ? 'border-emerald-500 bg-emerald-50 text-emerald-900' : 'border-slate-200 bg-white'
                  }`}
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600">
                    {LABELS[i] ?? i + 1}
                  </span>
                  <MathText text={opt} className="flex-1" />
                  {correct && <span className="text-lg font-bold">○</span>}
                </li>
              );
            })}
          </ol>

          <div className="rounded-xl bg-white p-4 ring-1 ring-slate-200">
            <h3 className="mb-2 text-sm font-bold text-slate-500">解説</h3>
            <MathText text={q.explanation} className="text-[15px] leading-relaxed text-slate-800" />
          </div>
        </div>
      </main>

      <div className="border-t border-slate-200 bg-white/95 px-4 pt-3 backdrop-blur pb-[calc(env(safe-area-inset-bottom)+12px)]">
        <div className="mx-auto max-w-xl">
          <button
            type="button"
            onClick={onRetry}
            className="h-14 w-full rounded-2xl bg-blue-600 text-lg font-bold text-white shadow-sm active:bg-blue-700"
          >
            この問題に再挑戦
          </button>
        </div>
      </div>
    </div>
  );
}

function MiniStat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div>
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className={`text-base font-bold tabular-nums ${warn ? 'text-rose-600' : 'text-slate-900'}`}>
        {warn && '⏱'}
        {value}
      </div>
    </div>
  );
}

function MissBox({ label, n, muted }: { label: string; n: number; muted?: boolean }) {
  return (
    <div className={`flex-1 rounded-lg px-1 py-2 ${muted ? 'bg-slate-50 text-slate-400' : 'bg-rose-50 text-rose-700'}`}>
      <div className="text-lg font-bold tabular-nums">{n}</div>
      <div className="text-[10px] leading-tight">{label}</div>
    </div>
  );
}
