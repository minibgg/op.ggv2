import { useEffect, useRef, useState } from "react";
import { RankColor } from "../../service";
import { MOTION, SNOW_COLOR } from "./motionSetting";
import "./PullCord.css";

const MODES = [
  { value: MOTION.OFF, label: "Off", text: "No snow, just the dot grid." },
  {
    value: MOTION.CALM,
    label: "Calm",
    text: "Less snow, steady lights, no vortex.",
  },
  {
    value: MOTION.FULL,
    label: "Blizzard",
    text: "Full snowfall. Hold the mouse on the side of the page to spin a vortex.",
  },
];

const SNOW_COLORS = [
  { value: SNOW_COLOR.WHITE, label: "White" },
  { value: SNOW_COLOR.RANK, label: "Rank color" },
];

// Без открытого профиля у ранга нет цвета — показываем нейтральный серый
const NO_RANK_DOT = "#8d929b";

// Остальные цвета: цвета рангов по порядку от Iron до Challenger и свой цвет
const RANK_SWATCHES = [
  "IRON",
  "BRONZE",
  "SILVER",
  "GOLD",
  "PLATINUM",
  "EMERALD",
  "DIAMOND",
  "MASTER",
  "GRANDMASTER",
  "CHALLENGER",
].map((tier) => ({
  tier,
  name: tier[0] + tier.slice(1).toLowerCase(),
  hex: RankColor[tier].toLowerCase(),
}));

const DEFAULT_CUSTOM_COLOR = "#9fd8ff";

// Натяжение шнурка (px): первые DEAD_ZONE ничего не делают, дальше каждые ZONE_STEP — следующий режим
const DEAD_ZONE = 22;
const ZONE_STEP = 30;
// Дальше этого шнурок тянется туже
const MAX_PULL = 95;
// Короткий клик слегка дёргает шнурок
const TUG_PULL = 14;

function zoneFor(pull) {
  if (pull < DEAD_ZONE) return null;
  if (pull < DEAD_ZONE + ZONE_STEP) return MOTION.FULL;
  if (pull < DEAD_ZONE + ZONE_STEP * 2) return MOTION.CALM;
  return MOTION.OFF;
}

// Перезапуск CSS-анимации на элементе
function replayClass(el, className) {
  if (!el) return;
  el.classList.remove(className);
  void el.offsetWidth;
  el.classList.add(className);
}

// Шнурок-выключатель на правой гирлянде: тянешь вниз — выбираешь режим анимации фона,
// ярлычок открывает меню с режимами и цветом снега.
// Положение (left/top или правый верхний угол) выставляет цикл отрисовки AsciiBackground через anchorRef.
export function PullCord({
  anchorRef,
  motion,
  onMotionChange,
  snowColor,
  rankColor,
  onSnowColorChange,
}) {
  const [open, setOpen] = useState(false);
  const [pull, setPull] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startYRef = useRef(null);
  const pullRef = useRef(0);
  const draggedRef = useRef(false);
  const ringRef = useRef(null);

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

  const current = MODES.find((m) => m.value === motion) ?? MODES[2];
  const isCustomColor =
    snowColor.startsWith("#") &&
    !RANK_SWATCHES.some((s) => s.hex === snowColor);
  const activeZone = dragging ? zoneFor(pull) : null;

  const changeMotion = (value) => {
    if (value === motion) return;
    onMotionChange(value);
    replayClass(ringRef.current, "isRinging");
  };

  const cycleMotion = () => changeMotion((motion + 2) % 3);

  const updatePull = (value) => {
    pullRef.current = value;
    setPull(value);
  };

  const handlePointerDown = (e) => {
    if (e.button !== 0) return;
    startYRef.current = e.clientY;
    draggedRef.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updatePull(0);
  };

  const handlePointerMove = (e) => {
    if (startYRef.current == null) return;
    const dy = Math.max(0, e.clientY - startYRef.current);
    if (dy > 4) draggedRef.current = true;
    updatePull(dy < MAX_PULL ? dy : MAX_PULL + (dy - MAX_PULL) * 0.25);
  };

  const handleRelease = () => {
    if (startYRef.current == null) return;
    startYRef.current = null;
    setDragging(false);

    if (draggedRef.current) {
      const zone = zoneFor(pullRef.current);
      if (zone != null) changeMotion(zone);
      updatePull(0);
    } else {
      // Короткий клик — маленький рывок и следующий режим по кругу
      cycleMotion();
      updatePull(TUG_PULL);
      setTimeout(() => updatePull(0), 80);
    }
    // После рывка шнурок раскачивается и затухает
    replayClass(anchorRef.current, "isSwinging");
  };

  const handleClick = (e) => {
    // Enter / Space с клавиатуры (у кликов мышью detail >= 1, их обработал pointerup)
    if (e.detail === 0) cycleMotion();
  };

  const handleKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      changeMotion(Math.max(MOTION.OFF, motion - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      changeMotion(Math.min(MOTION.FULL, motion + 1));
    }
  };

  const className = ["pullCord", dragging && "isDragging", open && "isOpen"]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      ref={anchorRef}
      className={className}
      onAnimationEnd={(e) => {
        if (e.animationName === "pullCordSwing") {
          e.currentTarget.classList.remove("isSwinging");
        }
      }}
    >
      <div
        className={`pullCordRope ${dragging ? "" : "isSpringing"}`}
        style={{ "--pull": `${pull}px` }}
        aria-hidden="true"
      />

      <button
        type="button"
        className="pullCordHandle"
        role="slider"
        aria-label="Background animation, pull down"
        aria-valuemin={MOTION.OFF}
        aria-valuemax={MOTION.FULL}
        aria-valuenow={motion}
        aria-valuetext={current.label}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handleRelease}
        onPointerCancel={handleRelease}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
      >
        <span
          ref={ringRef}
          className={`pullCordRing ${motion === MOTION.OFF ? "isOff" : ""}`}
          onAnimationEnd={(e) => e.currentTarget.classList.remove("isRinging")}
        >
          o
        </span>
      </button>

      <div
        className={`pullCordScale ${dragging ? "isShown" : ""}`}
        aria-hidden="true"
      >
        {[MOTION.FULL, MOTION.CALM, MOTION.OFF].map((value) => (
          <span key={value} className={activeZone === value ? "isActive" : ""}>
            {MODES[value].label.toLowerCase()} —
          </span>
        ))}
      </div>

      <button
        type="button"
        className="pullCordTag"
        aria-expanded={open}
        aria-label="Background settings"
        onClick={() => setOpen((o) => !o)}
      >
        [{current.label.toLowerCase()}{" "}
        <span className="pullCordPips">
          {"●".repeat(motion)}
          {"○".repeat(MOTION.FULL - motion)}
        </span>
        ]
      </button>

      {open && (
        <div
          className="pullCordPopover"
          role="dialog"
          aria-label="Background settings"
        >
          <p className="pullCordTitle">Background animation</p>
          <div className="pullCordSeg" role="radiogroup">
            {MODES.map((m) => (
              <button
                key={m.value}
                type="button"
                role="radio"
                aria-checked={motion === m.value}
                onClick={() => changeMotion(m.value)}
              >
                {m.label}
              </button>
            ))}
          </div>
          <p className="pullCordText">{current.text}</p>

          <p className="pullCordLabel">Snow color</p>
          <div
            className="pullCordSeg"
            role="radiogroup"
            aria-label="Snow color"
          >
            {SNOW_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                role="radio"
                aria-checked={snowColor === c.value}
                onClick={() => onSnowColorChange(c.value)}
              >
                <span
                  className="pullCordDot"
                  style={{
                    "--dot":
                      c.value === SNOW_COLOR.WHITE
                        ? "#ffffff"
                        : rankColor || NO_RANK_DOT,
                  }}
                  aria-hidden="true"
                />
                {c.label}
              </button>
            ))}
          </div>
          {snowColor === SNOW_COLOR.RANK && !rankColor && (
            <p className="pullCordText">
              Open a ranked profile to see its color.
            </p>
          )}
          <div className="pullCordSwatches" aria-label="Other snow colors">
            {RANK_SWATCHES.map((s) => (
              <button
                key={s.tier}
                type="button"
                className="pullCordSwatch"
                aria-pressed={snowColor === s.hex}
                aria-label={s.name}
                title={s.name}
                style={{ "--swatch": s.hex }}
                onClick={() => onSnowColorChange(s.hex)}
              />
            ))}
            <label
              className={`pullCordSwatch isCustom ${isCustomColor ? "isSelected" : ""}`}
              title="Custom color"
              style={isCustomColor ? { "--swatch": snowColor } : undefined}
            >
              <input
                type="color"
                aria-label="Custom snow color"
                value={isCustomColor ? snowColor : DEFAULT_CUSTOM_COLOR}
                onChange={(e) =>
                  onSnowColorChange(e.target.value.toLowerCase())
                }
              />
            </label>
          </div>
          <small className="pullCordNote">Saved in this browser</small>
        </div>
      )}
    </div>
  );
}
