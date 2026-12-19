import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateExpression, sampleFunction, validateExpression } from './mathParser';

test('evaluates polynomial and implicit multiplication expressions', () => {
  assert.equal(evaluateExpression('x^2 - 4', 3), 5);
  assert.equal(evaluateExpression('y = 2x + 3', 4), 11);
  assert.equal(evaluateExpression('f(x) = (x+1)(x-1)', 5), 24);
  assert.equal(evaluateExpression('-x^2', 3), -9);
});

test('evaluates trigonometric and constant expressions accurately', () => {
  assert.ok(Math.abs(evaluateExpression('sin(pi/2)', 0) - 1) < 1e-9);
  assert.ok(Math.abs(evaluateExpression('2cos(0) + ln(e)', 0) - 3) < 1e-9);
  assert.ok(Math.abs(evaluateExpression('sqrt(16) + abs(-5)', 0) - 9) < 1e-9);
});

test('validates malformed expressions cleanly without throwing', () => {
  assert.equal(validateExpression('2*x + 1').valid, true);
  assert.equal(validateExpression('').valid, false);
  assert.equal(validateExpression('sin(x').valid, false);
  assert.equal(validateExpression('unknownFn(x)').valid, false);
});

test('sampleFunction splits discontinuous curves like 1/x around asymptote', () => {
  const segments = sampleFunction('1/x', -4, 4, -5, 5, 100);
  assert.ok(segments.length >= 2, 'Expected 1/x to break into at least two continuous branches');
});
