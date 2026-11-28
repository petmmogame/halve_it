/**
 * Renders SVG artwork in Chrome and traces each picture's silhouette into a
 * puzzle outline. Needs Chrome and playwright-core (throwaway tooling, not a
 * project dependency).
 */
import { chromium } from 'playwright-core';
import type { Ring } from '../../src/shared/geometry';
import { keepPieces, toRings } from './outline';
import { outerOutlines } from '../../src/shared/trace';

const RENDER_SIZE = 384;
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

export type Tracer = { trace: (svg: string) => Promise<Ring[]>; close: () => Promise<void> };

export const openTracer = async (): Promise<Tracer> => {
  const browser = await chromium.launch({ executablePath: CHROME });
  const page = await browser.newPage();
  await page.setContent(`<canvas width="${RENDER_SIZE}" height="${RENDER_SIZE}"></canvas>`);

  /** The picture's alpha channel, one byte per pixel. */
  const alphaOf = async (svg: string): Promise<Uint8Array> => {
    const bytes: number[] = await page.evaluate(
      async ({ markup, size }) => {
        const img = new Image();
        img.src = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(markup)))}`;
        await img.decode();
        const ctx = document.querySelector('canvas')?.getContext('2d');
        if (!ctx) throw new Error('No canvas');
        ctx.clearRect(0, 0, size, size);
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);
        return Array.from({ length: size * size }, (_, k) => data[k * 4 + 3] ?? 0);
      },
      { markup: svg, size: RENDER_SIZE }
    );
    return Uint8Array.from(bytes);
  };

  return {
    // Any pixel that is not see-through counts as part of the silhouette.
    trace: async (svg) => {
      const filled = (await alphaOf(svg)).map((a) => (a >= 40 ? 1 : 0));
      return toRings(keepPieces(outerOutlines(filled, RENDER_SIZE).map((loop) => [loop])));
    },
    close: () => browser.close(),
  };
};
