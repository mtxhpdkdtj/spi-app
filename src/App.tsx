import { useCallback, useEffect, useState } from 'react';
import questionsData from './data/questions.json';
import type {
  AnswerResult,
  History,
  Idiom,
  ListFilter,
  MemoryStore,
  MissReason,
  Question,
  QuizSource,
} from './types';
import { clearHistory, loadHistory, recordAnswer, recordMissReason, saveHistory } from './lib/storage';
import { DEFAULT_FILTER, pickDailyReview, pickQuestions, shuffle } from './lib/stats';
import { IDIOMS } from './lib/idioms';
import { buildSession, emptyMemory, loadMemory, planToday, saveMemory, studyDay } from './lib/memory';
import Home from './components/Home';
import Memorize from './components/Memorize';
import Quiz from './components/Quiz';
import Result from './components/Result';
import QuestionList from './components/QuestionList';
import QuestionDetail from './components/QuestionDetail';
import TabBar, { type Tab } from './components/TabBar';

const QUESTIONS = questionsData as Question[];
const BY_ID = new Map(QUESTIONS.map((q) => [q.id, q]));

type Screen = 'tabs' | 'quiz' | 'result' | 'memorize';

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
  const [memory, setMemory] = useState<MemoryStore>(() => loadMemory());
  const [memorySet, setMemorySet] = useState<Idiom[]>([]);
  const [today, setToday] = useState(() => studyDay());

  // 開いたまま日付をまたいだら、今日の復習を計算し直す
  useEffect(() => {
    const refresh = () => setToday(studyDay());
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, []);

  const changeMemory = useCallback((next: MemoryStore) => {
    saveMemory(next);
    setMemory(next);
  }, []);

  const startMemorize = (extraNew = 0) => {
    const day = studyDay();
    const picked = buildSession(planToday(IDIOMS, memory, history, day, extraNew));
    setToday(day);
    if (picked.length === 0) return;
    setMemorySet(picked);
    setScreen('memorize');
    window.scrollTo({ top: 0 });
  };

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
              memory={memory}
              today={today}
              onStartMemorize={startMemorize}
              onChangeMemory={changeMemory}
              onRestore={(h, m) => {
                saveHistory(h);
                setHistory(h);
                // 暗記モードより前のバックアップには暗記の記録が無いので、今の記録を残す
                if (m) changeMemory(m);
              }}
              onResetHistory={() => {
                clearHistory();
                setHistory({});
                changeMemory(emptyMemory());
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
      {screen === 'memorize' && (
        <Memorize idioms={memorySet} store={memory} today={today} onChange={changeMemory} onHome={backToTabs} />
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
