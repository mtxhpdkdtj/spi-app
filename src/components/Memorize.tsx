import { useState } from 'react';
import type { Grade, Idiom, MemoryCard, MemoryStore, PromptKind } from '../types';
import { fillBlank } from '../lib/idioms';
import { formatDays, gradeCard, promptKind, recallChance } from '../lib/memory';
import { formatPercent } from '../lib/stats';

interface Props {
  idioms: Idiom[];
  store: MemoryStore;
  today: number;
  onChange: (store: MemoryStore) => void;
  onHome: () => void;
}

interface Item {
  idiom: Idiom;
  kind: PromptKind;
  /** 出題時点の記憶状態。初めての語は undefined */
  before: MemoryCard | undefined;
  /** このセッションで忘れた語の再確認。復習日は最初の評価で決まっているので変えない */
  retry: boolean;
}

interface Session {
  queue: Item[];
  done: Item[];
  forgotten: Idiom[];
}

/** 忘れた語を、何枚あとにもう一度出すか */
const RETRY_GAP = 4;

const KIND_LABEL: Record<PromptKind, string> = {
  meaning: 'この語の意味は？',
  word: 'この意味の語は？',
  cloze: '空欄に入る語は？',
};

const FORGOT_STYLE = 'bg-rose-600 active:bg-rose-700';
const RECALLED_STYLE = 'bg-emerald-700 active:bg-emerald-800';

const GRADES: { grade: Grade; label: string; style: string }[] = [
  { grade: 1, label: '忘れた', style: FORGOT_STYLE },
  { grade: 2, label: 'あいまい', style: 'bg-amber-700 active:bg-amber-800' },
  { grade: 3, label: '思い出せた', style: RECALLED_STYLE },
  { grade: 4, label: '余裕', style: 'bg-blue-600 active:bg-blue-700' },
];

export default function Memorize({ idioms, store, today, onChange, onHome }: Props) {
  const [session, setSession] = useState<Session>(() => ({
    queue: idioms.map((idiom) => {
      const before = store.cards[idiom.id];
      return { idiom, kind: promptKind(idiom, before), before, retry: false };
    }),
    done: [],
    forgotten: [],
  }));
  const [revealed, setRevealed] = useState(false);
  // 押し間違いを1回だけ取り消せるように、直前の状態を残す
  const [undo, setUndo] = useState<{ session: Session; store: MemoryStore } | null>(null);

  const answer = (grade: Grade) => {
    const [current, ...rest] = session.queue;
    const { idiom, before, retry } = current;

    setUndo({ session, store });
    if (!retry) {
      onChange({ ...store, cards: { ...store.cards, [idiom.id]: gradeCard(before, grade, today) } });
    }
    if (grade === 1) {
      setSession({
        ...session,
        queue: [...rest.slice(0, RETRY_GAP), { ...current, retry: true }, ...rest.slice(RETRY_GAP)],
        forgotten: session.forgotten.includes(idiom) ? session.forgotten : [...session.forgotten, idiom],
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
    return <Summary session={session} store={store} today={today} undoButton={undoButton} onHome={onHome} />;
  }

  const { idiom, kind, before, retry } = session.queue[0];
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
            ‹ ホーム
          </button>
          <div className="text-sm font-semibold tabular-nums text-slate-700">
            {session.done.length} / {total}語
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
            ? 'さっき忘れた語をもう一度'
            : before
              ? `${today - before.last}日ぶりの復習・思い出せる見込み ${formatPercent(recallChance(before, today))}`
              : '新しい語'}
        </p>
        <h1 className="mb-3 text-sm font-semibold text-teal-700">{KIND_LABEL[kind]}</h1>
        <Prompt idiom={idiom} kind={kind} />

        {revealed && (
          <section aria-live="polite" className="mt-8 border-t border-slate-200 pt-6">
            <p className="text-sm text-slate-500">{idiom.reading}</p>
            {kind !== 'meaning' && <p className="text-3xl font-bold text-slate-900">{idiom.word}</p>}
            <p className="mt-2 text-[17px] leading-relaxed text-slate-900">{fillBlank(idiom.meaning, idiom.word)}</p>
            <dl className="mt-4 space-y-1 text-[15px] text-slate-700">
              {idiom.cloze && <Detail label="例文" text={fillBlank(idiom.cloze, idiom.word)} />}
              {idiom.synonym && <Detail label="類義語" text={idiom.synonym} />}
              {idiom.antonym && <Detail label="対義語" text={idiom.antonym} />}
            </dl>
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

function Prompt({ idiom, kind }: { idiom: Idiom; kind: PromptKind }) {
  if (kind === 'meaning') {
    return <p className="text-4xl font-bold leading-snug text-slate-900">{idiom.word}</p>;
  }
  return (
    <>
      <p className="text-xl font-semibold leading-relaxed text-slate-900">
        {kind === 'cloze' ? idiom.cloze : idiom.meaning}
      </p>
      {/* 似た意味の語があるので、読みの1文字目と字数で答えを絞れるようにする */}
      <p className="mt-3 text-sm text-slate-500">
        ヒント：「{idiom.reading[0]}」で始まる{[...idiom.word].length}文字
      </p>
    </>
  );
}

function Detail({ label, text }: { label: string; text: string }) {
  return (
    <div className="flex gap-3">
      <dt className="shrink-0 text-slate-500">{label}</dt>
      <dd>{text}</dd>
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

function Summary(props: {
  session: Session;
  store: MemoryStore;
  today: number;
  undoButton: React.ReactNode;
  onHome: () => void;
}) {
  const { session, store, today } = props;
  // 次の復習日ごとの語数
  const schedule = new Map<number, number>();
  for (const { idiom } of session.done) {
    const days = store.cards[idiom.id].due - today;
    schedule.set(days, (schedule.get(days) ?? 0) + 1);
  }
  return (
    <div className="flex min-h-full flex-col px-4 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-8">
      <h1 className="text-2xl font-bold text-slate-900">{session.done.length}語を確認しました</h1>
      <p className="mt-1 text-slate-600">
        1回目で思い出せた語 {session.done.length - session.forgotten.length}・忘れていた語 {session.forgotten.length}
      </p>

      <h2 className="mb-2 mt-8 text-sm font-semibold text-slate-500">次の復習</h2>
      <ul className="divide-y divide-slate-100 rounded-xl bg-white ring-1 ring-slate-200">
        {[...schedule]
          .sort(([a], [b]) => a - b)
          .map(([days, count]) => (
            <li key={days} className="flex justify-between px-4 py-3 text-sm tabular-nums">
              <span>{formatDays(days)}</span>
              <span className="font-semibold">{count}語</span>
            </li>
          ))}
      </ul>

      {session.forgotten.length > 0 && (
        <>
          <h2 className="mb-2 mt-8 text-sm font-semibold text-slate-500">忘れていた語</h2>
          <ul className="divide-y divide-slate-100 rounded-xl bg-white ring-1 ring-slate-200">
            {session.forgotten.map((i) => (
              <li key={i.id} className="px-4 py-3">
                <p className="font-bold">
                  {i.word} <span className="text-xs font-normal text-slate-500">{i.reading}</span>
                </p>
                <p className="text-sm text-slate-600">{fillBlank(i.meaning, i.word)}</p>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="mt-auto flex flex-col items-center gap-2 pt-8">
        <button
          type="button"
          onClick={props.onHome}
          className="h-14 w-full rounded-2xl bg-blue-600 text-lg font-bold text-white shadow-sm active:bg-blue-700"
        >
          ホームへ戻る
        </button>
        {props.undoButton}
      </div>
    </div>
  );
}
