import type { AnswerResult, Question } from '../types';
import { SECTION_LABEL, formatPercent, formatSec } from '../lib/stats';

interface Props {
  results: AnswerResult[];
  questions: Question[];
  backLabel: string;
  onHome: () => void;
  onRetry: () => void;
}

export default function Result({ results, questions, backLabel, onHome, onRetry }: Props) {
  const total = results.length;
  const correct = results.filter((r) => r.correct).length;
  const accuracy = total > 0 ? correct / total : null;
  const avg = total > 0 ? results.reduce((s, r) => s + r.timeSec, 0) / total : null;
  const byId = new Map(questions.map((q) => [q.id, q]));

  return (
    <div className="flex min-h-full flex-col px-4 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-8">
      <h1 className="mb-6 text-center text-2xl font-bold text-slate-900">結果</h1>

      <section className="mb-6 rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200">
        <div className="text-sm text-slate-500">正答数</div>
        <div className="text-5xl font-bold tabular-nums text-slate-900">
          {correct}
          <span className="text-2xl text-slate-400"> / {total}</span>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-100 pt-4">
          <div>
            <div className="text-xs text-slate-500">正答率</div>
            <div className="text-2xl font-bold tabular-nums">{formatPercent(accuracy)}</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">平均解答時間</div>
            <div className="text-2xl font-bold tabular-nums">{formatSec(avg)}</div>
          </div>
        </div>
      </section>

      <section className="mb-8">
        <h2 className="mb-2 text-sm font-semibold text-slate-500">内訳</h2>
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl bg-white ring-1 ring-slate-200">
          {results.map((r, i) => {
            const q = byId.get(r.questionId);
            const slow = q && r.timeSec > q.targetTimeSec;
            return (
              <li key={i} className="flex items-center gap-3 px-4 py-3 text-sm">
                <span className={`text-lg font-bold ${r.correct ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {r.correct ? '○' : '×'}
                </span>
                <span className="flex-1 truncate text-slate-700">
                  {i + 1}. {q ? `${SECTION_LABEL[q.section]} / ${q.category}` : r.questionId}
                </span>
                <span className={`tabular-nums ${slow ? 'text-rose-600' : 'text-slate-500'}`}>
                  {r.timeSec.toFixed(1)}秒
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="mt-auto flex flex-col gap-3">
        <button
          type="button"
          onClick={onHome}
          className="h-14 w-full rounded-2xl bg-blue-600 text-lg font-bold text-white shadow-sm active:bg-blue-700"
        >
          {backLabel}
        </button>
        <button
          type="button"
          onClick={onRetry}
          className="h-12 w-full rounded-2xl text-base font-semibold text-blue-600 active:bg-blue-50"
        >
          同じ条件でもう一度
        </button>
      </div>
    </div>
  );
}
