import assert from 'node:assert/strict';
import test from 'node:test';
import { createDemoTimeline } from '../data/demoTimeline';
import { assetUrl, toPortableAssetUrl, withAppAssetUrls } from './assetPaths';

test('built-in image URLs are rebased on Pages and unchanged on root deployments', () => {
  assert.equal(assetUrl('/space/mir.webp', '/time/'), '/time/space/mir.webp');
  assert.equal(assetUrl('/src/assets/images/space_intro_banner_1797132490315.jpg', '/time/'),
    '/time/src/assets/images/space_intro_banner_1797132490315.jpg');
  assert.equal(assetUrl('/lenta.svg', '/time/'), '/time/lenta.svg');
  assert.equal(assetUrl('/space/mir.webp', '/'), '/space/mir.webp');
  assert.equal(assetUrl('https://example.com/image.jpg', '/time/'), 'https://example.com/image.jpg');
  assert.equal(assetUrl('/user-uploads/custom.jpg', '/time/'), '/user-uploads/custom.jpg');
});

test('asset URLs stay portable when cloud projects are saved from GitHub Pages', () => {
  assert.equal(toPortableAssetUrl('/time/space/mir.webp', '/time/'), '/space/mir.webp');
  assert.equal(toPortableAssetUrl('/time/src/assets/images/example.jpg', '/time/'),
    '/src/assets/images/example.jpg');
  assert.equal(toPortableAssetUrl('https://example.com/image.jpg', '/time/'), 'https://example.com/image.jpg');
  assert.equal(assetUrl('/time/space/mir.webp', '/time/'), '/time/space/mir.webp');
  const pages = withAppAssetUrls(createDemoTimeline(), '/time/');
  assert.equal(pages.introImage.startsWith('/time/src/assets/'), true);
  assert.ok(pages.stories.some((story) => story.media.some((media) => media.url.startsWith('/time/'))));
  assert.deepEqual(withAppAssetUrls(pages, '/time/'), pages);
});
