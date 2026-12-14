import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dateToDecimalYear,
  coordinateDate,
  validDate,
  shiftDate,
  yearDate,
  daysInYear,
  fromHistoricalYear,
  toHistoricalYear,
} from './calendar';
import { pixelAt, timeAt, timeViewport, panViewport, zoomViewport } from './TimeViewport';
import { buildAxisColumns } from '../../utils/timelineMath';
import { formatDecimalYearIndicator } from '../../utils/dateUtils';

test('continuous astronomical years preserve minutes across eras, centuries and leap years', () => {
  for (const y of [-999999, -400, -100, -43, -1, 0, 1, 4, 100, 400, 1900, 2000, 100000]) {
    const leap = daysInYear(y) === 366;
    assert.equal(validDate({ ...yearDate(y), month: 2, day: 29 }), leap);
    for (const [month, day] of [
      [1, 1],
      [2, leap ? 29 : 28],
      [3, 1],
      [12, 31],
    ]) {
      const date = { ...yearDate(y), month, day, hour: 23, minute: 59 };
      assert.deepEqual(coordinateDate(dateToDecimalYear(date)), date);
    }
    assert.equal(fromHistoricalYear(toHistoricalYear(y)), y);
  }
  assert.equal(dateToDecimalYear({ year: 1, era: 'BC' }), 0);
  assert.equal(dateToDecimalYear({ year: 1, era: 'AD' }), 1);
  assert.equal(formatDecimalYearIndicator(0, 100), '1 до н.э.');
  assert.equal(formatDecimalYearIndicator(-43, 100), '44 до н.э.');
  assert.deepEqual(shiftDate({ era: 'BC', year: 1, day: 31, month: 12 }, 1 / 366, 1), {
    era: 'AD',
    year: 1,
    month: 1,
    day: 1,
  });
  assert.deepEqual(shiftDate({ era: 'BC', year: 1, day: 29, month: 2 }, 1, 80), {
    era: 'AD',
    year: 1,
    month: 2,
    day: 28,
  });
});
test('axis boundaries are real months and year zero never renders', () => {
  const columns = buildAxisColumns(0, 1, 16);
  assert.equal(columns.find((c) => c.label === 'Мар')?.startYear, 60 / 366);
  assert.ok(columns.some((c) => c.label === '1 до н.э.'));
  assert.ok(!buildAxisColumns(-3, 4).some((c) => c.label === '0'));
});
test('viewport scale, pan, cursor anchoring and inverse conversions are immutable', () => {
  const v = Object.freeze(timeViewport(0, 100, 800));
  assert.equal(v.scale, 8);
  assert.equal(panViewport(v, 80).center, -10);
  for (const anchor of [0, 1, 210, 400, 799, 800]) {
    const next = zoomViewport(v, 2, anchor);
    assert.equal(next.scale, 16);
    assert.equal(timeAt(next, anchor), timeAt(v, anchor));
    assert.equal(pixelAt(next, timeAt(v, anchor)), anchor);
    assert.deepEqual(zoomViewport(next, 0.5, anchor), v);
  }
  assert.throws(() => timeViewport(0, 0, 20), RangeError);
  assert.throws(() => zoomViewport(v, -1, 0), RangeError);
});
