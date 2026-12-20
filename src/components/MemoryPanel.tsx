import type { MemoryStore } from '../types';
import { NEW_PER_DAY_OPTIONS, SESSION_SIZE, formatDays, type MemorySummary, type TodayPlan } from '../lib/memory';
import { formatPercent } from '../lib/stats';

interface Props {
  plan: TodayPlan;
  summary: MemorySummary;
  store: MemoryStore;
  onStart: (extraNew?: number) => void;
  onChange: (store: MemoryStore) => void;
}

/** ホームの「熟語の暗記」: 今日やる分と、覚え具合 */
export default function MemoryPanel({ plan, summary, store, onStart, onChange }: Props) {
  const due = plan.due.length;
  const fresh = plan.fresh.length;
  const todo = due + fresh;
  const canAddMore = todo === 0 && summary.unseen > 0;

  const status =
    todo > 0
      ? `今日は復習 ${due}語・新しい語 ${fresh}語${todo > SESSION_SIZE ? `（${SESSION_SIZE}語ずつ）` : ''}`
      : summary.next
        ? `今日の分は完了。次の復習は${formatDays(summary.next.inDays)}（${summary.next.count}語）`
        : '今日の分は完了';

  return (
    <section className="mb-6 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
      <h2 className="text-lg font-bold text-slate-900">熟語の暗記</h2>
      <p className="mt-0.5 text-sm text-slate-600">{status}</p>

      {(todo > 0 || canAddMore) && (
        <button
          type="button"
          onClick={() => onStart(canAddMore ? store.newPerDay : undefined)}
          className={`mt-4 h-14 w-full rounded-xl text-base font-bold ${
            canAddMore
              ? 'text-teal-800 ring-1 ring-teal-700 active:bg-teal-50'
              : 'bg-teal-700 text-white active:bg-teal-800'
          }`}
        >
          {canAddMore ? `新しい語をあと${Math.min(store.newPerDay, summary.unseen)}語覚える` : '暗記をはじめる'}
        </button>
      )}

      <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
        <div className="bg-teal-700" style={{ width: `${(summary.mature / summary.total) * 100}%` }} />
        <div className="bg-teal-400" style={{ width: `${(summary.learning / summary.total) * 100}%` }} />
      </div>
      <p className="mt-2 text-xs tabular-nums text-slate-600">
        定着 {summary.mature}・学習中 {summary.learning}・未学習 {summary.unseen}
      </p>
      {summary.recall !== null && (
        <p className="mt-1 text-xs tabular-nums text-slate-600">
          学習した語をいま思い出せる見込み {formatPercent(summary.recall)}
        </p>
      )}

      <div role="group" aria-label="1日に覚える新しい語の数" className="mt-4 flex items-center gap-2 text-xs text-slate-600">
        <span className="mr-auto">1日の新しい語</span>
        {NEW_PER_DAY_OPTIONS.map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={store.newPerDay === n}
            onClick={() => onChange({ ...store, newPerDay: n })}
            className={`h-10 min-w-[52px] rounded-lg font-semibold tabular-nums ${
              store.newPerDay === n
                ? 'bg-teal-100 text-teal-900'
                : 'text-slate-600 ring-1 ring-slate-200 active:bg-slate-100'
            }`}
          >
            {n}語
          </button>
        ))}
      </div>
    </section>
  );
}
