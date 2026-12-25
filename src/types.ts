export type Section = 'verbal' | 'non-verbal';
export type Difficulty = 1 | 2 | 3;

export interface Question {
  id: string;
  /** 言語 / 非言語 */
  section: Section;
  /** 単元名（例: "二語の関係", "推論"） */
  category: string;
  /** 元データの細分類（例: "推論（順序）"） */
  subCategory: string;
  /** 1: 基礎 / 2: 標準 / 3: 応用・難問 */
  difficulty: Difficulty;
  question: string;
  options: string[];
  answerIndex: number;
  targetTimeSec: number;
  explanation: string;
}

export type MissReason = 'knowledge' | 'careless';

export interface MissReasons {
  knowledge: number;
  careless: number;
}

/** 問題IDごとの解答履歴（v2 スキーマ） */
export interface QuestionRecord {
  /** 回答回数 */
  attempts: number;
  /** 正答数 */
  correctCount: number;
  /** 累計解答時間（秒）。平均 = totalTimeSec / attempts */
  totalTimeSec: number;
  /** 最終回答日時（ISO文字列）。v1 から移行したデータは null */
  lastAnsweredAt: string | null;
  /** 最後の回答が正解だったか。v1 から移行したデータは null（不明） */
  lastCorrect: boolean | null;
  /** ミス原因の内訳 */
  missReasons: MissReasons;
}

export type History = Record<string, QuestionRecord>;

/** 1セット内での1問分の結果 */
export interface AnswerResult {
  questionId: string;
  correct: boolean;
  timeSec: number;
}

/** jukugo は熟語の成り立ちモード */
export type QuizMode = 'verbal' | 'nonverbal' | 'weak' | 'jukugo';

/** 「もう一度」で同じ条件を再現するための出題元 */
export type QuizSource =
  | { kind: 'mode'; mode: QuizMode }
  | { kind: 'review' }
  | { kind: 'custom'; ids: string[] };

export type StatusFilter = 'all' | 'unanswered' | 'weak' | 'slow';
export type SortKey = 'id' | 'accuracy' | 'time' | 'last';

export interface ListFilter {
  status: StatusFilter;
  difficulty: Difficulty | 'all';
  category: string | 'all';
  sort: SortKey;
}

// ---------------------------------------------------------------------------
// 熟語の暗記モード
// ---------------------------------------------------------------------------

export interface Idiom {
  id: string;
  /** 同じ語を扱うクイズ問題のID */
  questionId: string;
  word: string;
  reading: string;
  meaning: string;
  difficulty: Difficulty;
  /** 空欄［　］入りの例文。穴埋めに使えないものは null */
  cloze: string | null;
  synonym: string | null;
  antonym: string | null;
}

/** 1: 忘れた / 2: あいまい / 3: 思い出せた / 4: 余裕 */
export type Grade = 1 | 2 | 3 | 4;

/** 何を思い出させるか。meaning: 語→意味 / word: 意味→語 / cloze: 例文→語 */
export type PromptKind = 'meaning' | 'word' | 'cloze';

/** 語ごとの記憶状態。first / last / due は学習日の通し番号 */
export interface MemoryCard {
  /** 思い出せる確率が90%に落ちるまでの日数 */
  stability: number;
  /** 覚えにくさ（1〜10） */
  difficulty: number;
  first: number;
  last: number;
  due: number;
  reps: number;
  lapses: number;
}

export interface MemoryStore {
  newPerDay: number;
  cards: Record<string, MemoryCard>;
}

// ---------------------------------------------------------------------------
// 非言語のすきま時間ドリル
// ---------------------------------------------------------------------------

/** 暗記カードの種類 */
export type DeckId = 'idiom' | 'formula' | 'phrase';

/** 端末に保存する、クイズ以外の学習記録 */
export interface Learning {
  idiom: MemoryStore;
  formula: MemoryStore;
  drills: DrillStats;
  phrases: Phrase[];
  phrase: MemoryStore;
}

/** 利用者が追加する英語フレーズ */
export interface Phrase {
  id: string;
  en: string;
  ja: string;
  /** 使う場面。なければ空文字 */
  scene: string;
  difficulty: Difficulty;
  /** 追加した学習日 */
  added: number;
}

/** mental: 暗算 / setup: 立式 */
export type DrillType = 'mental' | 'setup';

export interface DrillQuestion {
  /** 問題の型（例: "percent", "profit"） */
  kind: string;
  kindLabel: string;
  prompt: string;
  options: string[];
  answerIndex: number;
  /** 各選択肢の値。同じ値の誤答が混ざっていないことの確認に使う */
  values: number[];
  /** 解説。立式ドリルでは「考え方」 */
  explanation: string;
  /** 立式ドリルの詳しい解説 */
  guide?: DrillGuide;
  targetSec: number;
}

export interface DrillGuide {
  /** 式の立て方（この問題の数値を使った手順） */
  steps: string[];
  /** 次に同じ型の問題を見分けるコツ */
  point: string;
  /** 選択肢ごとの、違う理由。正解の位置は空文字 */
  notes: string[];
}

/** 型ごとの成績。キーは "mental:percent" のように種類と型をつないだもの */
export type DrillStats = Record<string, { attempts: number; correct: number; totalTimeSec: number }>;

export interface FormulaCard {
  id: string;
  topic: string;
  difficulty: Difficulty;
  /** 問い方の候補。復習のたびに順に切り替える */
  fronts: string[];
  formula: string;
  tip: string;
}
