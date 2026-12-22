import { useState, useSyncExternalStore } from 'react';
import ColorPicker from './ColorPicker';
import DotSwarmText from './DotSwarmText';
import VariantPicker from './VariantPicker';
import { fontFile, type Variant } from './variants';
import { PIXEL_EM } from './words';
import './intro.css';

// Matches the phone breakpoint in intro.css.
const PHONE = '(max-width: 760px)';
const subscribe = (onChange: () => void) => {
  const query = window.matchMedia(PHONE);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};
const isPhone = () => window.matchMedia(PHONE).matches;

// Dots of 2px and 1.5px, so they land on whole pixels on most screens and the letters stay even.
const TITLE_SIZE = 2 / PIXEL_EM;
const TITLE_SIZE_PHONE = 1.5 / PIXEL_EM;

/**
 * What Swarming Dots is and who made it. Only the title swarms: every word is
 * a canvas of its own, so a paragraph of them stalls a slow machine, and dots
 * at reading size are too fine to read. The bar at the bottom changes the
 * title's typeface (which swarms it again) and the page's colours (at once).
 */
export default function Intro() {
  const fontSize = useSyncExternalStore(subscribe, isPhone) ? TITLE_SIZE_PHONE : TITLE_SIZE;
  const [variant, setVariant] = useState<Variant>('circle');
  const [background, setBackground] = useState('#ffffff');
  const [color, setColor] = useState('#111111');

  return (
    <div className="intro" style={{ background, color }}>
      <div className="intro-body">
        <DotSwarmText
          as="h1"
          text="Swarming Dots"
          fontSize={fontSize}
          anchor="top-left"
          variant={variant}
          color={color}
          fontUrl={`/fonts/${fontFile(variant)}`}
        />
        <p className="intro-text">
          A text component for React. Words arrive as a swarm of dots: each one starts as a block, its dots cross into
          the letters of Geist Pixel, and real, selectable text takes their place.
        </p>
        <p className="intro-text">
          Set the size, spacing, colours and where the swarm starts in the editor, then copy the component into your own
          project, or hand a prompt to your AI assistant.
        </p>
        <p className="intro-byline">
          by Waseem
          <a href="https://x.com/wseemye" target="_blank" rel="noreferrer">
            Twitter
          </a>
          <a href="https://www.linkedin.com/in/wseem" target="_blank" rel="noreferrer">
            LinkedIn
          </a>
        </p>
      </div>
      <div className="intro-bar" role="group" aria-label="Try it">
        <span className="visually-hidden" id="intro-typeface">
          Typeface
        </span>
        <VariantPicker value={variant} onChange={setVariant} labelledBy="intro-typeface" />
        <span className="intro-bar-rule" aria-hidden="true" />
        <div className="intro-dials">
          <ColorPicker shape="dial" label="Background" value={background} onChange={setBackground} />
          <ColorPicker shape="dial" label="Text color" value={color} onChange={setColor} />
        </div>
      </div>
    </div>
  );
}
