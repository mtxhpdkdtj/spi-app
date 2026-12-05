import { useEffect, useRef, useState } from 'react';
import type { AnswerResult, MissReason, Question } from '../types';
import { SECTION_LABEL, formatClock, stars } from '../lib/stats';
import MathText from './MathText';

interface Props {
  questions: Question[];
  onAnswer: (result: AnswerResult) => void;
  onMissReason: (questionId: string, next: MissReason | null, prev: MissReason | null) => void;
  onFinish: () => void;
  onHome: () => void;
}

const LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

const MISS_OPTIONS: { id: MissReason; label: string }[] = [
  { id: 'knowledge', label: '📚 知識・解法不足' },
  { id: 'careless', label: '✏️ 計算・読み違い' },
];

export default function Quiz({ questions, onAnswer, onMissReason, onFinish, onHome }: Props) {
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [lastTime, setLastTime] = useState<number | null>(null);
  const [missReason, setMissReason] = useState<MissReason | null>(null);
  const startRef = useRef(Date.now());
  const explanationRef = useRef<HTMLDivElement>(null);

  const q = questions[index];
  const answered = selected !== null;
  const isLast = index === questions.length - 1;

  // 問題が切り替わったらタイマーをリセット
  useEffect(() => {
    startRef.current = Date.now();
    setElapsed(0);
    setSelected(null);
    setLastTime(null);
    setMissReason(null);
    window.scrollTo({ top: 0 });
  }, [index]);

  // アプリがバックグラウンドにある間は解答時間に含めない（開始時刻を後ろへずらす）
  useEffect(() => {
    if (answered) return;
    let hiddenAt: number | null = null;
    const onVisibility = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt !== null) {
        startRef.current += Date.now() - hiddenAt;
        hiddenAt = null;
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [index, answered]);

  // 未解答の間だけカウントアップ
  useEffect(() => {
    if (answered) return;
    const id = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - startRef.current) / 1000));
    }, 250);
    return () => window.clearInterval(id);
  }, [index, answered]);

  const handleSelect = (i: number) => {
    if (answered) return;
    const timeSec = Math.round((Date.now() - startRef.current) / 100) / 10;
    setElapsed(Math.floor(timeSec));
    setLastTime(timeSec);
    setSelected(i);
    onAnswer({ questionId: q.id, correct: i === q.answerIndex, timeSec });
    // 解説が見えるようにスクロール
    setTimeout(() => explanationRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  const handleMissReason = (reason: MissReason) => {
    const next = missReason === reason ? null : reason; // 同じボタンをもう一度押すと取り消し
    onMissReason(q.id, next, missReason);
    setMissReason(next);
  };

  const handleHome = () => {
    if (index > 0 || answered) {
      if (!window.confirm('演習を中断してホームへ戻りますか？（解答済みの問題は記録されています）')) return;
    }
    onHome();
  };

  const handleNext = () => {
    if (isLast) onFinish();
    else setIndex((i) => i + 1);
  };

  const isCorrect = answered && selected === q.answerIndex;
  const overTarget = elapsed > q.targetTimeSec;

  return (
    <div className="flex min-h-full flex-col">
      {/* ヘッダー */}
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
            className={`min-w-[72px] rounded-lg px-3 py-1.5 text-right font-mono text-base font-semibold tabular-nums ${
              overTarget ? 'text-rose-600' : 'text-slate-800'
            }`}
            aria-label="経過時間"
          >
            ⏱ {formatClock(elapsed)}
          </div>
        </div>
        <div className="h-1 bg-slate-100">
          <div
            className="h-1 bg-blue-500 transition-all"
            style={{ width: `${((index + (answered ? 1 : 0)) / questions.length) * 100}%` }}
          />
        </div>
      </header>

      <main className="flex-1 px-4 pb-32 pt-4">
        {/* 問題エリア */}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              q.section === 'verbal' ? 'bg-blue-100 text-blue-700' : 'bg-emerald-100 text-emerald-700'
            }`}
          >
            {SECTION_LABEL[q.section]} / {q.category}
          </span>
          <span className="text-xs font-semibold text-amber-500">{stars(q.difficulty)}</span>
          <span className="text-xs text-slate-400">目標 {q.targetTimeSec}秒</span>
        </div>
        <MathText text={q.question} className="mb-6 text-[17px] leading-relaxed text-slate-900" />

        {/* 選択肢エリア */}
        <div className="flex flex-col gap-2.5">
          {q.options.map((opt, i) => {
            let style = 'border-slate-200 bg-white active:bg-slate-50';
            let mark = '';
            if (answered) {
              if (i === q.answerIndex) {
                style = 'border-emerald-500 bg-emerald-50 text-emerald-900';
                mark = '○';
              } else if (i === selected) {
                style = 'border-rose-500 bg-rose-50 text-rose-900';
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
                className={`flex min-h-[56px] w-full items-center gap-3 rounded-xl border-2 px-4 py-3 text-left text-base transition ${style}`}
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-bold text-slate-600">
                  {LABELS[i] ?? i + 1}
                </span>
                <MathText text={opt} className="flex-1" />
                {mark && <span className="text-xl font-bold">{mark}</span>}
              </button>
            );
          })}
        </div>

        {/* 解説エリア */}
        {answered && (
          <div ref={explanationRef} className="scroll-mt-20 pt-6">
            <div
              className={`mb-3 flex items-center justify-between rounded-xl px-4 py-3 ${
                isCorrect ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
              }`}
            >
              <span className="text-lg font-bold">{isCorrect ? '正解！' : '不正解'}</span>
              <span className="text-sm tabular-nums opacity-95">
                {lastTime?.toFixed(1)}秒 / 目標{q.targetTimeSec}秒
              </span>
            </div>
            {!isCorrect && (
              <div className="mb-3 rounded-xl bg-slate-50 px-3 py-2.5 ring-1 ring-slate-200">
                <p className="mb-2 text-xs text-slate-500">ミスの原因は？（任意・記録して分析に使います）</p>
                <div className="flex gap-2">
                  {MISS_OPTIONS.map((m) => {
                    const on = missReason === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => handleMissReason(m.id)}
                        className={`h-10 flex-1 rounded-lg border text-xs font-semibold transition ${
                          on
                            ? 'border-rose-500 bg-rose-500 text-white'
                            : 'border-slate-300 bg-white text-slate-600 active:bg-slate-100'
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <div className="rounded-xl bg-white p-4 ring-1 ring-slate-200">
              <h3 className="mb-2 text-sm font-bold text-slate-500">解説</h3>
              <MathText text={q.explanation} className="text-[15px] leading-relaxed text-slate-800" />
            </div>
          </div>
        )}
      </main>

      {/* 次へボタン（親指の届く下部に固定） */}
      {answered && (
        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white/95 px-4 pt-3 backdrop-blur pb-[calc(env(safe-area-inset-bottom)+12px)]">
          <div className="mx-auto max-w-xl">
            <button
              type="button"
              onClick={handleNext}
              className="h-14 w-full rounded-2xl bg-blue-600 text-lg font-bold text-white shadow-sm active:bg-blue-700"
            >
              {isLast ? '結果を見る' : '次の問題へ'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
