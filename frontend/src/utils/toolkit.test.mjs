import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateMathExpression } from './toolkitUtils.ts';

const cases = (list) => {
  for (const [expr, want] of list) {
    assert.ok(Math.abs(evaluateMathExpression(expr) - want) < 1e-9, `${expr} should be ${want}, got ${evaluateMathExpression(expr)}`);
  }
};

test('the calculator accepts commas in big numbers', () => {
  cases([
    ['1,000+5', 1005],
    ['1,00,000 * 2', 200000],
    ['12,34,567.5', 1234567.5],
    ['sqrt(1,000,000)', 1000],
    ['max(1,200)', 200],
    ['pow(2,100)', 2 ** 100],
    ['max((1,000), 5)', 1000],
  ]);
  assert.throws(() => evaluateMathExpression('1,00'));
  assert.throws(() => evaluateMathExpression('1,0000'));
});

test('the calculator understands percent and remainder', () => {
  cases([
    ['200+10%', 220],
    ['200-10%', 180],
    ['200 + -10%', 180],
    ['1,000 + 18%', 1180],
    ['200*10%', 20],
    ['50%', 0.5],
    ['200+10%+10%', 242],
    ['200 + 10%*50', 205],
    ['(100+100)+(5+5)%', 220],
    ['100/50%', 200],
    ['7 % 3', 1],
    ['10 % (4)', 2],
    ['2+3*4^2', 50],
  ]);
});
