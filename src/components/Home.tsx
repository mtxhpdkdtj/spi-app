import { useRef, useState } from 'react';
import type { DeckId, DrillType, History, Learning, MemoryStore, Question, QuizSource } from '../types';
import {
  QUESTIONS_PER_SET,
  REVIEW_SIZE,
  formatPercent,
  formatSec,
  hasMissed,
  pickDailyReview,
  summarize,
  summarizeJukugo,
} from '../lib/stats';
import { buildBackup, sanitizeHistory } from '../lib/storage';
import { IDIOMS } from '../lib/idioms';
import { FORMULAS } from '../lib/formulas';
import { planToday, sanitizeMemory, summarizeMemory } from '../lib/memory';
import { DRILL_SIZE, sanitizeDrillStats, summarizeDrill } from '../lib/drills';
import MemoryPanel from './MemoryPanel';

interface Props {
  questions: Question[];
  history: History;
  onStart: (source: QuizSource) => void;
  learning: Learning;
  today: number;
  onStartCards: (deck: DeckId, extraNew?: number) => void;
  onChangeCards: (deck: DeckId, store: MemoryStore) => void;
  onStartDrill: (type: DrillType) => void;
  /** バックアップに含まれていなかった記録は undefined */
  onRestore: (history: History, learning: Partial<Learning>) => void;
  onResetHistory: () => void;
}

export default function Home({
  questions,
  history,
  onStart,
  learning,
  today,
  onStartCards,
  onChangeCards,
  onStartDrill,
  onRestore,
  onResetHistory,
}: Props) {
  const summary = summarize(history);
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const verbalCount = questions.filter((q) => q.section === 'verbal').length;
  const nonverbalCount = questions.filter((q) => q.section === 'non-verbal').length;
  const weakCount = questions.filter((q) => hasMissed(history, q.id)).length;
  const jukugo = summarizeJukugo(questions, history);
  // ボタン表示用のプレビュー（実際の出題は押下時に再抽出）
  const reviewCount = pickDailyReview(questions, history).length;

  const handleBackup = () => {
    const json = JSON.stringify(buildBackup(history, learning), null, 2);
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
      const json = JSON.parse(await file.text());
      const data = sanitizeHistory(json);
      const restored: Partial<Learning> = {
        idiom: sanitizeMemory(json?.memory) ?? undefined,
        formula: sanitizeMemory(json?.formulas) ?? undefined,
        drills: sanitizeDrillStats(json?.drills) ?? undefined,
      };
      if (!data) throw new Error('invalid');
      const n = Object.keys(data).length;
      const extra = restored.idiom || restored.formula || restored.drills;
      const label = extra ? `${n}問分の履歴と暗記・ドリルの記録` : `${n}問分の履歴`;
      if (!window.confirm(`${label}を復元します。現在の${extra ? '記録' : '履歴'}は上書きされます。よろしいですか？`)) return;
      onRestore(data, restored);
      setMessage({ type: 'ok', text: `${label}を復元しました。` });
    } catch {
      setMessage({ type: 'error', text: '読み込めませんでした。バックアップしたJSONファイルを選択してください。' });
    }
  };

  const handleReset = () => {
    if (!window.confirm('学習履歴と暗記・ドリルの記録をすべて削除します。この操作は取り消せません。よろしいですか？')) return;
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

      <div className="mb-6">
        <MemoryPanel
          title="熟語の暗記"
          noun="語"
          counter="語"
          plan={planToday(IDIOMS, learning.idiom, history, today)}
          summary={summarizeMemory(IDIOMS, learning.idiom, today)}
          store={learning.idiom}
          onStart={(extra) => onStartCards('idiom', extra)}
          onChange={(s) => onChangeCards('idiom', s)}
        />
      </div>

      <section className="mb-6">
        <h2 className="mb-1 text-lg font-bold text-slate-900">非言語のすきま時間ドリル</h2>
        <p className="mb-3 text-sm text-slate-600">計算や図表を解かずに、解き方を素早く選ぶ練習</p>
        <div className="flex flex-col gap-3">
          <DrillButton
            title="暗算ドリル"
            sub={`割合・分数・概算など ${DRILL_SIZE}問`}
            summary={summarizeDrill('mental', learning.drills)}
            onClick={() => onStartDrill('mental')}
          />
          <DrillButton
            title="立式ドリル"
            sub={`文章題を読んで、正しい式を選ぶ ${DRILL_SIZE}問`}
            summary={summarizeDrill('setup', learning.drills)}
            onClick={() => onStartDrill('setup')}
          />
          <MemoryPanel
            title="公式カード"
            noun="カード"
            counter="枚"
            plan={planToday(FORMULAS, learning.formula, history, today)}
            summary={summarizeMemory(FORMULAS, learning.formula, today)}
            store={learning.formula}
            onStart={(extra) => onStartCards('formula', extra)}
            onChange={(s) => onChangeCards('formula', s)}
          />
        </div>
      </section>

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
        <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-violet-200">
          <StartButton
            title="「熟語」特化モード"
            sub={`熟語の構成・意味 ${jukugo.total}問から${QUESTIONS_PER_SET}問・間違えた問題と未回答を優先`}
            color="rounded-b-none bg-violet-600 active:bg-violet-700"
            disabled={jukugo.total === 0}
            onClick={() => onStart({ kind: 'mode', mode: 'jukugo' })}
          />
          <div className="flex items-center justify-between px-5 py-2.5 text-xs text-slate-600">
            <span>
              回答済み <span className="font-semibold tabular-nums text-slate-900">{jukugo.answered}</span> / {jukugo.total}問
            </span>
            <span>
              熟語の正答率 <span className="font-semibold tabular-nums text-slate-900">{formatPercent(jukugo.accuracy)}</span>
            </span>
          </div>
          <JukugoTips />
        </section>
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

const JUKUGO_TIPS: { type: string; how: string; ex: string }[] = [
  { type: '似た意味', how: '1字ずつ訓読みして同じ意味', ex: '河川・存在・永久' },
  { type: '反対の意味', how: '対になる2字（動詞どうしも）', ex: '濃淡・送迎・師弟' },
  { type: '修飾', how: '「〜い○」「〜く／に…する」', ex: '晩秋・予告・激減' },
  { type: '動詞＋目的語', how: '動詞が前で「○を／に…する」', ex: '登山・遅刻・帰郷' },
  { type: '主語＋述語', how: '名詞が前で「○が…する」', ex: '地震・人造・官製' },
];

function JukugoTips() {
  return (
    <details className="group border-t border-violet-100 text-sm">
      <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-2.5 font-semibold text-violet-700">
        成り立ちの見分け方（早見表）
        <span className="transition group-open:rotate-180">▾</span>
      </summary>
      <div className="px-5 pb-4">
        <table className="w-full text-left text-xs">
          <tbody className="divide-y divide-slate-100">
            {JUKUGO_TIPS.map((t) => (
              <tr key={t.type}>
                <th className="whitespace-nowrap py-1.5 pr-2 font-semibold text-slate-800">{t.type}</th>
                <td className="py-1.5 pr-2 text-slate-600">{t.how}</td>
                <td className="whitespace-nowrap py-1.5 text-slate-500">{t.ex}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="mt-3 list-disc space-y-1 pl-4 text-xs text-slate-600">
          <li>名詞＋動詞なら主述、動詞＋名詞なら動詞＋目的語。まず語順を見る</li>
          <li>「人の造ったもの」のように「の」でつなぐ読みに引っ張られない。「人が造る」と読めれば主述</li>
          <li>共通の漢字（防災・防止・予防など）があっても成り立ちが同じとは限らない</li>
        </ul>
      </div>
    </details>
  );
}

function DrillButton(props: {
  title: string;
  sub: string;
  summary: ReturnType<typeof summarizeDrill>;
  onClick: () => void;
}) {
  const s = props.summary;
  return (
    <button
      type="button"
      onClick={props.onClick}
      className="flex w-full flex-col items-start rounded-2xl bg-indigo-700 px-5 py-4 text-left text-white shadow-sm active:bg-indigo-800"
    >
      <span className="text-lg font-bold">{props.title}</span>
      <span className="text-sm opacity-90">{props.sub}</span>
      {s.attempts > 0 && (
        <span className="mt-1 text-xs tabular-nums opacity-90">
          正答率 {formatPercent(s.accuracy)}・平均 {formatSec(s.avgTimeSec)}
          {s.weakest && `・苦手：${s.weakest}`}
        </span>
      )}
    </button>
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
