import data from '../data/idioms.json';
import type { Difficulty, Idiom } from '../types';

const BLANK = '［　］';

function toIdiom(raw: (typeof data)[number]): Idiom {
  // 例文の末尾に「＝類義語」「⇔対義語」が付いていることがある
  const [, sentence = '', mark, related] = (raw.example ?? '').match(/^([^＝⇔]*)(?:([＝⇔])(.+))?$/) ?? [];
  // 「［　］する」だけの例文は、穴埋めにしても手がかりにならない
  const usable = sentence.includes(BLANK) && sentence !== `${BLANK}する`;
  return {
    id: raw.id,
    questionId: raw.id.replace('idiom-', 'jukugo_'),
    word: raw.word,
    reading: raw.reading,
    // 「（※…要確認）」は元データ作成時のメモなので表示しない
    meaning: raw.meaning.replace(/（※[^）]*）/g, ''),
    difficulty: raw.difficulty as Difficulty,
    cloze: usable ? sentence : null,
    synonym: mark === '＝' ? related : null,
    antonym: mark === '⇔' ? related : null,
  };
}

export const IDIOMS: Idiom[] = data.map(toIdiom);

export const fillBlank = (text: string, word: string): string => text.split(BLANK).join(word);
