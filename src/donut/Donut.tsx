import { useEffect, useRef } from 'react';
import { createDonut } from './donut.ts';
import './donut.css';

/** /donut: the dotted globe from wseem.com, in black, becoming a donut to drag round. */
export default function Donut() {
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    if (stage) return createDonut(stage);
  }, []);

  return (
    <div className="donut">
      <div
        ref={stageRef}
        className="donut-stage"
        role="img"
        aria-label="A donut of black dots racing round it in lanes. Drag it, or use the arrow keys, to turn it."
        tabIndex={0}
      />
    </div>
  );
}
