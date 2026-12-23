import { fontFamily, type Variant } from './variants';
import { PIXEL_EM, type WordData } from './words';

const CELL = 8; // canvas px per lattice step while sampling
const PAD = 2; // lattice steps of margin left of the letter
const COLS = 48; // widest single letter we expect, in lattice steps
// Headroom around the baseline: capitals reach 19 rows, descenders 4, accents and
// brackets a little further.
const ASC = 26;
const DESC = 8;

let scratch: CanvasRenderingContext2D | null = null;

function ctx(): CanvasRenderingContext2D {
  if (!scratch) {
    const c = document.createElement('canvas');
    c.width = COLS * CELL;
    c.height = (ASC + DESC) * CELL;
    scratch = c.getContext('2d', { willReadFrequently: true })!;
  }
  return scratch;
}

// Every face has the same dots in the same places, so a letter read from one is right for all, and
// a word is the same object whatever its face: changing the typeface never restarts its swarm.
const cache = new Map<string, { data: WordData | null; skipped: string[] }>();
const glyphCache = new Map<string, Glyph>();

/** One letter's dots, relative to its pen position, and how far it moves the pen. */
type Glyph = { cells: number[]; advance: number } | null;

// Where in a cell to look for ink: three quarters down, the one point every
// variant inks. Line's bars only cover the lower half of a cell.
const SAMPLE_Y = (CELL * 3) / 4;

/**
 * Reads a letter's dots out of the font itself: the letter is drawn on a canvas
 * at a size where one lattice step is CELL px, and a cell is a dot if it is
 * inked at SAMPLE_Y. A letter the font cannot draw comes back as null. Each
 * letter is read once, so a long word costs one canvas read per distinct
 * letter, not one per letter on every keystroke.
 */
function rasterizeGlyph(ch: string, variant: Variant): Glyph {
  // A letter found is kept for every face. One not found is only ruled out for this
  // face, in case its font had not really loaded.
  const missing = `${variant}:${ch}`;
  const known = glyphCache.get(ch) ?? glyphCache.get(missing);
  if (known !== undefined) return known;

  const g = ctx();
  g.font = `${CELL / PIXEL_EM}px "${fontFamily(variant)}"`;
  g.fillStyle = '#000';
  const w = g.canvas.width;
  const h = g.canvas.height;

  const advance = Math.round(g.measureText(ch).width / CELL);
  g.clearRect(0, 0, w, h);
  g.fillText(ch, PAD * CELL, ASC * CELL);
  const px = g.getImageData(0, 0, w, h).data;

  // A letter the font lacks is drawn by the browser in some other font. Real
  // glyphs only ink inside lattice cells (sample point inked, ink never outside
  // its cell), so reject a glyph whose ink mostly lies outside the cells it inks.
  const cells: number[] = [];
  for (let y = 0; y < ASC + DESC; y++) {
    for (let x = 0; x < COLS; x++) {
      if (px[((y * CELL + SAMPLE_Y) * w + x * CELL + CELL / 2) * 4 + 3] > 128) cells.push(x - PAD, y);
    }
  }
  let ink = 0;
  for (let i = 3; i < px.length; i += 4) if (px[i] > 128) ink++;
  let inCells = 0;
  for (let i = 0; i < cells.length; i += 2) {
    for (let dy = 0; dy < CELL; dy++) {
      for (let dx = 0; dx < CELL; dx++) {
        if (px[((cells[i + 1] * CELL + dy) * w + (cells[i] + PAD) * CELL + dx) * 4 + 3] > 128) inCells++;
      }
    }
  }
  const glyph = cells.length > 0 && inCells >= ink * 0.98 ? { cells, advance } : null;
  glyphCache.set(glyph ? ch : missing, glyph);
  return glyph;
}

/** A word's dots, built from its letters'. Letters the font cannot draw are skipped. */
function rasterizeWord(word: string, variant: Variant): { data: WordData | null; skipped: string[] } {
  const hit = cache.get(word);
  if (hit) return hit;

  const found: number[] = [];
  const glyphs: number[] = [];
  const skipped: string[] = [];
  let kept = '';
  let keptCount = 0;
  let origin = 0;

  for (const ch of word) {
    const glyph = rasterizeGlyph(ch, variant);
    if (!glyph) {
      skipped.push(ch);
      continue;
    }
    for (let i = 0; i < glyph.cells.length; i += 2) {
      found.push(origin + glyph.cells[i], glyph.cells[i + 1]);
      glyphs.push(keptCount);
    }
    kept += ch;
    keptCount++;
    origin += glyph.advance;
  }

  // What is left of a word with letters missing is a word of its own, and is looked up as one.
  if (skipped.length) return { data: kept ? rasterizeWord(kept, variant).data : null, skipped };

  let result: { data: WordData | null; skipped: string[] } = { data: null, skipped };
  if (found.length) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < found.length; i += 2) {
      minX = Math.min(minX, found[i]);
      maxX = Math.max(maxX, found[i]);
      minY = Math.min(minY, found[i + 1]);
      maxY = Math.max(maxY, found[i + 1]);
    }
    const cells = found.map((v, i) => (i % 2 === 0 ? v - minX : v - minY));
    result = {
      data: {
        text: kept,
        cols: maxX - minX + 1,
        rows: maxY - minY + 1,
        baseline: ASC - minY,
        inkLeft: minX,
        cells,
        glyphs,
      },
      skipped,
    };
  }
  cache.set(word, result);
  return result;
}

export type TextLayout = {
  /** Words per line, in reading order. */
  lines: WordData[][];
  /** Characters the font has no glyph for, left out of the layout. */
  skipped: string[];
};

export async function layoutText(text: string, variant: Variant): Promise<TextLayout> {
  await document.fonts.load(`${CELL / PIXEL_EM}px "${fontFamily(variant)}"`);
  const skipped = new Set<string>();
  const lines = text
    .split('\n')
    .map((line) =>
      line
        .split(/\s+/)
        .filter(Boolean)
        .flatMap((word) => {
          const r = rasterizeWord(word, variant);
          r.skipped.forEach((c) => skipped.add(c));
          return r.data ? [r.data] : [];
        }),
    )
    .filter((line) => line.length > 0);
  return { lines, skipped: [...skipped] };
}

/** A word, or one piece of a word that was too wide to sit on a line by itself. */
export type Piece = {
  word: WordData;
  /** Stable across re-fits, so a word that did not change keeps its animation. */
  key: string;
  /** Whether a space follows, i.e. this is the end of a word, not a break inside one. */
  gap: boolean;
};

/**
 * Breaks any word wider than `maxCols` dots into the fewest pieces that each fit,
 * cutting between letters. Words that already fit are passed through untouched,
 * the same object, so their swarm is not restarted when the width changes.
 */
export function fitLines(lines: WordData[][], maxCols: number, letterSpacing: number, variant: Variant): Piece[][] {
  return lines.map((line) =>
    line.flatMap((word, wi) => {
      const gap = wi < line.length - 1;
      const letters = Array.from(word.text);
      const wordCols = word.cols + (letters.length - 1) * letterSpacing;
      if (wordCols <= maxCols || letters.length < 2) return [{ word, key: `${wi}`, gap }];

      // Where each letter's ink starts and ends, in dots from the word's left edge.
      const lo = new Array<number>(letters.length).fill(Infinity);
      const hi = new Array<number>(letters.length).fill(-Infinity);
      for (let i = 0; i < word.glyphs.length; i++) {
        const x = word.cells[i * 2];
        lo[word.glyphs[i]] = Math.min(lo[word.glyphs[i]], x);
        hi[word.glyphs[i]] = Math.max(hi[word.glyphs[i]], x);
      }

      const pieces: Piece[] = [];
      for (let a = 0; a < letters.length; ) {
        let b = a;
        while (b + 1 < letters.length && hi[b + 1] - lo[a] + 1 + (b + 1 - a) * letterSpacing <= maxCols) b++;
        const text = letters.slice(a, b + 1).join('');
        const data = rasterizeWord(text, variant).data;
        if (data) pieces.push({ word: data, key: `${wi}.${a}`, gap: false });
        a = b + 1;
      }
      if (pieces.length) pieces[pieces.length - 1].gap = gap;
      return pieces;
    }),
  );
}
