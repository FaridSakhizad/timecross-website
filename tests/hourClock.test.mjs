import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import {
  HOURS,
  INITIAL_CLOCK_INPUT,
  changeClockField,
  format24h,
  get12hParts,
  getClockFieldsTime,
  parseClockInput,
  setClockFieldsTime,
  settleClockField,
} from '../src/pages/hourClock.ts';

const time = (hour, minute = 0) => ({ hour, minute });

test('a 24-hour time is read with or without minutes and separators', () => {
  assert.deepEqual(parseClockInput('16:00'), time(16));
  assert.deepEqual(parseClockInput(' 16 '), time(16));
  assert.deepEqual(parseClockInput('9.30'), time(9, 30));
  assert.deepEqual(parseClockInput('1630'), time(16, 30));
  assert.deepEqual(parseClockInput('930'), time(9, 30));
  assert.deepEqual(parseClockInput('16h30'), time(16, 30));
  assert.deepEqual(parseClockInput('16 h'), time(16));
  assert.deepEqual(parseClockInput('16 Uhr'), time(16));
  assert.deepEqual(parseClockInput('00:00'), time(0));
  assert.deepEqual(parseClockInput('24:00'), time(0));
});

test('a 12-hour time is read with AM/PM as our languages write it', () => {
  assert.deepEqual(parseClockInput('4 pm'), time(16));
  assert.deepEqual(parseClockInput('4PM'), time(16));
  assert.deepEqual(parseClockInput('4:30 p. m.'), time(16, 30));
  assert.deepEqual(parseClockInput('4:30 p.m.'), time(16, 30));
  assert.deepEqual(parseClockInput('9a'), time(9));
  assert.deepEqual(parseClockInput('4 пп'), time(16));
  assert.deepEqual(parseClockInput('12 am'), time(0));
  assert.deepEqual(parseClockInput('12:15 AM'), time(0, 15));
  assert.deepEqual(parseClockInput('12 pm'), time(12));
});

test('anything else is not a time', () => {
  for (const input of ['', 'abc', '25', '24:30', '16:75', '13 pm', '0 am', '4 xm', '4:3', '12345', '-4']) {
    assert.equal(parseClockInput(input), null, input);
  }
});

test('a time is shown in both formats', () => {
  assert.equal(format24h(time(9, 5)), '09:05');
  assert.deepEqual(get12hParts(time(0)), { time: '12:00', period: 'am' });
  assert.deepEqual(get12hParts(time(9, 5)), { time: '9:05', period: 'am' });
  assert.deepEqual(get12hParts(time(12)), { time: '12:00', period: 'pm' });
  assert.deepEqual(get12hParts(time(23, 59)), { time: '11:59', period: 'pm' });
  assert.deepEqual(parseClockInput(INITIAL_CLOCK_INPUT), time(16));
});

test('every language says every hour of the table', () => {
  const localesDir = new URL('../src/i18n/locales/', import.meta.url);

  for (const fileName of readdirSync(localesDir).filter((name) => name.endsWith('.json'))) {
    const { spoken } = JSON.parse(readFileSync(new URL(fileName, localesDir), 'utf8')).hourClock;

    assert.deepEqual(Object.keys(spoken).map(Number), [...HOURS], fileName);
    assert.ok(Object.values(spoken).every((text) => text.trim()), fileName);
  }
});

test('either field of the converter writes the other one, in its own format', () => {
  const formats = {
    h24: format24h,
    h12: (clockTime) => {
      const { time: clock, period } = get12hParts(clockTime);

      return `${clock} ${period === 'am' ? 'a. m.' : 'p. m.'}`;
    },
  };
  const start = { h24: '16:00', h12: '4:00 p. m.', edited: 'h24' };
  const typedIn12 = changeClockField(start, 'h12', '9:30 pm', formats);

  assert.deepEqual(typedIn12, { h24: '21:30', h12: '9:30 pm', edited: 'h12' });
  assert.deepEqual(getClockFieldsTime(typedIn12), time(21, 30));
  // Left, the field takes its own format.
  assert.deepEqual(settleClockField(typedIn12, 'h12', formats), { h24: '21:30', h12: '9:30 p. m.', edited: 'h12' });

  // Until it can be read, the other field keeps the last time.
  const halfTyped = changeClockField(typedIn12, 'h24', '2', formats);

  assert.equal(halfTyped.h12, '2:00 a. m.');
  assert.deepEqual(changeClockField(halfTyped, 'h24', '25', formats), { h24: '25', h12: '2:00 a. m.', edited: 'h24' });
  assert.equal(getClockFieldsTime({ h24: '25', h12: '2:00 a. m.', edited: 'h24' }), null);

  // A time in the other format is read too, and settles into the field's own.
  const pmIn24 = changeClockField(start, 'h24', '4 pm', formats);

  assert.equal(pmIn24.h12, '4:00 p. m.');
  assert.equal(settleClockField(pmIn24, 'h24', formats).h24, '16:00');
  assert.deepEqual(settleClockField({ ...pmIn24, h24: 'x' }, 'h24', formats).h24, 'x');

  // A time from the phone's picker sets both.
  assert.deepEqual(setClockFieldsTime(time(0, 15), formats), { h24: '00:15', h12: '12:15 a. m.', edited: 'h24' });
});
