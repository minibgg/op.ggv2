import { useEffect, useState } from "react";
import { MOTION } from "./motionSetting";

const OPTIONS = [
  { value: MOTION.OFF, label: "Off", text: "No snow, just the dot grid." },
  {
    value: MOTION.CALM,
    label: "Calm",
    text: "Less snow, no blinking lights, no vortex.",
  },
  {
    value: MOTION.FULL,
    label: "Blizzard",
    text: "Full snowfall. Hold the mouse on the side of the page to spin a vortex.",
  },
];

// Ёлочная игрушка на гирлянде: открывает выбор режима анимации фона.
// Положение (left/top или угол экрана) выставляет цикл отрисовки AsciiBackground через anchorRef.
export function GarlandBauble({ anchorRef, motion, onChange }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e) => {
      if (!anchorRef.current?.contains(e.target)) setOpen(false);
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, anchorRef]);

  const current = OPTIONS.find((o) => o.value === motion) ?? OPTIONS[2];

  return (
    <div
      ref={anchorRef}
      className={`garlandBauble ${motion === MOTION.FULL ? "isSwaying" : ""}`}
    >
      <button
        type="button"
        className="garlandBaubleBall"
        aria-expanded={open}
        aria-label="Background animation settings"
        onClick={() => setOpen((o) => !o)}
      >
        <span className="garlandBaubleThread" aria-hidden="true">
          |
        </span>
        <span className="garlandBaubleOrnament" aria-hidden="true">
          (*)
        </span>
      </button>

      {open && (
        <div
          className="garlandBaublePopover"
          role="dialog"
          aria-label="Background animation"
        >
          <p className="garlandBaubleTitle">Background animation</p>
          <div className="garlandBaubleSeg" role="radiogroup">
            {OPTIONS.map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={motion === o.value}
                onClick={() => onChange(o.value)}
              >
                {o.label}
              </button>
            ))}
          </div>
          <p className="garlandBaubleText">{current.text}</p>
          <small className="garlandBaubleNote">Saved in this browser</small>
        </div>
      )}
    </div>
  );
}
