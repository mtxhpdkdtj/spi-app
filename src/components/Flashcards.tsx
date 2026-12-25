import { useState, type ReactNode } from 'react';
import type { Grade, MemoryCard, MemoryStore } from '../types';
import { formatDays, gradeCard, recallChance, type SrsItem } from '../lib/memory';
import { formatPercent } from '../lib/stats';

/** カード1枚の表と裏 */
export interface CardFace {
  /** 何を思い出すか（例: 「この語の意味は？」） */
  label: string;
  prompt: ReactNode;
  answer: ReactNode;
}

/** 暗記カードの種類ごとの見せ方 */
export interface Deck<T extends SrsItem> {
  /** 数え方（語・枚） */
  counter: string;
  /** 出題時点の記憶状態から、どの問い方で出すかを決める */
  face: (item: T, before: MemoryCard | undefined) => CardFace;
  /** 結果画面の「忘れていた」一覧の1行 */
  summary: (item: T) => { title: ReactNode; detail: ReactNode };
}

interface Props<T extends SrsItem> {
  items: T[];
  deck: Deck<T>;
  store: MemoryStore;
  today: number;
  onChange: (store: MemoryStore) => void;
  onHome: () => void;
  /** 戻り先のタブ名 */
  homeLabel?: string;
}

interface Item<T> {
  item: T;
  face: CardFace;
  /** 出題時点の記憶状態。初めてのカードは undefined */
  before: MemoryCard | undefined;
  /** このセッションで忘れたカードの再確認。復習日は最初の評価で決まっているので変えない */
  retry: boolean;
}

interface Session<T> {
  queue: Item<T>[];
  done: Item<T>[];
  forgotten: T[];
}

/** 忘れたカードを、何枚あとにもう一度出すか */
const RETRY_GAP = 4;

const FORGOT_STYLE = 'bg-rose-600 active:bg-rose-700';
const RECALLED_STYLE = 'bg-emerald-700 active:bg-emerald-800';

const GRADES: { grade: Grade; label: string; style: string }[] = [
  { grade: 1, label: '忘れた', style: FORGOT_STYLE },
  { grade: 2, label: 'あいまい', style: 'bg-amber-700 active:bg-amber-800' },
  { grade: 3, label: '思い出せた', style: RECALLED_STYLE },
  { grade: 4, label: '余裕', style: 'bg-blue-600 active:bg-blue-700' },
];

export default function Flashcards<T extends SrsItem>({
  items,
  deck,
  store,
  today,
  onChange,
  onHome,
  homeLabel = 'ホーム',
}: Props<T>) {
  const [session, setSession] = useState<Session<T>>(() => ({
    queue: items.map((item) => {
      const before = store.cards[item.id];
      return { item, face: deck.face(item, before), before, retry: false };
    }),
    done: [],
    forgotten: [],
  }));
  const [revealed, setRevealed] = useState(false);
  // 押し間違いを1回だけ取り消せるように、直前の状態を残す
  const [undo, setUndo] = useState<{ session: Session<T>; store: MemoryStore } | null>(null);

  const answer = (grade: Grade) => {
    const [current, ...rest] = session.queue;
    const { item, before, retry } = current;

    setUndo({ session, store });
    if (!retry) {
      onChange({ ...store, cards: { ...store.cards, [item.id]: gradeCard(before, grade, today) } });
    }
    if (grade === 1) {
      setSession({
        ...session,
        queue: [...rest.slice(0, RETRY_GAP), { ...current, retry: true }, ...rest.slice(RETRY_GAP)],
        forgotten: session.forgotten.includes(item) ? session.forgotten : [...session.forgotten, item],
      });
    } else {
      setSession({ ...session, queue: rest, done: [...session.done, current] });
    }
    setRevealed(false);
    window.scrollTo({ top: 0 });
  };

  const handleUndo = () => {
    if (!undo) return;
    setSession(undo.session);
    onChange(undo.store);
    setUndo(null);
    setRevealed(true);
  };

  const undoButton = (
    <button
      type="button"
      onClick={handleUndo}
      disabled={!undo}
      className="h-11 rounded-lg px-3 text-sm font-medium text-slate-600 active:bg-slate-100 disabled:invisible"
    >
      1つ戻す
    </button>
  );

  if (session.queue.length === 0) {
    return (
      <Summary
        session={session}
        deck={deck}
        store={store}
        today={today}
        undoButton={undoButton}
        onHome={onHome}
        homeLabel={homeLabel}
      />
    );
  }

  const { face, before, retry } = session.queue[0];
  const total = session.done.length + session.queue.length;

  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur pt-[env(safe-area-inset-top)]">
        <div className="flex h-14 items-center justify-between px-2">
          <button
            type="button"
            onClick={onHome}
            className="flex h-11 items-center rounded-lg px-3 text-sm font-medium text-blue-600 active:bg-blue-50"
          >
            ‹ {homeLabel}
          </button>
          <div className="text-sm font-semibold tabular-nums text-slate-700">
            {session.done.length} / {total}
            {deck.counter}
          </div>
          {undoButton}
        </div>
        <div className="h-1 bg-slate-100">
          <div
            className="h-1 bg-teal-600 transition-all"
            style={{ width: `${(session.done.length / total) * 100}%` }}
          />
        </div>
      </header>

      <main className="flex-1 px-4 pb-44 pt-6">
        <p className="mb-4 text-xs text-slate-500">
          {retry
            ? 'さっき忘れたものをもう一度'
            : before
              ? `${today - before.last}日ぶりの復習・思い出せる見込み ${formatPercent(recallChance(before, today))}`
              : 'はじめて'}
        </p>
        <h1 className="mb-3 text-sm font-semibold text-teal-700">{face.label}</h1>
        {face.prompt}

        {revealed && (
          <section aria-live="polite" className="mt-8 border-t border-slate-200 pt-6">
            {face.answer}
          </section>
        )}
      </main>

      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white/95 px-4 pt-3 backdrop-blur pb-[calc(env(safe-area-inset-bottom)+12px)]">
        <div className="mx-auto max-w-xl">
          {!revealed && (
            <button
              type="button"
              onClick={() => setRevealed(true)}
              className="h-14 w-full rounded-2xl bg-teal-700 text-lg font-bold text-white shadow-sm active:bg-teal-800"
            >
              思い出してから答えを見る
            </button>
          )}
          {revealed && retry && (
            <div className="grid grid-cols-2 gap-2">
              <GradeButton label="まだ" sub="あとでもう一度" style={FORGOT_STYLE} onClick={() => answer(1)} />
              <GradeButton label="思い出せた" sub="明日また確認" style={RECALLED_STYLE} onClick={() => answer(3)} />
            </div>
          )}
          {revealed && !retry && (
            <>
              <p className="mb-2 text-center text-xs text-slate-500">答えを見る前に、どのくらい思い出せましたか？</p>
              <div className="grid grid-cols-4 gap-2">
                {GRADES.map((g) => (
                  <GradeButton
                    key={g.grade}
                    label={g.label}
                    sub={formatDays(gradeCard(before, g.grade, today).due - today)}
                    style={g.style}
                    onClick={() => answer(g.grade)}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function GradeButton(props: { label: string; sub: string; style: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      className={`flex h-16 flex-col items-center justify-center rounded-xl text-white ${props.style}`}
    >
      <span className="whitespace-nowrap text-sm font-bold">{props.label}</span>
      <span className="text-xs tabular-nums">{props.sub}</span>
    </button>
  );
}

function Summary<T extends SrsItem>(props: {
  session: Session<T>;
  deck: Deck<T>;
  store: MemoryStore;
  today: number;
  undoButton: ReactNode;
  onHome: () => void;
  homeLabel: string;
}) {
  const { session, deck, store, today } = props;
  const c = deck.counter;
  // 次の復習日ごとの枚数
  const schedule = new Map<number, number>();
  for (const { item } of session.done) {
    const days = store.cards[item.id].due - today;
    schedule.set(days, (schedule.get(days) ?? 0) + 1);
  }
  return (
    <div className="flex min-h-full flex-col px-4 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-8">
      <h1 className="text-2xl font-bold text-slate-900">
        {session.done.length}
        {c}を確認しました
      </h1>
      <p className="mt-1 text-slate-600">
        1回目で思い出せた {session.done.length - session.forgotten.length}
        {c}・忘れていた {session.forgotten.length}
        {c}
      </p>

      <h2 className="mb-2 mt-8 text-sm font-semibold text-slate-500">次の復習</h2>
      <ul className="divide-y divide-slate-100 rounded-xl bg-white ring-1 ring-slate-200">
        {[...schedule]
          .sort(([a], [b]) => a - b)
          .map(([days, count]) => (
            <li key={days} className="flex justify-between px-4 py-3 text-sm tabular-nums">
              <span>{formatDays(days)}</span>
              <span className="font-semibold">
                {count}
                {c}
              </span>
            </li>
          ))}
      </ul>

      {session.forgotten.length > 0 && (
        <>
          <h2 className="mb-2 mt-8 text-sm font-semibold text-slate-500">忘れていたもの</h2>
          <ul className="divide-y divide-slate-100 rounded-xl bg-white ring-1 ring-slate-200">
            {session.forgotten.map((item) => {
              const s = deck.summary(item);
              return (
                <li key={item.id} className="px-4 py-3">
                  <div className="font-bold">{s.title}</div>
                  <div className="text-sm text-slate-600">{s.detail}</div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <div className="mt-auto flex flex-col items-center gap-2 pt-8">
        <button
          type="button"
          onClick={props.onHome}
          className="h-14 w-full rounded-2xl bg-blue-600 text-lg font-bold text-white shadow-sm active:bg-blue-700"
        >
          {props.homeLabel}へ戻る
        </button>
        {props.undoButton}
      </div>
    </div>
  );
}
