export type Context = CanvasRenderingContext2D;
export type Photo = HTMLCanvasElement;
export const sans = 'Manrope, sans-serif';
export const display = 'Oswald, Impact, sans-serif';
export const slab = '"Roboto Slab", Georgia, serif';

export function block(
  ctx: Context,
  text: string,
  width: number,
  size: number,
  weight = 800,
  family = sans,
  leading = 1.16,
  stretch = 1,
) {
  const font = weight + ' ' + size + 'px ' + family;
  ctx.font = font;
  const lines: string[] = [];
  let line = '';
  const fits = (s: string) => ctx.measureText(s).width * stretch <= width;
  for (const word of text.trim().split(/[^\S\u00a0]+/)) {
    if (line && fits(line + ' ' + word)) {
      line += ' ' + word;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    if (fits(word)) line = word;
    else
      for (const char of word) {
        if (line && !fits(line + char)) {
          lines.push(line);
          line = '';
        }
        line += char;
      }
  }
  if (line) lines.push(line);
  // Condensed display faces need extra room for capitals with accents or descenders.
  const bounds = ctx.measureText(text);
  const step = Math.max(size * leading, bounds.actualBoundingBoxAscent + bounds.actualBoundingBoxDescent + size * 0.1);
  return {
    height: lines.length * step,
    draw(x: number, y: number, color: string, align: CanvasTextAlign = 'left') {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(stretch, 1);
      ctx.fillStyle = color;
      ctx.font = font;
      ctx.textAlign = align;
      ctx.textBaseline = 'middle';
      lines.forEach((s, i) => ctx.fillText(s, 0, (i + 0.5) * step));
      ctx.restore();
    },
  };
}

export function rect(ctx: Context, x: number, y: number, w: number, h: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

export function cover(ctx: Context, photo: Photo, x: number, y: number, w: number, h: number, radius = 0, focus = 0.5) {
  const scale = Math.max(w / photo.width, h / photo.height);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.clip();
  ctx.drawImage(
    photo,
    x + (w - photo.width * scale) / 2,
    y + (h - photo.height * scale) * focus,
    photo.width * scale,
    photo.height * scale,
  );
  ctx.restore();
}

// Downsample on arrival, so a long timeline doesn't keep all full-size photos in memory.
export function posterPhotos(signal: AbortSignal) {
  const requests = new Map<string, Promise<Photo | undefined>>();
  let skipped = 0;
  async function load(url: string, limit: number) {
    signal.throwIfAborted();
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const cancel = () => img.removeAttribute('src');
    signal.addEventListener('abort', cancel, { once: true });
    const timer = setTimeout(cancel, 6000);
    try {
      img.src = url;
      await img.decode();
      signal.throwIfAborted();
      const photo = document.createElement('canvas');
      const scale = Math.min(1, limit / Math.max(img.naturalWidth, img.naturalHeight));
      photo.width = Math.max(1, Math.round(img.naturalWidth * scale));
      photo.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = photo.getContext('2d')!;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, photo.width, photo.height);
      return photo;
    } catch {
      signal.throwIfAborted();
      skipped++;
      return undefined;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      cancel();
    }
  }
  return {
    get skipped() {
      return skipped;
    },
    async first(urls: string[], limit: number) {
      for (const url of urls) {
        if (!url) continue;
        if (!requests.has(url)) requests.set(url, load(url, limit));
        const photo = await requests.get(url);
        if (photo) return photo;
      }
    },
  };
}
