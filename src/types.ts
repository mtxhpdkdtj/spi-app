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
