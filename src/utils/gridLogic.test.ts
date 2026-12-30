import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GRID,
  analyse,
  formatClock,
  makeReading,
  trueCurrents,
} from './gridLogic';

const zeroNoise = () => 0.5;

test('trueCurrents computes exact rational currents summing to 18 A', () => {
  const currents = trueCurrents();
  assert.deepEqual(currents, [4, 6, 5, 3]);
  const total = currents.reduce((a, b) => a + b, 0);
  assert.equal(total, 18);
});

test('normal grid passes KCL check with no culprit', () => {
  const reading = makeReading('none', zeroNoise);
  const result = analyse(reading);
  assert.equal(result.detected, false);
  assert.equal(result.culprit, null);
  assert.equal(result.backup, null);
  assert.equal(result.candidates.length, 0);
  assert.ok(Math.abs(result.delta) <= GRID.TOL);
});

test('fakeReading attack on House 3 is detected and isolated with physics backup', () => {
  const reading = makeReading('fakeReading', zeroNoise, 3);
  const result = analyse(reading);
  assert.equal(result.detected, true);
  assert.equal(result.culprit, 3);
  assert.ok(Math.abs(result.delta - 4.0) < 1e-9);
  assert.equal(result.backup?.current, 5);
  assert.equal(result.candidates[0].id, 3);
  assert.ok(result.candidates[0].score < 1e-9);

  const billedSum = result.billing.reduce((a, b) => a + b.current, 0);
  assert.equal(billedSum, 18);
  assert.equal(result.billing[2].backup, true);
  assert.equal(result.billing[0].backup, false);
});

test('fakeShutdown attack on House 2 is detected and isolated correctly', () => {
  const reading = makeReading('fakeShutdown', zeroNoise, 2);
  const result = analyse(reading);
  assert.equal(result.detected, true);
  assert.equal(result.culprit, 2);
  assert.equal(reading.meters[1].claim, 'claims breaker open');
  assert.equal(reading.meters[1].reported, 0);
  assert.ok(Math.abs(result.delta - 6.0) < 1e-9);
  assert.equal(result.backup?.current, 6);
  assert.equal(result.billing[1].backup, true);
  assert.equal(result.billing[1].current, 6);
});

test('over-reporting spoofing attack is also caught via negative delta', () => {
  const reading = makeReading('none', zeroNoise);
  reading.meters[0] = {
    ...reading.meters[0],
    reported: 9.0,
    power: GRID.V * 9.0,
  };
  const result = analyse(reading);
  assert.equal(result.detected, true);
  assert.equal(result.culprit, 1);
  assert.ok(Math.abs(result.delta + 5.0) < 1e-9);
  assert.equal(result.billing[0].backup, true);
  assert.equal(result.billing[0].current, 4);
});

test('formatClock pads hours, minutes, and seconds cleanly', () => {
  assert.equal(formatClock(0), '00:00:00');
  assert.equal(formatClock(65.9), '00:01:05');
  assert.equal(formatClock(3661), '01:01:01');
  assert.equal(formatClock(-5), '00:00:00');
});
