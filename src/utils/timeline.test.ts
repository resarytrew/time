import { itemAt } from './array';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dateToDecimalYear,
  formatDecimalYearIndicator,
  formatTimelineDate,
  parseSmartDateInput,
} from './dateUtils';
import { getPrimaryImage, parseInlineLinks, parseVideoUrl } from './mediaUtils';
import {
  buildAxisColumns,
  computeVisibleSpan,
  exportTimelineToCsv,
  layoutStories2D,
  layoutStories3D,
} from './timelineMath';
import type { Category, MediaItem, Story, TimelineData } from '../types/timeline';

test('parseSmartDateInput parses English, Russian, slash, ISO, and BC formats', () => {
  assert.deepEqual(parseSmartDateInput('14 Oct 1066'), {
    day: 14,
    month: 10,
    year: 1066,
    era: 'AD',
  });
  assert.deepEqual(parseSmartDateInput('14/10/1066'), {
    day: 14,
    month: 10,
    year: 1066,
    era: 'AD',
  });
  assert.deepEqual(parseSmartDateInput('1066-10-14'), {
    day: 14,
    month: 10,
    year: 1066,
    era: 'AD',
  });
  assert.deepEqual(parseSmartDateInput('12 апреля 1961'), {
    day: 12,
    month: 4,
    year: 1961,
    era: 'AD',
  });
  assert.deepEqual(parseSmartDateInput('44 BC'), {
    day: null,
    month: null,
    year: 44,
    era: 'BC',
  });
  assert.deepEqual(parseSmartDateInput('100 до н.э.'), {
    day: null,
    month: null,
    year: 100,
    era: 'BC',
  });
  assert.deepEqual(parseSmartDateInput('1957'), {
    day: null,
    month: null,
    year: 1957,
    era: 'AD',
  });
});

test('formatTimelineDate renders only specified date parts cleanly in Russian', () => {
  assert.equal(formatTimelineDate({ year: 1961, month: 4, day: 12, era: 'AD' }), '12 апреля 1961');
  assert.equal(formatTimelineDate({ year: 1961, month: 4, day: null, era: 'AD' }), 'Апрель 1961');
  assert.equal(formatTimelineDate({ year: 44, month: null, day: null, era: 'BC' }), '44 до н.э.');
  assert.equal(
    formatTimelineDate({ year: 1961, month: 4, day: 12, era: 'AD', hour: 9, minute: 7 }),
    '12 апреля 1961, 09:07'
  );
  assert.equal(
    formatTimelineDate({ year: 1961, month: 4, day: 12, era: 'AD', formatOverride: 'dd.MM.yyyy' }),
    '12.04.1961'
  );
});

test('dateToDecimalYear maintains strict chronological order across BC and AD', () => {
  const bc = dateToDecimalYear({ year: 44, month: 3, day: 15, era: 'BC' });
  const ad1 = dateToDecimalYear({ year: 1066, month: 10, day: 14, era: 'AD' });
  const ad2 = dateToDecimalYear({ year: 1961, month: 4, day: 12, era: 'AD' });
  assert.ok(bc < 0);
  assert.ok(bc < ad1);
  assert.ok(ad1 < ad2);
  assert.equal(formatDecimalYearIndicator(1961.28, 8), 'Апрель 1961');
});

test('mediaUtils selects lowest-index image as primary and parses YouTube/Vimeo/direct videos', () => {
  const media: MediaItem[] = [
    { id: '1', type: 'image', url: '/img-b.jpg', caption: 'B', index: 5 },
    { id: '2', type: 'video', url: 'https://youtu.be/dQw4w9WgXcQ', caption: 'YT', index: 0 },
    { id: '3', type: 'image', url: '/img-a.jpg', caption: 'A', index: 1 },
  ];
  assert.equal(getPrimaryImage(media)?.url, '/img-a.jpg');

  const yt = parseVideoUrl('https://www.youtube.com/watch?v=abc123XYZ');
  assert.equal(yt?.provider, 'youtube');
  assert.equal(yt?.embedUrl, 'https://www.youtube.com/embed/abc123XYZ?rel=0');

  const vimeo = parseVideoUrl('https://vimeo.com/12345678');
  assert.equal(vimeo?.provider, 'vimeo');
  assert.equal(vimeo?.embedUrl, 'https://player.vimeo.com/video/12345678');

  const avi = parseVideoUrl('https://cdn.example.com/clip.avi');
  assert.equal(avi?.provider, 'direct');

  const segs = parseInlineLinks('Читайте [подробнее](https://example.com) здесь.');
  assert.equal(segs.length, 3);
  assert.equal(itemAt(segs, 1).type, 'link');
  assert.equal(itemAt(segs, 1).href, 'https://example.com');
});

test('timelineMath builds non-overlapping lanes, 3D projection, and valid CSV', () => {
  const span = computeVisibleSpan(70, 45);
  assert.ok(span > 2 && span < 70);

  const cols = buildAxisColumns(1957, 1970);
  assert.ok(cols.length >= 5 && cols.length <= 25);

  const cats: Category[] = [{ id: 'c1', title: 'Запуски', color: '#7c5cbf' }];
  const stories: Story[] = [
    {
      id: 's1',
      timelineId: 't1',
      authorId: 'u1',
      title: 'Событие 1',
      intro: 'Описание 1',
      body: '',
      startDate: { year: 1961, month: 4, day: 12, era: 'AD' },
      endDate: null,
      sortKey: dateToDecimalYear({ year: 1961, month: 4, day: 12, era: 'AD' }),
      categoryId: 'c1',
      tags: ['космос'],
      link: '',
      media: [],
    },
    {
      id: 's2',
      timelineId: 't1',
      authorId: 'u1',
      title: 'Событие 2',
      intro: 'Описание 2',
      body: '',
      startDate: { year: 1961, month: 5, day: 1, era: 'AD' },
      endDate: null,
      sortKey: dateToDecimalYear({ year: 1961, month: 5, day: 1, era: 'AD' }),
      categoryId: 'c1',
      tags: [],
      link: '',
      media: [],
    },
  ];

  const placed2D = layoutStories2D(stories, cats, 1957, 1970, 'standard', 'normal', '#7c5cbf');
  assert.equal(placed2D.length, 2);
  assert.notEqual(itemAt(placed2D, 0).lane, itemAt(placed2D, 1).lane, 'Close stories must separate into distinct vertical lanes');

  const placed3D = layoutStories3D(stories, cats, 1961.2, 10, '#7c5cbf');
  assert.equal(placed3D.length, 2);
  assert.ok(itemAt(placed3D, 0).scale > 0.3 && itemAt(placed3D, 1).scale > 0.3);

  const tl: TimelineData = {
    id: 't1',
    ownerId: 'u1',
    ownerName: 'Автор',
    title: 'Тест',
    intro: '',
    about: '',
    introImage: '',
    opensAt: 'first',
    startYear: 1955,
    endYear: 2025,
    privacy: 'public',
    groupEditEnabled: false,
    look: {
      viewMode: '2d',
      layout: 'standard',
      backgroundColor: '#563c7a',
      backgroundImage: '',
      primaryColor: '#8d65c9',
      spacing: 'normal',
      zoom: 35,
      panel3dAngle: 55,
      panel3dDepth: 1,
    },
    settings: {
      language: 'ru',
      fontFamily: 'manrope',
      dateFormat: 'auto',
      showMinimap: true,
      showZoomControls: true,
      showSearch: true,
      show3dButton: true,
      classicEditor: false,
    },
    categories: cats,
    periods: [],
    processes: [],
    stories,
  };

  const csv = exportTimelineToCsv(tl);
  assert.ok(csv.includes('Событие 1'));
  assert.ok(csv.includes('Запуски'));
});
