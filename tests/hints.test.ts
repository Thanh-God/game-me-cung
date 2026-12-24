import { expect, it } from 'vitest';
import { HINT } from '../src/config';
import { Hints } from '../src/core/Hints';

const LIGHT = { lead: false, warn: false };

it('lần đầu chỉ nói hướng, nhấn lại trong thời hạn thì dẫn đường', () => {
  const h = new Hints();
  expect(h.ask(10, true)).toEqual(LIGHT);
  expect(h.used).toBe(false);
  expect(h.ask(10 + HINT.again - 0.1, true)).toEqual({ lead: true, warn: true });
  expect(h.used).toBe(true);
});

it('để quá thời hạn thì lại bắt đầu từ gợi ý nhẹ', () => {
  const h = new Hints();
  h.ask(10, true);
  expect(h.ask(10 + HINT.again, true)).toEqual(LIGHT);
  expect(h.used).toBe(false);
});

it('có tiến triển thì lần hỏi sau là gợi ý nhẹ cho mục tiêu mới', () => {
  const h = new Hints();
  h.ask(10, true);
  h.forget();
  expect(h.ask(11, true)).toEqual(LIGHT);
  expect(h.used).toBe(false);
});

it('đã bị giới hạn sao rồi thì được dẫn đường ngay và không nhắc lại', () => {
  const h = new Hints();
  h.ask(0, true);
  h.ask(1, true);
  h.forget();
  expect(h.ask(500, true)).toEqual({ lead: true, warn: false });
});

it('mục tiêu ở ngay gần thì không dẫn đường và không mất sao', () => {
  const h = new Hints();
  h.ask(0, false);
  expect(h.ask(1, false)).toEqual(LIGHT);
  expect(h.used).toBe(false);
});

it('chỉ giới hạn sao khi đã nhờ dẫn đường', () => {
  const h = new Hints();
  h.ask(0, true);
  expect([1, 2, 3].map((s) => h.cap(s as 1 | 2 | 3))).toEqual([1, 2, 3]);
  h.ask(1, true);
  expect([1, 2, 3].map((s) => h.cap(s as 1 | 2 | 3))).toEqual([1, 2, HINT.maxStars]);
});
