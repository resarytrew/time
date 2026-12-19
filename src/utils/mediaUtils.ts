import type { MediaItem } from '../types/timeline';

export interface ParsedVideoSource {
  provider: 'youtube' | 'vimeo' | 'direct';
  embedUrl: string;
  originalUrl: string;
}

/**
 * Parses YouTube, Vimeo, or direct video URLs (including .mp4, .webm, .avi)
 * into safe embeddable sources.
 */
export function parseVideoUrl(url: string): ParsedVideoSource | null {
  const trimmed = url.trim();
  if (!trimmed) return null;

  // YouTube standard, short, or embed URLs
  const ytMatch = trimmed.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,15})/
  );
  if (ytMatch) {
    return {
      provider: 'youtube',
      embedUrl: `https://www.youtube.com/embed/${ytMatch[1]}?rel=0`,
      originalUrl: trimmed,
    };
  }

  // Vimeo URLs
  const vimeoMatch = trimmed.match(/vimeo\.com\/(?:video\/)?(\d{5,15})/);
  if (vimeoMatch) {
    return {
      provider: 'vimeo',
      embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}`,
      originalUrl: trimmed,
    };
  }

  // Direct video URLs (.mp4, .webm, .ogg, .avi, etc.)
  if (/^(https?:\/\/|\/)/i.test(trimmed)) {
    return {
      provider: 'direct',
      embedUrl: trimmed,
      originalUrl: trimmed,
    };
  }

  return null;
}

/**
 * Returns the primary image for a story card:
 * "Параметр «Индекс» задает порядок: изображение с наименьшим номером является основным изображением статьи."
 */
export function getPrimaryImage(media: MediaItem[]): MediaItem | null {
  const images = media
    .filter((m) => m.type === 'image' && m.url.trim().length > 0)
    .sort((a, b) => a.index - b.index);
  return images[0] ?? null;
}

export function getSortedMedia(media: MediaItem[]): MediaItem[] {
  return [...media].sort((a, b) => a.index - b.index);
}

export interface TextSegment {
  type: 'text' | 'link';
  text: string;
  href?: string;
}

/**
 * Safely parses markdown-style links `[link text](https://example.com)`
 * into structured segments without ever using raw HTML injection.
 */
export function parseInlineLinks(paragraph: string): TextSegment[] {
  const segments: TextSegment[] = [];
  const regex = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(paragraph)) !== null) {
    if (!match[1] || !match[2]) continue;
    if (match.index > lastIndex) {
      segments.push({
        type: 'text',
        text: paragraph.slice(lastIndex, match.index),
      });
    }
    segments.push({
      type: 'link',
      text: match[1],
      href: match[2],
    });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < paragraph.length) {
    segments.push({
      type: 'text',
      text: paragraph.slice(lastIndex),
    });
  }

  return segments;
}

export function isSafeHttpUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
