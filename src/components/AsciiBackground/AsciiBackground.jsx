import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRankTheme } from "../../context/RankThemeContext";
import { PullCord } from "./PullCord";
import {
  SNOW_COLOR,
  MOTION,
  loadMotion,
  loadSnowColor,
  saveMotion,
  saveSnowColor,
} from "./motionSetting";
import "./AsciiBackground.css";

// Сетка символов
const CHAR_W = 8;
const CHAR_H = 11;

// Плотность снега: площадь боковых полей (px²) на одну снежинку и пределы количества
const AREA_PER_FLAKE = 2600;
const MIN_FLAKES = 30;
const MAX_FLAKES = 220;

// Сугробы: максимальная высота в строках, прирост от одной снежинки и скорость таяния
const MAX_DRIFT_ROWS = 14;
const DRIFT_GROWTH = 0.3;
const DRIFT_MELT_FACTOR = 0.99994;
const DRIFT_MELT_STEP = 0.00008;
// Доля предела у границы контента: у края экрана сугроб в полную высоту
const DRIFT_NEAR_CONTENT = 0.15;

// Гирлянда: ширина одного провиса, его глубина и отступ от верха
const GARLAND_SPAN = 70;
const GARLAND_SAG = 26;
const GARLAND_TOP = 6;
// Поле уже этого — гирлянду не рисуем, игрушка уходит в угол экрана
const MIN_GUTTER = 70;

// Вихрь вокруг курсора
const VORTEX_RADIUS = 150;
const VORTEX_RING = 45;
const VORTEX_SPIN = 3.2;
const VORTEX_FLING = 7;

const AMBER_RGB = "242, 166, 90";
const WHITE_RGB = "245, 250, 255";
const WHITE_HEX = "#ffffff";

// Цвет по умолчанию, если ранга нет — небесно-голубой (#4aa8f8).
// Тема может переопределить его через --snow-default (зимой — белый)
const DEFAULT_BLUE_HEX = "#4aa8f8";

// Цвета фона, которые задаёт тема (index.css): снег без ранга, тёплая лампочка гирлянды
// и красить ли снег в цвет ранга в режиме auto
function readThemeColors() {
  const style = getComputedStyle(document.documentElement);
  const value = (name) => style.getPropertyValue(name).trim();
  return {
    snowDefault: value("--snow-default") || DEFAULT_BLUE_HEX,
    garlandWarm: value("--garland-warm") || AMBER_RGB,
    followsRank: value("--snow-follows-rank") !== "0",
  };
}
const DEFAULT_BLUE_RGB = { r: 74, g: 168, b: 248 };

function hexToRgb(hex) {
  if (!hex || typeof hex !== "string") {
    return { ...DEFAULT_BLUE_RGB };
  }
  const clean = hex.replace("#", "").trim();
  if (clean.length === 6) {
    const r = parseInt(clean.substring(0, 2), 16);
    const g = parseInt(clean.substring(2, 4), 16);
    const b = parseInt(clean.substring(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return { r, g, b };
    }
  }
  return { ...DEFAULT_BLUE_RGB };
}

// Случайная точка в одном из боковых полей, пропорционально их ширине
function randomGutterX(left, right) {
  const leftW = Math.max(left[1] - left[0], 0);
  const rightW = Math.max(right[1] - right[0], 0);
  if (leftW + rightW <= 0) return -100;
  const r = Math.random() * (leftW + rightW);
  return r < leftW ? left[0] + r : right[0] + (r - leftW);
}

function createFlake(left, right, height, initial = false) {
  const x = randomGutterX(left, right);
  // depth: 0 — дальняя (мелкая, бледная, медленная), 1 — ближняя
  const depth = Math.random();
  return {
    x,
    bx: x, // базовая x, вокруг которой снежинка покачивается
    y: initial ? Math.random() * height : -10 - Math.random() * 40,
    vy: 0.25 + depth * 0.7,
    amp: 6 + Math.random() * 16,
    freq: 0.6 + Math.random() * 1.2,
    phase: Math.random() * Math.PI * 2,
    size: depth > 0.82 ? 3 : depth > 0.45 ? 2 : 1,
    alpha: 0.35 + depth * 0.6,
    kx: 0, // импульс после вихря
    ky: 0,
  };
}

// Ширина одного провиса гирлянды на отрезке [x0, x1]
function garlandSpan(x0, x1) {
  const n = Math.max(1, Math.round((x1 - x0) / GARLAND_SPAN));
  return (x1 - x0) / n;
}

function garlandY(x, x0, span) {
  const u = ((x - x0) % span) / span;
  return Math.sin(u * Math.PI) * GARLAND_SAG + GARLAND_TOP;
}

const snapX = (x) => Math.round(x / CHAR_W) * CHAR_W;
const snapY = (y) => Math.round(y / CHAR_H) * CHAR_H;

function drawGarland(ctx, x0, x1, t, rgb, animated, warmRgb = AMBER_RGB) {
  if (x1 - x0 < MIN_GUTTER) return;
  const span = garlandSpan(x0, x1);

  // Провод
  ctx.fillStyle = "rgba(150, 160, 175, 0.45)";
  for (let x = x0; x <= x1; x += CHAR_W) {
    const u = ((x - x0) % span) / span;
    ctx.fillText(u < 0.06 ? "+" : "~", snapX(x), snapY(garlandY(x, x0, span)));
  }

  // Лампочки на четверти и трёх четвертях каждого провиса
  const colors = [rgb, WHITE_RGB, warmRgb];
  const count = Math.round((x1 - x0) / span);
  let idx = 0;
  for (let k = 0; k < count; k++) {
    for (const u of [0.25, 0.75]) {
      idx++;
      const bx = x0 + span * (k + u);
      const by = snapY(garlandY(bx, x0, span)) + CHAR_H;
      const color =
        colors[(idx + (animated ? Math.floor(t * 1.5) : 0)) % colors.length];
      const on = !animated || Math.sin(t * 3 + idx * 1.7) > -0.3;

      ctx.globalAlpha = on ? 1 : 0.3;
      ctx.fillStyle = `rgb(${color})`;
      if (on && animated) {
        ctx.shadowColor = `rgb(${color})`;
        ctx.shadowBlur = 10;
      }
      ctx.fillText(on ? "@" : "o", snapX(bx), by);
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }
  }
}

export function AsciiBackground() {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const cordRef = useRef(null);
  const { rankColor } = useRankTheme();
  const rankColorRef = useRef(rankColor);
  const [motion, setMotion] = useState(loadMotion);
  const motionRef = useRef(motion);
  // Сохранённый выбор цвета снега (white / rank) или null — тогда решает тема:
  // зимой белый, иначе цвет ранга
  const [savedSnowColor, setSavedSnowColor] = useState(loadSnowColor);
  const [themeFollowsRank] = useState(() => readThemeColors().followsRank);
  const snowColor =
    savedSnowColor ?? (themeFollowsRank ? SNOW_COLOR.RANK : SNOW_COLOR.WHITE);
  const snowColorRef = useRef(snowColor);

  useEffect(() => {
    rankColorRef.current = rankColor;
  }, [rankColor]);

  useEffect(() => {
    motionRef.current = motion;
  }, [motion]);

  useEffect(() => {
    snowColorRef.current = snowColor;
  }, [snowColor]);

  const changeMotion = (value) => {
    setMotion(value);
    saveMotion(value);
  };

  const changeSnowColor = (value) => {
    setSavedSnowColor(value);
    saveSnowColor(value);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let animationFrameId;
    let isVisible = true;
    let t = 0;
    let frame = 0;
    let lastMotion = null;
    let lastCordKey = "";

    const mouse = { x: -1000, y: -1000, hasMouse: false };
    let isMouseDown = false;

    let themeColors = readThemeColors();
    // Белый снег, цвет ранга SoloQ игрока (без ранга — цвет темы по умолчанию)
    // или выбранный в меню цвет (#rrggbb)
    const snowTarget = () => {
      const choice = snowColorRef.current;
      if (choice === SNOW_COLOR.RANK) {
        return rankColorRef.current || themeColors.snowDefault;
      }
      return choice === SNOW_COLOR.WHITE ? WHITE_HEX : choice;
    };
    const currentRgb = hexToRgb(snowTarget());

    const leftBounds = [0, 300];
    const rightBounds = [1500, 1900];
    let flakes = [];
    let heights = [];
    let driftHills = [];

    const rootEl = document.getElementById("root");

    const getSafeZone = () => {
      const rootRect = rootEl?.getBoundingClientRect();
      return {
        rootRect,
        safeLeft: rootRect ? rootRect.left - 12 : width * 0.2,
        safeRight: rootRect ? rootRect.right + 12 : width * 0.8,
      };
    };

    // Склон сугроба: 1 у края экрана, DRIFT_NEAR_CONTENT у контента сайта
    const edgeFactor = (x) => {
      let u; // 0 — край экрана, 1 — граница контента
      if (x <= leftBounds[1]) {
        u = leftBounds[1] > 0 ? x / leftBounds[1] : 1;
      } else if (x >= rightBounds[0]) {
        const gutter = width - rightBounds[0];
        u = gutter > 0 ? (width - x) / gutter : 1;
      } else {
        return 0;
      }
      u = Math.min(Math.max(u, 0), 1);
      return 1 - (1 - DRIFT_NEAR_CONTENT) * Math.pow(u, 1.3);
    };

    // Предел высоты колонки в строках
    const driftCap = (i) =>
      MAX_DRIFT_ROWS * (driftHills[i] ?? 1) * edgeFactor(i * CHAR_W);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      ctx.font =
        '9px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace';
      ctx.textBaseline = "top";

      const { safeLeft, safeRight } = getSafeZone();
      leftBounds[1] = Math.max(safeLeft, 0);
      rightBounds[0] = Math.min(safeRight, width);
      rightBounds[1] = width;

      const gutterArea =
        (leftBounds[1] - leftBounds[0] + rightBounds[1] - rightBounds[0]) *
        height;
      const count = Math.min(
        MAX_FLAKES,
        Math.max(MIN_FLAKES, Math.round(gutterArea / AREA_PER_FLAKE)),
      );
      flakes = Array.from({ length: count }, () =>
        createFlake(leftBounds, rightBounds, height, true),
      );

      // Небольшие холмы поверх общего склона (85–100% предела),
      // чтобы выросший сугроб не был идеально ровным
      const columns = Math.ceil(width / CHAR_W) + 1;
      const hillPhase = Math.random() * Math.PI * 2;
      driftHills = Array.from(
        { length: columns },
        (_, i) => 0.925 + 0.075 * Math.sin(i * 0.12 + hillPhase),
      );

      // Стартовые сугробы, чтобы фон не начинался с пустого низа
      heights = Array.from(
        { length: columns },
        (_, i) => driftCap(i) * (0.35 + Math.random() * 0.1),
      );
      lastCordKey = "";
    };

    // Снег падает в сугроб: колонка растёт, соседние чуть меньше
    const land = (x, amount, inSafe) => {
      const center = Math.round(x / CHAR_W);
      for (let k = -2; k <= 2; k++) {
        const i = center + k;
        if (heights[i] == null || inSafe(i * CHAR_W)) continue;
        heights[i] = Math.min(
          driftCap(i),
          heights[i] + amount * (k ? 0.25 : 1) * DRIFT_GROWTH,
        );
      }
    };

    // Шнурок свисает с правой гирлянды ближе к краю экрана
    const placeCord = () => {
      const el = cordRef.current;
      if (!el) return;
      const x0 = rightBounds[0] + 4;
      const x1 = width - 4;
      let key = "corner";
      let bx = 0;
      let by = 0;
      if (x1 - x0 >= MIN_GUTTER) {
        const gutter = width - rightBounds[0];
        bx = Math.round(width - Math.max(24, gutter * 0.2));
        by = snapY(garlandY(bx, x0, garlandSpan(x0, x1))) + 8;
        key = `${bx},${by}`;
      }
      if (key === lastCordKey) return;
      lastCordKey = key;
      el.dataset.placed = "true";
      if (key === "corner") {
        el.dataset.corner = "true";
        el.style.left = "";
        el.style.top = "";
      } else {
        delete el.dataset.corner;
        el.style.left = `${bx}px`;
        el.style.top = `${by}px`;
      }
    };

    const releaseVortex = () => {
      if (!isMouseDown) return;
      isMouseDown = false;
      document.body.style.userSelect = "";
      document.body.style.webkitUserSelect = "";
      if (motionRef.current !== MOTION.FULL) return;

      // Отпустили — снежинки разлетаются от центра вихря
      for (const f of flakes) {
        const dx = f.x - mouse.x;
        const dy = f.y - mouse.y;
        const d = Math.hypot(dx, dy);
        if (d < VORTEX_RADIUS && d > 1) {
          const k = 1 - d / VORTEX_RADIUS;
          f.kx = (dx / d) * VORTEX_FLING * k + (Math.random() - 0.5) * 2;
          f.ky = (dy / d) * VORTEX_FLING * k - 2 * k;
        }
      }
    };

    const handleMouseDown = (e) => {
      if (e.button !== 0 || motionRef.current !== MOTION.FULL) return;

      const { rootRect, safeLeft, safeRight } = getSafeZone();

      // Проверяем, кликнул ли пользователь внутри основного контента сайта
      const isInsideContent = Boolean(
        rootEl &&
        rootRect &&
        e.clientX >= safeLeft &&
        e.clientX <= safeRight &&
        e.clientY >= rootRect.top &&
        e.clientY <= rootRect.bottom &&
        rootEl.contains(e.target),
      );

      // Проверяем клик по интерактивным элементам (кнопки, ссылки, поиск, игрушка)
      const isInteractive = Boolean(
        e.target?.closest &&
        e.target.closest(
          "input, textarea, button, a, select, [role='button'], .pullCord",
        ),
      );

      // Если клик внутри контента или по элементам интерфейса — не мешаем обычному клику/выделению
      if (isInsideContent || isInteractive) return;

      // Клик по фону запускает вихрь — предотвращаем выделение текста на сайте
      e.preventDefault();
      window.getSelection()?.removeAllRanges();
      document.body.style.userSelect = "none";
      document.body.style.webkitUserSelect = "none";

      isMouseDown = true;
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.hasMouse = true;
    };

    const handleMouseMove = (e) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.hasMouse = true;
      if (isMouseDown) window.getSelection()?.removeAllRanges();
    };

    const handleMouseUp = (e) => {
      if (e.button !== 0) return;
      releaseVortex();
    };

    const handleMouseLeave = () => {
      mouse.hasMouse = false;
      releaseVortex();
    };

    const preventWhileHolding = (e) => {
      if (isMouseDown) e.preventDefault();
    };

    const handleVisibilityChange = () => {
      isVisible = !document.hidden;
    };

    window.addEventListener("resize", resize);
    window.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("mouseup", handleMouseUp);
    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    document.documentElement.addEventListener("mouseleave", handleMouseLeave);
    window.addEventListener("selectstart", preventWhileHolding);
    window.addEventListener("dragstart", preventWhileHolding);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    resize();

    const render = () => {
      animationFrameId = requestAnimationFrame(render);
      if (!isVisible) return;
      frame++;
      if (frame % 60 === 0) themeColors = readThemeColors();

      // Плавная интерполяция к выбранному цвету снега
      const targetRgb = hexToRgb(snowTarget());
      currentRgb.r += (targetRgb.r - currentRgb.r) * 0.04;
      currentRgb.g += (targetRgb.g - currentRgb.g) * 0.04;
      currentRgb.b += (targetRgb.b - currentRgb.b) * 0.04;
      const rgb = `${Math.round(currentRgb.r)}, ${Math.round(currentRgb.g)}, ${Math.round(currentRgb.b)}`;

      containerRef.current?.style.setProperty(
        "--rank-dot-color",
        // Белая сетка точек бледнее цветной, иначе она слишком яркая
        `rgba(${rgb}, ${snowColorRef.current === SNOW_COLOR.WHITE ? 0.13 : 0.2})`,
      );
      cordRef.current?.style.setProperty("--cord-color", `rgb(${rgb})`);

      // Актуальные границы контента сайта
      const { rootRect, safeLeft, safeRight } = getSafeZone();
      leftBounds[1] = Math.max(safeLeft, 0);
      rightBounds[0] = Math.min(safeRight, width);
      const inSafe = (x) =>
        Boolean(rootRect) && x >= safeLeft && x <= safeRight;

      placeCord();

      const mode = motionRef.current;
      const motionChanged = mode !== lastMotion;
      lastMotion = mode;

      // Выкл: только неподвижная гирлянда, перерисовываем изредка (ресайз, смена цвета)
      if (mode === MOTION.OFF) {
        if (motionChanged || frame % 30 === 0) {
          ctx.clearRect(0, 0, width, height);
          drawGarland(
            ctx,
            4,
            leftBounds[1] - 4,
            0,
            rgb,
            false,
            themeColors.garlandWarm,
          );
          drawGarland(
            ctx,
            rightBounds[0] + 4,
            width - 4,
            0,
            rgb,
            false,
            themeColors.garlandWarm,
          );
        }
        return;
      }

      const calm = mode === MOTION.CALM;
      const vortexActive = !calm && isMouseDown;
      t += 1 / 60;
      ctx.clearRect(0, 0, width, height);

      // Снежинки
      for (let i = 0; i < flakes.length; i++) {
        // В тихом режиме работает только половина снежинок
        if (calm && i % 2) continue;
        const f = flakes[i];

        f.y += f.vy * (calm ? 0.6 : 1);

        // Импульс после вихря постепенно гаснет
        if (f.kx || f.ky) {
          f.bx += f.kx;
          f.y += f.ky;
          f.kx *= 0.93;
          f.ky *= 0.93;
          if (Math.abs(f.kx) + Math.abs(f.ky) < 0.05) f.kx = f.ky = 0;
        }

        f.x = f.bx + Math.sin(t * f.freq + f.phase) * f.amp;

        // Вихрь: закручиваем вокруг курсора и подтягиваем к кольцу VORTEX_RING
        if (vortexActive) {
          const dx = f.x - mouse.x;
          const dy = f.y - mouse.y;
          const d = Math.hypot(dx, dy);
          if (d < VORTEX_RADIUS && d > 1) {
            const k = 1 - d / VORTEX_RADIUS;
            const pull = (VORTEX_RING - d) * 0.05 * k;
            f.bx += (-dy / d) * VORTEX_SPIN * k + (dx / d) * pull;
            f.y += (dx / d) * VORTEX_SPIN * k + (dy / d) * pull - f.vy * k;
          }
        }

        const floor =
          height - 6 - (heights[Math.round(f.x / CHAR_W)] || 0) * CHAR_H;
        if (f.y > floor) {
          land(f.x, f.size, inSafe);
          Object.assign(f, createFlake(leftBounds, rightBounds, height));
          continue;
        }
        // Улетела за край после вихря
        if (f.x < -60 || f.x > width + 60 || f.y < -200) {
          Object.assign(f, createFlake(leftBounds, rightBounds, height));
          continue;
        }

        if (inSafe(f.x)) continue;
        const px = snapX(f.x);
        const py = snapY(f.y);
        if (f.size === 1) {
          ctx.fillStyle = `rgba(${rgb}, ${f.alpha * 0.7})`;
          ctx.fillText(f.phase > 3 ? "." : "·", px, py);
        } else if (f.size === 2) {
          ctx.fillStyle = `rgba(${rgb}, ${f.alpha})`;
          ctx.fillText(f.phase > 3.5 ? "+" : "*", px, py);
        } else {
          // Ближние снежинки со свечением
          ctx.shadowColor = `rgba(${rgb}, 0.8)`;
          ctx.shadowBlur = 6;
          ctx.fillStyle = `rgba(${rgb}, ${f.alpha})`;
          ctx.fillText("*", px, py);
          ctx.shadowBlur = 0;
        }
      }

      // Сугробы: тают, сглаживаются с соседями, курсор их разгребает
      const base = Math.floor((height - 6) / CHAR_H);
      for (let i = 0; i < heights.length; i++) {
        const x = i * CHAR_W;
        if (inSafe(x)) continue;

        // Колонки под контентом считаем пустыми, чтобы сугроб спускался к интерфейсу
        const left = inSafe(x - CHAR_W) ? 0 : (heights[i - 1] ?? heights[i]);
        const right = inSafe(x + CHAR_W) ? 0 : (heights[i + 1] ?? heights[i]);
        heights[i] = Math.max(
          0,
          heights[i] * DRIFT_MELT_FACTOR -
            DRIFT_MELT_STEP +
            (left + right - 2 * heights[i]) * 0.02,
        );
        // Выше предела (например, контент стал шире) — плавно оседает
        const cap = driftCap(i);
        if (heights[i] > cap) heights[i] -= (heights[i] - cap) * 0.02;
        if (
          !calm &&
          mouse.hasMouse &&
          !isMouseDown &&
          Math.abs(x - mouse.x) < 14 &&
          mouse.y > height - heights[i] * CHAR_H - 30
        ) {
          heights[i] = Math.max(0, heights[i] - 0.15);
        }

        const h = heights[i];
        const full = Math.floor(h);
        for (let k = 0; k < full; k++) {
          const isTop = k === full - 1;
          const char = isTop && h - full < 0.3 ? "o" : k > full - 3 ? "8" : "@";
          const alpha = 0.35 + (k / MAX_DRIFT_ROWS) * 0.25 + (isTop ? 0.3 : 0);
          ctx.fillStyle = `rgba(${rgb}, ${alpha})`;
          ctx.fillText(char, x, (base - k) * CHAR_H);
        }
        const fraction = h - full;
        if (fraction > 0.05) {
          ctx.fillStyle = `rgba(${rgb}, ${0.3 + fraction * 0.5})`;
          ctx.fillText(
            fraction < 0.35 ? "_" : fraction < 0.7 ? "." : ":",
            x,
            (base - full) * CHAR_H,
          );
        }
      }

      // Гирлянды в обоих полях
      drawGarland(
        ctx,
        4,
        leftBounds[1] - 4,
        t,
        rgb,
        !calm,
        themeColors.garlandWarm,
      );
      drawGarland(
        ctx,
        rightBounds[0] + 4,
        width - 4,
        t,
        rgb,
        !calm,
        themeColors.garlandWarm,
      );
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
      document.body.style.userSelect = "";
      document.body.style.webkitUserSelect = "";
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("mouseup", handleMouseUp);
      window.removeEventListener("mousemove", handleMouseMove);
      document.documentElement.removeEventListener(
        "mouseleave",
        handleMouseLeave,
      );
      window.removeEventListener("selectstart", preventWhileHolding);
      window.removeEventListener("dragstart", preventWhileHolding);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  if (typeof document === "undefined") return null;

  return createPortal(
    <>
      <div
        ref={containerRef}
        className="asciiBackgroundContainer"
        aria-hidden="true"
      >
        <div className="asciiStaticDotGrid" />
        <canvas ref={canvasRef} className="asciiBackgroundCanvas" />
      </div>
      <PullCord
        anchorRef={cordRef}
        motion={motion}
        onMotionChange={changeMotion}
        snowColor={snowColor}
        rankColor={rankColor}
        onSnowColorChange={changeSnowColor}
      />
    </>,
    document.body,
  );
}
