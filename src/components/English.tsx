import { useState, type FormEvent } from 'react';
import type { MemoryStore, Phrase } from '../types';
import { formatDays, planToday, summarizeMemory } from '../lib/memory';
import { addPhrases, needsBackup, parsePhrases, phraseKey } from '../lib/phrases';
import MemoryPanel from './MemoryPanel';

interface Props {
  phrases: Phrase[];
  store: MemoryStore;
  today: number;
  onStart: (extraNew?: number) => void;
  onChangeStore: (store: MemoryStore) => void;
  /** 端末に保存できなければ false */
  onChangePhrases: (phrases: Phrase[]) => boolean;
  onBackup: () => void;
}

const EMPTY = { en: '', ja: '', scene: '' };
const SAVE_ERROR = '端末に保存できませんでした。空き容量を確認してください。';
const CARD = 'rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200';
const FIELD =
  'mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base font-normal text-slate-900 placeholder:text-slate-400';
const PRIMARY = 'h-12 flex-1 rounded-xl bg-teal-700 font-bold text-white active:bg-teal-800';

/** 英語フレーズ: 今日の復習と、フレーズの追加・編集 */
export default function English({ phrases, store, today, onStart, onChangeStore, onChangePhrases, onBackup }: Props) {
  const [form, setForm] = useState(EMPTY);
  const [editId, setEditId] = useState<string | null>(null);
  const [bulk, setBulk] = useState('');
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState('');
  const [bulkMessage, setBulkMessage] = useState('');

  const closeForm = () => {
    setForm(EMPTY);
    setEditId(null);
  };

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    const text = { en: form.en.trim(), ja: form.ja.trim(), scene: form.scene.trim() };
    if (!text.en || !text.ja) return setMessage('英語と日本語の両方を入れてください。');
    if (phrases.some((p) => p.id !== editId && phraseKey(p.en) === phraseKey(text.en))) {
      return setMessage('同じ英語がすでに登録されています。');
    }
    const next = editId
      ? phrases.map((p) => (p.id === editId ? { ...p, ...text } : p))
      : addPhrases(phrases, [text], today).list;
    if (!onChangePhrases(next)) return setMessage(SAVE_ERROR);
    setMessage(editId ? '変更を保存しました。' : '追加しました。');
    closeForm();
  };

  const handleBulk = (e: FormEvent) => {
    e.preventDefault();
    const { items, rest } = parsePhrases(bulk);
    const { list, added, skipped } = addPhrases(phrases, items, today);
    if (added > 0 && !onChangePhrases(list)) return setBulkMessage(SAVE_ERROR);
    setBulk(rest.join('\n'));
    setBulkMessage(
      [
        `${added}個を追加しました。`,
        skipped > 0 && `登録済みの${skipped}個は飛ばしました。`,
        rest.length > 0 && `読み取れない${rest.length}行を残しています。`,
      ]
        .filter(Boolean)
        .join(''),
    );
  };

  const handleEdit = (p: Phrase) => {
    setEditId(p.id);
    setForm({ en: p.en, ja: p.ja, scene: p.scene });
    setMessage('');
    document.getElementById('phrase-form')?.scrollIntoView();
  };

  const handleDelete = (p: Phrase) => {
    if (!window.confirm(`「${p.en}」と復習の記録を削除します。よろしいですか？`)) return;
    if (!onChangePhrases(phrases.filter((x) => x.id !== p.id))) return setMessage(SAVE_ERROR);
    const cards = { ...store.cards };
    delete cards[p.id];
    onChangeStore({ ...store, cards });
    if (editId === p.id) closeForm();
  };

  const q = query.trim().toLowerCase();
  const shown = [...phrases].reverse().filter((p) => `${p.en} ${p.ja} ${p.scene}`.toLowerCase().includes(q));

  return (
    <div className="flex min-h-full flex-col gap-6 px-4 pb-[calc(env(safe-area-inset-bottom)+88px)] pt-[calc(env(safe-area-inset-top)+24px)]">
      <header>
        <p className="text-sm font-semibold text-teal-700">日本語を見て、声に出す</p>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">英語フレーズ</h1>
      </header>

      {phrases.length > 0 && (
        <MemoryPanel
          title="今日の復習"
          noun="フレーズ"
          counter="個"
          plan={planToday(phrases, store, {}, today)}
          summary={summarizeMemory(phrases, store, today)}
          store={store}
          onStart={onStart}
          onChange={onChangeStore}
        />
      )}

      {needsBackup(phrases, today) && (
        <section className="rounded-2xl bg-amber-50 p-5 ring-1 ring-amber-300">
          <p className="text-sm text-amber-950">
            30日以上バックアップしていません。フレーズはこの端末の中だけにあります。
          </p>
          <button
            type="button"
            onClick={onBackup}
            className="mt-3 h-11 rounded-xl bg-amber-800 px-4 text-sm font-bold text-white active:bg-amber-900"
          >
            バックアップを保存
          </button>
        </section>
      )}

      <form id="phrase-form" onSubmit={handleSave} className={`${CARD} flex flex-col gap-4`}>
        <h2 className="text-lg font-bold text-slate-900">{editId ? 'フレーズを編集' : 'フレーズを追加'}</h2>
        <label className="text-sm font-semibold text-slate-700">
          英語
          <input
            lang="en"
            autoComplete="off"
            value={form.en}
            onChange={(e) => setForm({ ...form, en: e.target.value })}
            placeholder="Could you rephrase that?"
            className={FIELD}
          />
        </label>
        <label className="text-sm font-semibold text-slate-700">
          日本語
          <input
            autoComplete="off"
            value={form.ja}
            onChange={(e) => setForm({ ...form, ja: e.target.value })}
            placeholder="別の言い方で言ってもらえますか？"
            className={FIELD}
          />
        </label>
        <label className="text-sm font-semibold text-slate-700">
          使う場面（任意）
          <input
            autoComplete="off"
            value={form.scene}
            onChange={(e) => setForm({ ...form, scene: e.target.value })}
            placeholder="質問が聞き取れないとき"
            className={FIELD}
          />
        </label>
        <div className="flex gap-2">
          {editId && (
            <button
              type="button"
              onClick={closeForm}
              className="h-12 flex-1 rounded-xl font-bold text-slate-700 ring-1 ring-slate-300 active:bg-slate-100"
            >
              やめる
            </button>
          )}
          <button type="submit" className={PRIMARY}>
            保存
          </button>
        </div>
        <p role="status" className="text-sm text-slate-700 empty:hidden">
          {message}
        </p>
      </form>

      <form onSubmit={handleBulk} className={`${CARD} flex flex-col gap-4`}>
        <label className="text-sm font-semibold text-slate-700">
          <span className="block text-lg font-bold text-slate-900">まとめて貼り付け</span>
          1行に1つ「英語 | 日本語 | 使う場面」
          <textarea
            rows={4}
            value={bulk}
            onChange={(e) => setBulk(e.target.value)}
            placeholder="Let me think. | 少し考えさせてください。 | 間をつなぐとき"
            className={FIELD}
          />
        </label>
        <button type="submit" disabled={!bulk.trim()} className={`${PRIMARY} min-h-12 disabled:bg-slate-300`}>
          まとめて追加
        </button>
        <p role="status" className="text-sm text-slate-700 empty:hidden">
          {bulkMessage}
        </p>
      </form>

      {phrases.length > 0 && (
        <section>
          <h2 className="mb-2 text-lg font-bold text-slate-900">登録したフレーズ（{phrases.length}個）</h2>
          <input
            type="search"
            aria-label="フレーズを検索"
            placeholder="検索"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className={FIELD}
          />
          <ul className="mt-3 divide-y divide-slate-100 rounded-2xl bg-white ring-1 ring-slate-200">
            {shown.map((p) => {
              const card = store.cards[p.id];
              return (
                <li key={p.id} className="break-words px-4 py-3">
                  <p lang="en" className="font-bold text-slate-900">
                    {p.en}
                  </p>
                  <p className="text-sm text-slate-700">{p.ja}</p>
                  {p.scene && <p className="text-xs text-slate-500">{p.scene}</p>}
                  <div className="mt-1 flex items-center text-xs text-slate-600">
                    <span className="mr-auto">
                      {!card ? 'これから覚える' : card.due <= today ? '今日復習' : `次は${formatDays(card.due - today)}`}
                    </span>
                    <button type="button" onClick={() => handleEdit(p)} className="h-11 px-3 font-semibold text-blue-600">
                      編集
                    </button>
                    <button type="button" onClick={() => handleDelete(p)} className="h-11 px-3 font-semibold text-rose-600">
                      削除
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
