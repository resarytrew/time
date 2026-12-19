import { test, expect } from './offline';

for (const scenario of ['events', 'intervals']) {
  test('modernism poster with ' + scenario, async ({ page }) => {
    await page.goto('/tests/browser/poster.html');
    const png = await page.evaluate(async (scenario) => {
      const dataPath = '/src/data/demoTimeline.ts';
      const posterPath = '/src/utils/exportPoster.ts';
      const { createDemoTimeline }: typeof import('../../src/data/demoTimeline') = await import(dataPath);
      const { renderPoster }: typeof import('../../src/utils/exportPoster') = await import(posterPath);
      const t = createDemoTimeline();
      if (scenario === 'intervals') t.stories = [];
      else {
        t.stories = t.stories.slice(0, 5);
        if (!t.stories[0] || !t.stories[1]) throw new Error('Expected two demo stories');
        t.stories[1].startDate = t.stories[0].startDate;
        t.stories[1].title = 'Длинная подпись второго события, которое произошло в тот же день';
      }
      const { blob } = await renderPoster(t, 'modernism', new AbortController().signal, {
        scale: { noImages: true },
      });
      for (const font of ['700 46px Oswald', '800 24px Manrope']) {
        if (!(await document.fonts.load(font, 'АЯAa123')).length) throw Error(font);
      }
      const bitmap = await createImageBitmap(blob);
      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = Math.round((320 * bitmap.height) / bitmap.width);
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      return canvas.toDataURL().slice('data:image/png;base64,'.length);
    }, scenario);
    expect(Buffer.from(png, 'base64')).toMatchSnapshot('modernism-' + scenario + '.png', {
      maxDiffPixelRatio: 0.015,
    });
  });
}
