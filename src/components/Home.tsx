import { useRef, useState } from 'react';
import type { History, Question, QuizSource } from '../types';
import { REVIEW_SIZE, formatPercent, formatSec, hasMissed, pickDailyReview, summarize } from '../lib/stats';
import { buildBackup, sanitizeHistory } from '../lib/storage';

interface Props {
  questions: Question[];
  history: History;
  onStart: (source: QuizSource) => void;
  onReplaceHistory: (history: History) => void;
  onResetHistory: () => void;
}

export default function Home({ questions, history, onStart, onReplaceHistory, onResetHistory }: Props) {
  const summary = summarize(history);
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const verbalCount = questions.filter((q) => q.section === 'verbal').length;
  const nonverbalCount = questions.filter((q) => q.section === 'non-verbal').length;
  const weakCount = questions.filter((q) => hasMissed(history, q.id)).length;
  // ボタン表示用のプレビュー（実際の出題は押下時に再抽出）
  const reviewCount = pickDailyReview(questions, history).length;

  const handleBackup = () => {
    const json = JSON.stringify(buildBackup(history), null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const d = new Date();
    const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    const a = document.createElement('a');
    a.href = url;
    a.download = `spi-history-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage({ type: 'ok', text: 'バックアップをダウンロードしました。' });
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = sanitizeHistory(JSON.parse(await file.text()));
      if (!data) throw new Error('invalid');
      const n = Object.keys(data).length;
      if (!window.confirm(`${n}問分の履歴を復元します。現在の履歴は上書きされます。よろしいですか？`)) return;
      onReplaceHistory(data);
      setMessage({ type: 'ok', text: `${n}問分の履歴を復元しました。` });
    } catch {
      setMessage({ type: 'error', text: '読み込めませんでした。バックアップしたJSONファイルを選択してください。' });
    }
  };

  const handleReset = () => {
    if (!window.confirm('学習履歴をすべて削除します。この操作は取り消せません。よろしいですか？')) return;
    onResetHistory();
    setMessage({ type: 'ok', text: '学習履歴をリセットしました。' });
  };

  return (
    <div className="flex min-h-full flex-col px-4 pb-[calc(env(safe-area-inset-bottom)+88px)] pt-6">
      <header className="mb-5">
        <p className="text-sm font-semibold text-blue-600">言語・非言語</p>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">SPI対策</h1>
      </header>

      <section className="mb-6 grid grid-cols-3 gap-2 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
        <Stat label="総解答数" value={`${summary.totalAnswers}`} unit="問" />
        <Stat label="正答率" value={formatPercent(summary.accuracy)} />
        <Stat label="平均解答時間" value={formatSec(summary.avgTimeSec)} />
      </section>

      <button
        type="button"
        disabled={reviewCount === 0}
        onClick={() => onStart({ kind: 'review' })}
        className="mb-6 flex w-full items-center gap-4 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-4 text-left text-white shadow-md transition active:from-amber-600 active:to-orange-600 disabled:from-slate-300 disabled:to-slate-300 disabled:shadow-none"
      >
        <span className="text-3xl leading-none">🔁</span>
        <span className="flex-1">
          <span className="block text-lg font-bold">今日の復習（{REVIEW_SIZE}問）</span>
          <span className="block text-xs opacity-95">苦手 → 3日以上前に正解 → 未回答の順に自動で出題</span>
        </span>
        <span className="text-sm font-semibold tabular-nums">{reviewCount}問</span>
      </button>

      <section className="flex flex-col gap-3">
        <StartButton
          title="「言語」を解く"
          sub={`${verbalCount}問から出題`}
          color="bg-blue-600 active:bg-blue-700"
          disabled={verbalCount === 0}
          onClick={() => onStart({ kind: 'mode', mode: 'verbal' })}
        />
        <StartButton
          title="「非言語」を解く"
          sub={`${nonverbalCount}問から出題`}
          color="bg-emerald-600 active:bg-emerald-700"
          disabled={nonverbalCount === 0}
          onClick={() => onStart({ kind: 'mode', mode: 'nonverbal' })}
        />
        <StartButton
          title="「苦手問題のみ」を解く"
          sub={weakCount > 0 ? `間違えたことがある問題 ${weakCount}問` : 'まだ苦手問題はありません'}
          color="bg-rose-600 active:bg-rose-700"
          disabled={weakCount === 0}
          onClick={() => onStart({ kind: 'mode', mode: 'weak' })}
        />
      </section>

      <div className="flex-1" />

      <section className="mt-10 border-t border-slate-200 pt-4">
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">データ管理</h2>
        {message && (
          <p
            className={`mb-3 rounded-lg px-3 py-2 text-sm ${
              message.type === 'ok' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
            }`}
          >
            {message.text}
          </p>
        )}
        <div className="flex flex-col gap-1 text-sm">
          <SubtleButton onClick={handleBackup}>学習履歴をバックアップ（JSONダウンロード）</SubtleButton>
          <SubtleButton onClick={() => fileRef.current?.click()}>履歴を復元（JSON読み込み）</SubtleButton>
          <SubtleButton onClick={handleReset} danger>
            学習履歴をリセット
          </SubtleButton>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={handleFile}
        />
      </section>
    </div>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="text-center">
      <div className="text-[11px] font-medium text-slate-500">{label}</div>
      <div className="mt-1 text-xl font-bold tabular-nums text-slate-900">
        {value}
        {unit && value !== '—' && <span className="ml-0.5 text-xs font-medium text-slate-500">{unit}</span>}
      </div>
    </div>
  );
}

function StartButton(props: {
  title: string;
  sub: string;
  color: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={props.disabled}
      onClick={props.onClick}
      className={`flex min-h-[76px] w-full flex-col items-start justify-center rounded-2xl px-5 py-4 text-left text-white shadow-sm transition disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none ${props.color}`}
    >
      <span className="text-lg font-bold">{props.title}</span>
      <span className="text-sm opacity-90">{props.sub}</span>
    </button>
  );
}

function SubtleButton({
  children,
  onClick,
  danger,
}: {
  children: React.ReactNode;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg px-2 py-2.5 text-left active:bg-slate-100 ${
        danger ? 'text-rose-600' : 'text-slate-600'
      }`}
    >
      {children}
    </button>
  );
}
