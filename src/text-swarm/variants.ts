import type { Variant } from '../morph/variants';
export { VARIANTS, type Variant } from '../morph/variants';

// The five Geist Pixel typefaces the text can swarm into and morph between. They
// share one bitmap per character and differ only in how a pixel is drawn; those
// shapes, and the morphs between them, are the ones /morph uses.

const NAMES: Record<Variant, string> = {
  square: 'Square',
  triangle: 'Triangle',
  circle: 'Circle',
  grid: 'Grid',
  line: 'Line',
};

export const variantLabel = (v: Variant) => NAMES[v];
/** The font's family name. */
export const fontFamily = (v: Variant) => `Geist Pixel ${NAMES[v]}`;
export const fontFile = (v: Variant) => `GeistPixel-${NAMES[v]}.woff2`;
