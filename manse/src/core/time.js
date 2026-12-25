// 시간대·지역시 보정. 브라우저/노드의 IANA 시간대 DB(Intl)를 써서 과거 표준시·서머타임까지 반영한다.
const fmtCache = new Map();
function fmt(tz) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', second: 'numeric',
    });
    fmtCache.set(tz, f);
  }
  return f;
}

/** UTC 순간(ms)에서 해당 시간대의 UTC 오프셋(분) */
export function offsetMinutes(tz, utcMs) {
  const p = {};
  for (const part of fmt(tz).formatToParts(new Date(utcMs))) p[part.type] = part.value;
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((asUtc - Math.floor(utcMs / 1000) * 1000) / 60000);
}

/** 시간대의 벽시계 시각 → UTC ms. (존재하지 않는 시각은 다음 유효 시각 쪽으로 해석) */
export function wallToUtc(tz, y, mo, d, h = 0, mi = 0) {
  const naive = Date.UTC(y, mo - 1, d, h, mi);
  let guess = naive - offsetMinutes(tz, naive) * 60000;
  guess = naive - offsetMinutes(tz, guess) * 60000;
  return guess;
}

// 한국 표준시가 UTC+8:30 이었던 기간 (벽시계 기준 대략 경계, UTC ms)
const KOREA_830 = [
  [Date.UTC(1908, 3, 1) - 8.5 * 3600e3, Date.UTC(1912, 0, 1) - 8.5 * 3600e3],
  [Date.UTC(1954, 2, 21) - 9 * 3600e3, Date.UTC(1961, 7, 10) - 8.5 * 3600e3],
];

/** 해당 순간의 "표준시" 오프셋(분) — 서머타임을 뺀 값 */
export function standardOffsetMinutes(tz, utcMs) {
  if (tz === 'Asia/Seoul') {
    if (utcMs < KOREA_830[0][0]) return offsetMinutes(tz, utcMs); // 1908 이전: 지방평균시
    for (const [a, b] of KOREA_830) if (utcMs >= a && utcMs < b) return 510;
    return 540;
  }
  const y = new Date(utcMs).getUTCFullYear();
  return Math.min(offsetMinutes(tz, Date.UTC(y, 0, 1)), offsetMinutes(tz, Date.UTC(y, 6, 1)));
}

/** 율리우스 적일(정오 기준 정수) — 그레고리력 날짜 */
export function jdn(y, m, d) {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}

/** UTC ms + 오프셋(분) → {y,m,d,h,mi} (그 오프셋의 벽시계) */
export function partsAt(utcMs, offsetMin) {
  const t = new Date(utcMs + offsetMin * 60000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), h: t.getUTCHours(), mi: t.getUTCMinutes() };
}

export const pad2 = (n) => String(n).padStart(2, '0');
export const fmtDate = (p) => `${p.y}-${pad2(p.m)}-${pad2(p.d)}`;
export const fmtTime = (p) => `${pad2(p.h)}:${pad2(p.mi)}`;
