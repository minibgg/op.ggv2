// Настройки фона: режим анимации (выкл / тихо / метель) и цвет снега. Хранятся в localStorage.
export const MOTION = { OFF: 0, CALM: 1, FULL: 2 };

// "auto" — цвет ранга открытого профиля, иначе hex вида #rrggbb
export const AUTO_COLOR = "auto";

const MOTION_KEY = "lol_bg_motion";
const COLOR_KEY = "lol_bg_color";
const HEX_RE = /^#[0-9a-f]{6}$/i;

function readStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    // localStorage недоступен — берём значение по умолчанию
    return null;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Не сохранилось — настройка просто не переживёт перезагрузку
  }
}

export function loadMotion() {
  const raw = readStorage(MOTION_KEY);
  const value = Number(raw);
  if (raw !== null && Object.values(MOTION).includes(value)) return value;
  // Если в системе включено «уменьшить движение», по умолчанию тихий режим
  const reduced = window.matchMedia?.(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  return reduced ? MOTION.CALM : MOTION.FULL;
}

export function saveMotion(value) {
  writeStorage(MOTION_KEY, String(value));
}

export function loadSnowColor() {
  const raw = readStorage(COLOR_KEY);
  return raw && HEX_RE.test(raw) ? raw.toLowerCase() : AUTO_COLOR;
}

export function saveSnowColor(value) {
  writeStorage(COLOR_KEY, value);
}
