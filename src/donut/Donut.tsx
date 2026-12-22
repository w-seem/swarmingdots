import { useEffect, useRef, useState } from 'react';
import { createDonut, type Shape } from './donut.ts';
import './donut.css';

const SHAPES = [
  ['globe', 'Globe'],
  ['donut', 'Donut'],
] as const;

/**
 * /donut: the dotted globe from wseem.com, in black, becoming a donut to drag round, and a switch
 * between the two under it: wseem.com's globe mark, and its twin.
 */
export default function Donut() {
  const stageRef = useRef<HTMLDivElement>(null);
  const showRef = useRef<(shape: Shape) => void>(() => {});
  const [shape, setShape] = useState<Shape>('globe');

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const { show, remove } = createDonut(stage, setShape);
    showRef.current = show;
    return remove;
  }, []);

  return (
    <div className="donut">
      <div
        ref={stageRef}
        className="donut-stage"
        role="img"
        aria-label={`A ${shape} of black dots, turning. Drag it, or use the arrow keys, to turn it yourself.`}
        tabIndex={0}
      />
      <fieldset className="donut-switch" data-shape={shape}>
        <legend className="donut-legend">Shape</legend>
        {SHAPES.map(([value, label]) => (
          <label key={value} title={label}>
            <input
              type="radio"
              name="shape"
              aria-label={label}
              checked={shape === value}
              onChange={() => showRef.current(value)}
              // Clicked (not changed by keyboard, which has no click count): the arrow keys go back to turning it.
              onClick={(e) => e.detail > 0 && stageRef.current?.focus({ preventScroll: true })}
            />
            <span className={`donut-mark is-${value}`} aria-hidden="true" />
          </label>
        ))}
      </fieldset>
    </div>
  );
}
