import { useEffect, useRef } from 'react';
import { createGlobe } from './globe.ts';
import './donut.css';

/** /donut: the dotted globe from wseem.com, in black, turning on its own. Nothing to set. */
export default function Donut() {
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    if (stage) return createGlobe(stage);
  }, []);

  return (
    <div className="donut">
      <div ref={stageRef} className="donut-globe" role="img" aria-label="A globe of black dots, turning" />
    </div>
  );
}
