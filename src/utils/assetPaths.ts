import type { TimelineData } from '../types/timeline';

// Built-in images are stored with root-relative URLs in existing Firebase projects.
// Only these bundled resources need to be rebased for a Pages project subdirectory.
const BUILT_IN = /^\/(?:src\/assets\/|space\/|assets\/aistudio\/|fonts\/|lenta\.svg(?:$|\?))/;

function appBase(): string {
  // The Node-based tests have no Vite import.meta.env.
  return typeof import.meta.env === 'undefined' ? '/' : import.meta.env.BASE_URL;
}

function prefix(base: string): string {
  return base.replace(/\/+$/, '');
}

export function toPortableAssetUrl(url: string, base = appBase()): string {
  const root = prefix(base);
  if (!root || !url.startsWith(root + '/')) return url;
  const pathname = url.slice(root.length);
  return BUILT_IN.test(pathname) ? pathname : url;
}

export function assetUrl(url: string, base = appBase()): string {
  const portable = toPortableAssetUrl(url, base);
  return BUILT_IN.test(portable) ? prefix(base) + portable : portable;
}

export function withAppAssetUrls(timeline: TimelineData, base = appBase()): TimelineData {
  const resolve = (url: string) => assetUrl(url, base);
  return {
    ...timeline,
    introImage: resolve(timeline.introImage),
    look: { ...timeline.look, backgroundImage: resolve(timeline.look.backgroundImage) },
    stories: timeline.stories.map((story) => ({
      ...story,
      media: story.media.map((item) => ({ ...item, url: resolve(item.url) })),
    })),
  };
}
