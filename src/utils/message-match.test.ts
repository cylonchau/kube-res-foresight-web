import assert from 'node:assert/strict';
import test from 'node:test';
import { formatMatcher, templateTranslator } from './message-match.ts';
import { MESSAGE_TEMPLATES } from './message-templates.ts';

test('a format is read back verb by verb', () => {
  const { match } = formatMatcher('%d of %d steps of %q (%.0f%%): %w');
  assert.deepEqual(match('3 of 12 steps of "cpu" (25%): timeout: no answer'), [
    '3',
    '12',
    '"cpu"',
    '25',
    'timeout: no answer'
  ]);
  assert.equal(match('three of 12 steps of "cpu" (25%): x'), null);
});

test('the format with more fixed words is tried first', () => {
  const say = templateTranslator(
    [
      ['%s failed', '{1} 失败'],
      ['the backtest of %s failed', '{1} 的回测失败']
    ],
    captured => captured
  );
  assert.equal(say('the backtest of ewma failed'), 'ewma 的回测失败');
  assert.equal(say('collect failed'), 'collect 失败');
  assert.equal(say('all is well'), null);
});

test('every template uses only the placeholders its message has', () => {
  for (const [format, words] of MESSAGE_TEMPLATES) {
    const verbs = (format.match(/%%|%[-+#0-9.*]*[a-zA-Z]/g) || []).filter(v => v !== '%%').length;
    for (const m of words.matchAll(/\{(\d)\}/g)) assert.ok(Number(m[1]) <= verbs, `${format} -> ${words}`);
    assert.match(words, /[一-龥]/, format);
  }
});
