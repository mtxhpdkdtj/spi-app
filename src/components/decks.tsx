import type { FormulaCard, Idiom, Phrase, PromptKind } from '../types';
import { fillBlank } from '../lib/idioms';
import { promptKind } from '../lib/memory';
import type { Deck } from './Flashcards';
import MathText from './MathText';

// ---------------------------------------------------------------------------
// 熟語
// ---------------------------------------------------------------------------

const KIND_LABEL: Record<PromptKind, string> = {
  meaning: 'この語の意味は？',
  word: 'この意味の語は？',
  cloze: '空欄に入る語は？',
};

function IdiomPrompt({ idiom, kind }: { idiom: Idiom; kind: PromptKind }) {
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

export const idiomDeck: Deck<Idiom> = {
  counter: '語',
  face(idiom, before) {
    const kind = promptKind(idiom, before);
    return {
      label: KIND_LABEL[kind],
      prompt: <IdiomPrompt idiom={idiom} kind={kind} />,
      answer: (
        <>
          <p className="text-sm text-slate-500">{idiom.reading}</p>
          {kind !== 'meaning' && <p className="text-3xl font-bold text-slate-900">{idiom.word}</p>}
          <p className="mt-2 text-[17px] leading-relaxed text-slate-900">{fillBlank(idiom.meaning, idiom.word)}</p>
          <dl className="mt-4 space-y-1 text-[15px] text-slate-700">
            {idiom.cloze && <Detail label="例文" text={fillBlank(idiom.cloze, idiom.word)} />}
            {idiom.synonym && <Detail label="類義語" text={idiom.synonym} />}
            {idiom.antonym && <Detail label="対義語" text={idiom.antonym} />}
          </dl>
        </>
      ),
    };
  },
  summary: (i) => ({
    title: (
      <>
        {i.word} <span className="text-xs font-normal text-slate-500">{i.reading}</span>
      </>
    ),
    detail: fillBlank(i.meaning, i.word),
  }),
};

// ---------------------------------------------------------------------------
// 公式
// ---------------------------------------------------------------------------

export const formulaDeck: Deck<FormulaCard> = {
  counter: '枚',
  face(card, before) {
    // 復習のたびに、公式そのもの → 小さな数値例 と問い方を変える
    const front = card.fronts[(before?.reps ?? 0) % card.fronts.length];
    return {
      label: `${card.topic}：式を思い浮かべる`,
      prompt: <MathText text={front} className="text-xl font-semibold leading-relaxed text-slate-900" />,
      answer: (
        <>
          <MathText text={card.formula} className="text-xl font-semibold text-slate-900" />
          <MathText text={card.tip} className="mt-4 text-[15px] leading-relaxed text-slate-700" />
        </>
      ),
    };
  },
  summary: (c) => ({
    title: <MathText text={c.fronts[0]} />,
    detail: <MathText text={c.formula} />,
  }),
};

// ---------------------------------------------------------------------------
// 英語フレーズ
// ---------------------------------------------------------------------------

function speak(en: string) {
  const u = new SpeechSynthesisUtterance(en.replace(/\s*(?:\.{3}|…)\s*/g, ' '));
  u.lang = 'en-US';
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

export const phraseDeck: Deck<Phrase> = {
  counter: '個',
  face: (p) => ({
    label: '英語で言うと？（声に出す）',
    prompt: (
      <>
        <p className="text-2xl font-bold leading-relaxed text-slate-900">{p.ja}</p>
        {p.scene && <p className="mt-3 text-sm text-slate-500">場面：{p.scene}</p>}
      </>
    ),
    answer: (
      <>
        <p lang="en" className="break-words text-2xl font-bold leading-relaxed text-slate-900">
          {p.en}
        </p>
        {'speechSynthesis' in window && (
          <button
            type="button"
            onClick={() => speak(p.en)}
            className="mt-4 h-11 rounded-xl px-4 text-sm font-semibold text-teal-800 ring-1 ring-teal-700 active:bg-teal-50"
          >
            発音を聞く
          </button>
        )}
      </>
    ),
  }),
  summary: (p) => ({ title: <span lang="en">{p.en}</span>, detail: p.ja }),
};
