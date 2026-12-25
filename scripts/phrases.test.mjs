import test from 'node:test';
import assert from 'node:assert/strict';
import { addPhrases, needsBackup, parsePhrases, sanitizePhrases } from '../src/lib/phrases.ts';

const DAY = 20000;

test('貼り付けた行を読み取り、順番の逆・番号・表の形式も受け付ける', () => {
  const { items, rest } = parsePhrases(
    [
      'Let me think. | 少し考えさせてください。 | 間をつなぐとき',
      '1. 別の言い方で？｜Could you rephrase that?',
      '|---|---|---|',
      '| Sounds good. | いいですね。 | 同意 |',
      'これは読めない行',
      '',
    ].join('\r\n'),
  );
  assert.deepEqual(items, [
    { en: 'Let me think.', ja: '少し考えさせてください。', scene: '間をつなぐとき' },
    { en: 'Could you rephrase that?', ja: '別の言い方で？', scene: '' },
    { en: 'Sounds good.', ja: 'いいですね。', scene: '同意' },
  ]);
  assert.deepEqual(rest, ['これは読めない行']);
});

test('登録済みと貼り付け内の重複は追加しない', () => {
  const item = (en) => ({ en, ja: '訳', scene: '' });
  const a = addPhrases([], [item('Let me think.')], DAY, 1);
  const b = addPhrases(a.list, [item('let me think'), item('I see.'), item('I see!')], DAY, 2);
  assert.deepEqual([b.added, b.skipped, b.list.length], [1, 2, 2]);
  assert.equal(new Set(b.list.map((p) => p.id)).size, 2);
});

test('保存データは往復しても変わらず、壊れたものだけを捨てる', () => {
  const { list } = addPhrases([], [{ en: 'I see.', ja: 'なるほど。', scene: '' }], DAY, 1);
  assert.deepEqual(sanitizePhrases(JSON.parse(JSON.stringify(list))), list);
  assert.deepEqual(sanitizePhrases([...list, null, { id: 'x', en: 'a' }, list[0]]), list);
  for (const bad of [undefined, null, {}, 'x']) assert.equal(sanitizePhrases(bad), null);
});

test('バックアップの案内は、前回か最初の追加から30日後に出る', () => {
  const { list } = addPhrases([], [{ en: 'I see.', ja: 'なるほど。', scene: '' }], DAY, 1);
  assert.equal(needsBackup([], DAY + 99, null), false);
  assert.equal(needsBackup(list, DAY + 29, null), false);
  assert.equal(needsBackup(list, DAY + 30, null), true);
  assert.equal(needsBackup(list, DAY + 40, DAY + 30), false);
});
