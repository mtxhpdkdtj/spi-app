import { useCallback, useEffect, useState } from 'react';
import questionsData from './data/questions.json';
import type {
  AnswerResult,
  DeckId,
  DrillQuestion,
  DrillType,
  FormulaCard,
  History,
  Idiom,
  Learning,
  ListFilter,
  MemoryStore,
  MissReason,
  Question,
  QuizSource,
} from './types';
import { clearHistory, loadHistory, recordAnswer, recordMissReason, saveHistory } from './lib/storage';
import { DEFAULT_FILTER, pickDailyReview, pickQuestions, shuffle } from './lib/stats';
import { IDIOMS } from './lib/idioms';
import { FORMULAS } from './lib/formulas';
import {
  FORMULA_STORE_KEY,
  IDIOM_STORE_KEY,
  buildSession,
  emptyMemory,
  loadMemory,
  planToday,
  saveMemory,
  studyDay,
} from './lib/memory';
import { buildDrill, loadDrillStats, recordDrill, saveDrillStats } from './lib/drills';
import Home from './components/Home';
import Flashcards from './components/Flashcards';
import Drill from './components/Drill';
import { formulaDeck, idiomDeck } from './components/decks';
import Quiz from './components/Quiz';
import Result from './components/Result';
import QuestionList from './components/QuestionList';
import QuestionDetail from './components/QuestionDetail';
import TabBar, { type Tab } from './components/TabBar';

const QUESTIONS = questionsData as Question[];
const BY_ID = new Map(QUESTIONS.map((q) => [q.id, q]));

type Screen = 'tabs' | 'quiz' | 'result' | 'cards' | 'drill';

const STORE_KEY: Record<DeckId, string> = { idiom: IDIOM_STORE_KEY, formula: FORMULA_STORE_KEY };

const loadLearning = (): Learning => ({
  idiom: loadMemory(IDIOM_STORE_KEY),
  formula: loadMemory(FORMULA_STORE_KEY),
  drills: loadDrillStats(),
});

function resolveSource(source: QuizSource, history: History): Question[] {
  switch (source.kind) {
    case 'mode':
      return pickQuestions(QUESTIONS, source.mode, history);
    case 'review':
      return pickDailyReview(QUESTIONS, history);
    case 'custom': {
      const qs = source.ids.map((id) => BY_ID.get(id)).filter((q): q is Question => !!q);
      return qs.length > 1 ? shuffle(qs) : qs;
    }
  }
}

export default function App() {
  const [screen, setScreen] = useState<Screen>('tabs');
  const [tab, setTab] = useState<Tab>('home');
  // 起動時に localStorage を読み込み、旧形式なら自動でマイグレーションする
  const [history, setHistory] = useState<History>(() => loadHistory());
  const [source, setSource] = useState<QuizSource>({ kind: 'mode', mode: 'verbal' });
  const [set, setSet] = useState<Question[]>([]);
  const [results, setResults] = useState<AnswerResult[]>([]);
  const [quizKey, setQuizKey] = useState(0);
  // 一覧画面の絞り込み状態（演習から戻っても保持）
  const [filter, setFilter] = useState<ListFilter>(DEFAULT_FILTER);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [learning, setLearning] = useState<Learning>(() => loadLearning());
  // 暗記カードのセッション。種類ごとに型が違うので分けて持つ
  const [cards, setCards] = useState<{ deck: 'idiom'; items: Idiom[] } | { deck: 'formula'; items: FormulaCard[] }>({
    deck: 'idiom',
    items: [],
  });
  const [drill, setDrill] = useState<{ type: DrillType; questions: DrillQuestion[]; key: number }>({
    type: 'mental',
    questions: [],
    key: 0,
  });
  const [today, setToday] = useState(() => studyDay());

  // 開いたまま日付をまたいだら、今日の復習を計算し直す
  useEffect(() => {
    const refresh = () => setToday(studyDay());
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, []);

  const changeCards = useCallback((deck: DeckId, next: MemoryStore) => {
    saveMemory(STORE_KEY[deck], next);
    setLearning((l) => ({ ...l, [deck]: next }));
  }, []);

  const startCards = (deck: DeckId, extraNew = 0) => {
    const day = studyDay();
    setToday(day);
    const session =
      deck === 'idiom'
        ? ({ deck, items: buildSession(planToday(IDIOMS, learning.idiom, history, day, extraNew)) } as const)
        : ({ deck, items: buildSession(planToday(FORMULAS, learning.formula, history, day, extraNew)) } as const);
    if (session.items.length === 0) return;
    setCards(session);
    setScreen('cards');
    window.scrollTo({ top: 0 });
  };

  const startDrill = (type: DrillType) => {
    setDrill((d) => ({ type, questions: buildDrill(type, learning.drills), key: d.key + 1 }));
    setScreen('drill');
    window.scrollTo({ top: 0 });
  };

  const handleDrillAnswer = useCallback((q: DrillQuestion, correct: boolean, timeSec: number) => {
    setLearning((l) => {
      const drills = recordDrill(l.drills, drill.type, q.kind, correct, timeSec);
      saveDrillStats(drills);
      return { ...l, drills };
    });
  }, [drill.type]);

  const start = useCallback(
    (src: QuizSource) => {
      const picked = resolveSource(src, history);
      if (picked.length === 0) return;
      setSource(src);
      setSet(picked);
      setResults([]);
      setQuizKey((k) => k + 1);
      setDetailId(null);
      setScreen('quiz');
      window.scrollTo({ top: 0 });
    },
    [history],
  );

  const handleAnswer = useCallback((r: AnswerResult) => {
    setHistory((h) => recordAnswer(h, r.questionId, r.correct, r.timeSec));
    setResults((rs) => [...rs, r]);
  }, []);

  const handleMissReason = useCallback(
    (id: string, next: MissReason | null, prev: MissReason | null) => {
      setHistory((h) => recordMissReason(h, id, next, prev));
    },
    [],
  );

  const backToTabs = () => {
    setToday(studyDay());
    setScreen('tabs');
    window.scrollTo({ top: 0 });
  };

  const detail = detailId ? BY_ID.get(detailId) : undefined;

  return (
    <div className="mx-auto min-h-full max-w-xl">
      {screen === 'tabs' && (
        <>
          {tab === 'home' && (
            <Home
              questions={QUESTIONS}
              history={history}
              onStart={start}
              learning={learning}
              today={today}
              onStartCards={startCards}
              onChangeCards={changeCards}
              onStartDrill={startDrill}
              onRestore={(h, restored) => {
                saveHistory(h);
                setHistory(h);
                // 古いバックアップに含まれていない記録は、今のものを残す
                if (restored.idiom) changeCards('idiom', restored.idiom);
                if (restored.formula) changeCards('formula', restored.formula);
                if (restored.drills) {
                  saveDrillStats(restored.drills);
                  setLearning((l) => ({ ...l, drills: restored.drills ?? l.drills }));
                }
              }}
              onResetHistory={() => {
                clearHistory();
                setHistory({});
                changeCards('idiom', emptyMemory());
                changeCards('formula', emptyMemory());
                saveDrillStats({});
                setLearning((l) => ({ ...l, drills: {} }));
              }}
            />
          )}
          {tab === 'list' && (
            <QuestionList
              questions={QUESTIONS}
              history={history}
              filter={filter}
              onFilterChange={setFilter}
              onOpen={setDetailId}
              onStart={(ids) => start({ kind: 'custom', ids })}
            />
          )}
          <TabBar
            tab={tab}
            onChange={(t) => {
              setTab(t);
              window.scrollTo({ top: 0 });
            }}
          />
          {detail && (
            <QuestionDetail
              question={detail}
              history={history}
              onClose={() => setDetailId(null)}
              onRetry={() => start({ kind: 'custom', ids: [detail.id] })}
            />
          )}
        </>
      )}
      {screen === 'cards' && cards.deck === 'idiom' && (
        <Flashcards
          items={cards.items}
          deck={idiomDeck}
          store={learning.idiom}
          today={today}
          onChange={(s) => changeCards('idiom', s)}
          onHome={backToTabs}
        />
      )}
      {screen === 'cards' && cards.deck === 'formula' && (
        <Flashcards
          items={cards.items}
          deck={formulaDeck}
          store={learning.formula}
          today={today}
          onChange={(s) => changeCards('formula', s)}
          onHome={backToTabs}
        />
      )}
      {screen === 'drill' && (
        <Drill
          key={drill.key}
          type={drill.type}
          questions={drill.questions}
          onAnswer={handleDrillAnswer}
          onRetry={() => startDrill(drill.type)}
          onHome={backToTabs}
        />
      )}
      {screen === 'quiz' && set.length > 0 && (
        <Quiz
          key={quizKey}
          questions={set}
          onAnswer={handleAnswer}
          onMissReason={handleMissReason}
          onFinish={() => {
            setScreen('result');
            window.scrollTo({ top: 0 });
          }}
          onHome={backToTabs}
        />
      )}
      {screen === 'result' && (
        <Result
          results={results}
          questions={QUESTIONS}
          backLabel={tab === 'list' ? '一覧へ戻る' : 'ホームへ戻る'}
          onHome={backToTabs}
          onRetry={() => start(source)}
        />
      )}
    </div>
  );
}
