// Настройка анимации фона: выкл / тихо / метель. Хранится в localStorage.
export const MOTION = { OFF: 0, CALM: 1, FULL: 2 };

const MOTION_KEY = "lol_bg_motion";

export function loadMotion() {
  try {
    const raw = localStorage.getItem(MOTION_KEY);
    const value = Number(raw);
    if (raw !== null && Object.values(MOTION).includes(value)) return value;
  } catch {
    // localStorage недоступен — берём значение по умолчанию
  }
  // Если в системе включено «уменьшить движение», по умолчанию тихий режим
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")
    .matches;
  return reduced ? MOTION.CALM : MOTION.FULL;
}

export function saveMotion(value) {
  try {
    localStorage.setItem(MOTION_KEY, String(value));
  } catch {
    // Не сохранилось — настройка просто не переживёт перезагрузку
  }
}
