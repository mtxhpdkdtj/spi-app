import { useMemo, useState } from 'react';
import type { Difficulty, History, ListFilter, Question, SortKey, StatusFilter } from '../types';
import {
  DEFAULT_FILTER,
  SECTION_LABEL,
  TARGET_TIME_SEC,
  filterQuestions,
  formatPercent,
  formatSecShort,
  getStats,
  isSlow,
  questionPreview,
  stars,
  summarizeByCategory,
  type CategorySummary,
} from '../lib/stats';

interface Props {
  questions: Question[];
  history: History;
  filter: ListFilter;
  onFilterChange: (f: ListFilter) => void;
  onOpen: (id: string) => void;
  onStart: (ids: string[]) => void;
}

const STATUS_OPTIONS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: 'すべて' },
  { id: 'unanswered', label: '未回答' },
  { id: 'weak', label: '苦手' },
  { id: 'slow', label: '⏱ 時間注意' },
];
const DIFFICULTY_OPTIONS: { id: Difficulty | 'all'; label: string }[] = [
  { id: 'all', label: 'すべて' },
  { id: 1, label: '★1' },
  { id: 2, label: '★2' },
  { id: 3, label: '★3' },
];
const SORT_OPTIONS: { id: SortKey; label: string }[] = [
  { id: 'id', label: '問題ID順' },
  { id: 'accuracy', label: '正答率が低い順' },
  { id: 'time', label: '平均時間が長い順' },
  { id: 'last', label: '最終回答が古い順' },
];
const SUMMARY_COLLAPSED = 5;

export default function QuestionList({ questions, history, filter, onFilterChange, onOpen, onStart }: Props) {
  const [showAllCategories, setShowAllCategories] = useState(false);
  const categories = useMemo(() => summarizeByCategory(questions, history), [questions, history]);
  const filtered = useMemo(() => filterQuestions(questions, history, filter), [questions, history, filter]);

  const answeredCats = categories.filter((c) => c.attempts > 0);
  const unansweredCats = categories.filter((c) => c.attempts === 0);
  const visibleAnswered = showAllCategories ? answeredCats : answeredCats.slice(0, SUMMARY_COLLAPSED);
  const hiddenCount = answeredCats.length - visibleAnswered.length + (showAllCategories ? 0 : unansweredCats.length);

  const set = (patch: Partial<ListFilter>) => onFilterChange({ ...filter, ...patch });
  const toggleCategory = (c: string) => set({ category: filter.category === c ? 'all' : c });
  const isFiltered =
    filter.status !== 'all' || filter.difficulty !== 'all' || filter.category !== 'all';

  return (
    <div className="min-h-full pb-[calc(env(safe-area-inset-bottom)+150px)]">
      <header className="px-4 pb-3 pt-6">
        <p className="text-sm font-semibold text-blue-600">傾向分析</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">問題一覧</h1>
      </header>

      {/* 1. 単元別・弱点サマリー */}
      <section className="mx-4 mb-5 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
        <div className="flex items-baseline justify-between px-4 pb-1 pt-3">
          <h2 className="text-sm font-bold text-slate-700">単元別 弱点サマリー</h2>
          <span className="text-[11px] text-slate-400">正答率が低い順・タップで絞り込み</span>
        </div>
        {answeredCats.length === 0 && (
          <p className="px-4 py-3 text-sm text-slate-500">まだ回答がありません。演習するとここに苦手な単元が表示されます。</p>
        )}
        <ul className="divide-y divide-slate-100">
          {visibleAnswered.map((c) => (
            <CategoryRow
              key={c.category}
              c={c}
              selected={filter.category === c.category}
              onClick={() => toggleCategory(c.category)}
            />
          ))}
        </ul>
        {showAllCategories && unansweredCats.length > 0 && (
          <div className="border-t border-slate-100 px-4 pb-3 pt-2">
            <p className="mb-2 text-[11px] font-semibold text-slate-400">未回答の単元</p>
            <div className="flex flex-wrap gap-1.5">
              {unansweredCats.map((c) => (
                <button
                  key={c.category}
                  type="button"
                  onClick={() => toggleCategory(c.category)}
                  className={`rounded-full px-2.5 py-1 text-xs ${
                    filter.category === c.category
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-600 active:bg-slate-200'
                  }`}
                >
                  {c.category}（{c.questionCount}）
                </button>
              ))}
            </div>
          </div>
        )}
        {(hiddenCount > 0 || showAllCategories) && (
          <button
            type="button"
            onClick={() => setShowAllCategories((v) => !v)}
            className="h-11 w-full border-t border-slate-100 text-sm font-medium text-blue-600 active:bg-blue-50"
          >
            {showAllCategories ? '閉じる' : `すべての単元を表示（あと${hiddenCount}件）`}
          </button>
        )}
      </section>

      {/* 2. フィルタ＆ソート */}
      <section className="mb-4 flex flex-col gap-2.5 px-4">
        <ChipRow label="状態">
          {STATUS_OPTIONS.map((o) => (
            <Chip key={o.id} active={filter.status === o.id} onClick={() => set({ status: o.id })}>
              {o.label}
            </Chip>
          ))}
        </ChipRow>
        <ChipRow label="難易度">
          {DIFFICULTY_OPTIONS.map((o) => (
            <Chip key={o.id} active={filter.difficulty === o.id} onClick={() => set({ difficulty: o.id })}>
              {o.label}
            </Chip>
          ))}
        </ChipRow>
        <ChipRow label="単元" scroll>
          <Chip active={filter.category === 'all'} onClick={() => set({ category: 'all' })}>
            すべて
          </Chip>
          {(['verbal', 'non-verbal'] as const).flatMap((sec) =>
            uniqueCategories(questions, sec).map((cat) => (
              <Chip key={cat} active={filter.category === cat} onClick={() => toggleCategory(cat)} section={sec}>
                {cat}
              </Chip>
            )),
          )}
        </ChipRow>
        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-sm text-slate-600">
            <span className="font-bold tabular-nums text-slate-900">{filtered.length}</span> / {questions.length}問
            {isFiltered && (
              <button
                type="button"
                onClick={() => onFilterChange({ ...DEFAULT_FILTER, sort: filter.sort })}
                className="ml-2 text-xs text-blue-600 underline-offset-2 active:underline"
              >
                条件をクリア
              </button>
            )}
          </span>
          <select
            value={filter.sort}
            onChange={(e) => set({ sort: e.target.value as SortKey })}
            aria-label="並び順"
            className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-700"
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* 3. 全問題リスト */}
      <ul className="flex flex-col gap-2 px-4">
        {filtered.map((q) => (
          <QuestionRow key={q.id} q={q} history={history} onClick={() => onOpen(q.id)} />
        ))}
        {filtered.length === 0 && (
          <li className="rounded-xl bg-white px-4 py-8 text-center text-sm text-slate-500 ring-1 ring-slate-200">
            条件に合う問題がありません
          </li>
        )}
      </ul>

      {/* 絞り込んだ問題で演習開始（タブバーの上に固定） */}
      <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+56px)] z-10 px-4 pb-2 pt-2">
        <div className="mx-auto max-w-xl">
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => onStart(filtered.map((q) => q.id))}
            className="h-12 w-full rounded-2xl bg-blue-600 text-base font-bold text-white shadow-lg active:bg-blue-700 disabled:bg-slate-300 disabled:shadow-none"
          >
            {isFiltered ? '絞り込んだ' : '全'} {filtered.length}問で演習開始
          </button>
        </div>
      </div>
    </div>
  );
}

function uniqueCategories(questions: Question[], section: Question['section']): string[] {
  return [...new Set(questions.filter((q) => q.section === section).map((q) => q.category))];
}

function CategoryRow({ c, selected, onClick }: { c: CategorySummary; selected: boolean; onClick: () => void }) {
  const pct = c.accuracy === null ? 0 : Math.round(c.accuracy * 100);
  const barColor = pct < 50 ? 'bg-rose-500' : pct < 75 ? 'bg-amber-400' : 'bg-emerald-500';
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        aria-pressed={selected}
        className={`flex w-full items-center gap-3 px-4 py-2.5 text-left ${selected ? 'bg-blue-50' : 'active:bg-slate-50'}`}
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <SectionDot section={c.section} />
            <span className={`truncate text-sm font-semibold ${selected ? 'text-blue-700' : 'text-slate-800'}`}>
              {c.category}
            </span>
          </span>
          <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-slate-100">
            <span className={`block h-full ${barColor}`} style={{ width: `${pct}%` }} />
          </span>
        </span>
        <span className="w-11 text-right text-base font-bold tabular-nums text-slate-900">{formatPercent(c.accuracy)}</span>
        <span className="w-14 text-right text-[11px] leading-tight tabular-nums text-slate-500">
          {c.correctCount}/{c.attempts}
          <br />
          <span className={c.slow ? 'font-semibold text-rose-600' : ''}>
            {c.slow && '⏱'}
            {formatSecShort(c.avgTimeSec)}
          </span>
        </span>
      </button>
    </li>
  );
}

function QuestionRow({ q, history, onClick }: { q: Question; history: History; onClick: () => void }) {
  const s = getStats(history, q.id);
  const slow = isSlow(history, q);
  const answered = s.attempts > 0;
  const weak = s.accuracy !== null && s.accuracy < 0.5;
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="flex w-full items-center gap-3 rounded-xl bg-white px-3 py-2.5 text-left ring-1 ring-slate-200 active:bg-slate-50"
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-[11px]">
            <span className="font-mono text-slate-400">{q.id}</span>
            <span
              className={`truncate rounded px-1.5 py-px font-semibold ${
                q.section === 'verbal' ? 'bg-blue-50 text-blue-700' : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {q.category}
            </span>
            <span className="shrink-0 font-semibold text-amber-500">{stars(q.difficulty)}</span>
          </span>
          <span className="mt-0.5 block truncate text-sm text-slate-800">{questionPreview(q)}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-0.5">
          <span
            className={`rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums ${
              !answered ? 'bg-slate-100 text-slate-400' : weak ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-700'
            }`}
          >
            {answered ? `${s.correctCount}/${s.attempts}回` : '未'}
          </span>
          {answered && (
            <span
              className={`text-[11px] tabular-nums ${slow ? 'font-semibold text-rose-600' : 'text-slate-500'}`}
              title={slow ? `目安${TARGET_TIME_SEC[q.section]}秒を超過` : undefined}
            >
              {slow && '⏱ '}
              {formatSecShort(s.avgTimeSec)}
            </span>
          )}
        </span>
      </button>
    </li>
  );
}

function ChipRow({ label, children, scroll }: { label: string; children: React.ReactNode; scroll?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-10 shrink-0 text-[11px] font-semibold text-slate-400">{label}</span>
      <div
        className={`flex gap-1.5 ${scroll ? '-mr-4 overflow-x-auto pr-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden' : 'flex-wrap'}`}
      >
        {children}
      </div>
    </div>
  );
}

function Chip({
  active,
  onClick,
  children,
  section,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  section?: Question['section'];
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 text-xs font-semibold transition ${
        active ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 active:bg-slate-100'
      }`}
    >
      {section && <SectionDot section={section} />}
      {children}
    </button>
  );
}

function SectionDot({ section }: { section: Question['section'] }) {
  return (
    <span
      aria-label={SECTION_LABEL[section]}
      className={`inline-block h-2 w-2 shrink-0 rounded-full ${section === 'verbal' ? 'bg-blue-500' : 'bg-emerald-500'}`}
    />
  );
}
