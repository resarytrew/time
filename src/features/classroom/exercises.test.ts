import { itemAt } from '../../utils/array';
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Story, TimelineDate } from '../../types/timeline';
import { dateToDecimalYear, yearDate } from '../../domain/time/calendar';
import { ambiguous, dateLabel, difference, distinctPool, initialSlots, place, sample } from './exercises';

function story(id: number, startDate: TimelineDate = yearDate(id)): Story {
  return {
    id: String(id),
    startDate,
    endDate: null,
    sortKey: dateToDecimalYear(startDate),
    title: 'Событие ' + id,
    media: [],
    timelineId: 'test',
    authorId: 'guest',
    intro: '',
    body: '',
    categoryId: 'test',
    tags: [],
    link: '',
  };
}
const events = Array.from({ length: 8 }, (_, i) => story(i + 1));

test('Порядок — хронология начинается с пустой шкалы, допускает перестановку и возврат карточек', () => {
  const original = structuredClone(events);
  const slots = initialSlots('order', events, () => 0.99);
  assert.deepEqual(slots.slice(0, 8), Array(8).fill(null));
  assert.notDeepEqual(slots.slice(8), events);
  const filled = place(place(slots, 8, 0, 'order'), 9, 1, 'order');
  const swapped = place(filled, 1, 0, 'order');
  assert.equal(itemAt(swapped, 0), itemAt(slots, 9));
  assert.equal(itemAt(swapped, 1), itemAt(slots, 8));
  assert.equal(itemAt(place(swapped, 1, 8, 'order'), 8), itemAt(slots, 8));
  assert.equal(place(swapped, 0, -1, 'order'), swapped);
  assert.equal(itemAt(slots, 0), null);
  assert.deepEqual(events, original);
});

test('Ошибка — для каждого размера и исходной позиции ровно одна карточка смещена на две позиции или больше', () => {
  for (let size = 4; size <= 8; size++) {
    const original = events.slice(0, size);
    for (let i = 0; i < size; i++) {
      const values = [(i + 0.1) / size, 0.75];
      const slots = initialSlots('mistake', original, () => values.shift()!);
      const moved = slots.filter((s, k) => Math.abs(original.indexOf(s!) - k) >= 2);
      assert.deepEqual(moved, [itemAt(original, i)]);
      assert.deepEqual(place(slots, slots.indexOf(itemAt(original, i)), i, 'mistake'), original);
    }
  }
});

test('Исключаются совпадающие и пересекающиеся даты, в том числе годы и месяцы с неполной точностью', () => {
  const year = story(1, yearDate(1961));
  const month = story(2, { ...yearDate(1961), month: 4 });
  const day = story(3, { ...month.startDate, day: 12 });
  const next = story(4, { ...month.startDate, day: 13 });
  const same = story(5, day.startDate);
  const all = [year, month, day, next, same];
  assert.ok(ambiguous([day, month]));
  assert.ok(ambiguous([year, day]));
  assert.ok(ambiguous([day, same]));
  assert.ok(!ambiguous([day, next]));
  assert.equal(distinctPool(all).length, 2);
  for (let i = 0; i < 20; i++) {
    const choice = sample(all, 5, 'mistake');
    assert.equal(choice.length, 2);
    assert.ok(!ambiguous(choice));
  }
  assert.equal(sample(all, 5, 'dates').length, 5);
  assert.equal(sample(all, 8, 'events').length, 5);
  assert.deepEqual(sample([], 2, 'earlier'), []);
});

test('Новая пара включает новое событие и не выходит за пределы выборки', () => {
  const pool = events.slice(0, 3);
  const pair = sample(pool, 2, 'earlier', pool.slice(0, 2));
  assert.equal(pair.length, 2);
  assert.equal(itemAt(pair, 1), itemAt(pool, 2));
  assert.equal(new Set(pair).size, 2);
});

test('До нашей эры, граница эр, неполные даты и високосные годы', () => {
  assert.equal(difference(yearDate(0), yearDate(1)), '1 год');
  assert.equal(difference(yearDate(-4), yearDate(-1)), '3 года');
  assert.equal(difference({ ...yearDate(0), month: 12, day: 31 }, { ...yearDate(1), month: 1, day: 1 }), '1 день');
  assert.equal(
    difference({ ...yearDate(1999), month: 12 }, { ...yearDate(2001), month: 1, day: 2 }),
    '1 год 1 месяц',
  );
  assert.equal(
    difference({ ...yearDate(2000), month: 2, day: 28 }, { ...yearDate(2000), month: 3, day: 1 }),
    '2 дня',
  );
  assert.equal(
    difference({ ...yearDate(2000), month: 2, day: 29 }, { ...yearDate(2001), month: 2, day: 28 }),
    '1 год',
  );
  assert.equal(
    difference({ ...yearDate(1998), month: 11, day: 20 }, { ...yearDate(2021), month: 12, day: 25 }),
    '23 года 1 месяц 5 дней',
  );
  assert.equal(
    dateLabel(story(0, { ...yearDate(0), month: 2, day: 3, formatOverride: 'yyyy' })),
    '03.02.1 до н.э.',
  );
});

test('Время сравнивается с общей точностью обеих дат', () => {
  const day = { ...yearDate(2020), month: 1, day: 1 };
  const hour = { ...day, hour: 8 };
  const minute = { ...hour, minute: 59 };
  const other = { ...day, hour: 9, minute: 2 };
  assert.ok(ambiguous([story(1, hour), story(2, minute)]));
  assert.ok(!ambiguous([story(1, hour), story(2, other)]));
  assert.equal(difference(hour, other), '1 ч');
  assert.equal(difference(minute, other), '3 мин');
});
