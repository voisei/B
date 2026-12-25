// 서양 점성술 출생 차트: 행성의 황경(열대 황도대), 상승점·중천, 홀사인 하우스, 애스펙트
import * as Astronomy from 'astronomy-engine';
import { wallToUtc } from './time.js';

const RAD = Math.PI / 180;
const mod = (n, m) => ((n % m) + m) % m;

export const SIGNS = ['양자리', '황소자리', '쌍둥이자리', '게자리', '사자자리', '처녀자리', '천칭자리', '전갈자리', '사수자리', '염소자리', '물병자리', '물고기자리'];
export const SIGN_SYMBOLS = ['♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓'];
export const SIGN_ELEMENT = [0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3]; // 불 흙 공기 물
export const SIGN_MODE = [0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2];    // 활동 고정 변통
export const W_ELEMENTS = ['불', '흙', '공기', '물'];
export const W_MODES = ['활동궁', '고정궁', '변통궁'];

export const BODIES = [
  { key: 'Sun', name: '태양', symbol: '☉', weight: 2 },
  { key: 'Moon', name: '달', symbol: '☽', weight: 2 },
  { key: 'Mercury', name: '수성', symbol: '☿', weight: 1 },
  { key: 'Venus', name: '금성', symbol: '♀', weight: 1 },
  { key: 'Mars', name: '화성', symbol: '♂', weight: 1 },
  { key: 'Jupiter', name: '목성', symbol: '♃', weight: 1 },
  { key: 'Saturn', name: '토성', symbol: '♄', weight: 1 },
  { key: 'Uranus', name: '천왕성', symbol: '♅', weight: 0 },
  { key: 'Neptune', name: '해왕성', symbol: '♆', weight: 0 },
  { key: 'Pluto', name: '명왕성', symbol: '♇', weight: 0 },
];

export const ASPECTS = [
  { name: '합', en: 'conjunction', angle: 0, orb: 8, symbol: '☌', tone: '융합' },
  { name: '육분', en: 'sextile', angle: 60, orb: 5, symbol: '⚹', tone: '조화' },
  { name: '사분', en: 'square', angle: 90, orb: 7, symbol: '□', tone: '긴장' },
  { name: '삼분', en: 'trine', angle: 120, orb: 7, symbol: '△', tone: '조화' },
  { name: '충', en: 'opposition', angle: 180, orb: 8, symbol: '☍', tone: '긴장' },
];

/** 지구 중심에서 본 천체의 진황도(당일 춘분점 기준) 황경 */
export function eclipticLongitude(bodyKey, date) {
  if (bodyKey === 'Sun') return Astronomy.SunPosition(date).elon;
  const time = Astronomy.MakeTime(date);
  const vec = Astronomy.GeoVector(Astronomy.Body[bodyKey], time, true);
  const ect = Astronomy.RotateVector(Astronomy.Rotation_EQJ_ECT(time), vec);
  return mod(Astronomy.SphereFromVector(ect).lon, 360);
}

/** 평균 승교점(달의 북쪽 교점) 황경 */
export function meanNode(date) {
  const T = (date.getTime() / 86400000 + 2440587.5 - 2451545.0) / 36525;
  return mod(125.04452 - 1934.136261 * T + 0.0020708 * T * T, 360);
}

export function obliquity(date) {
  const T = (date.getTime() / 86400000 + 2440587.5 - 2451545.0) / 36525;
  return 23.4392911 - 0.0130042 * T - 1.64e-7 * T * T + 5.04e-7 * T * T * T;
}

/** 상승점(ASC)과 중천(MC) 황경 */
export function angles(date, latDeg, lonDeg) {
  const gast = Astronomy.SiderealTime(date); // 시간 단위
  const ramc = mod(gast * 15 + lonDeg, 360) * RAD;
  const eps = obliquity(date) * RAD;
  const lat = latDeg * RAD;
  const mc = mod(Math.atan2(Math.sin(ramc), Math.cos(ramc) * Math.cos(eps)) / RAD, 360);
  const asc = mod(Math.atan2(Math.cos(ramc), -(Math.sin(ramc) * Math.cos(eps) + Math.tan(lat) * Math.sin(eps))) / RAD, 360);
  return { asc, mc };
}

export const signOf = (lon) => Math.floor(mod(lon, 360) / 30);
export function degText(lon) {
  const inSign = mod(lon, 30);
  const d = Math.floor(inSign);
  const m = Math.floor((inSign - d) * 60);
  return `${d}°${String(m).padStart(2, '0')}′`;
}
const sep = (a, b) => { const d = Math.abs(mod(a - b, 360)); return d > 180 ? 360 - d : d; };

/**
 * @param input {solar:{y,m,d}, hour, minute, timeKnown, tz, lat, lon}
 */
export function computeAstro(input) {
  const { y, m, d } = input.solar;
  const timeKnown = !!input.timeKnown;
  const utc = wallToUtc(input.tz || 'Asia/Seoul', y, m, d, timeKnown ? input.hour : 12, timeKnown ? input.minute : 0);
  const date = new Date(utc);
  const hour = 3600000;

  let asc = null, mc = null;
  if (timeKnown && input.lat != null && input.lon != null) ({ asc, mc } = angles(date, input.lat, input.lon));
  const ascSign = asc === null ? null : signOf(asc);
  const houseOf = (lon) => (ascSign === null ? null : mod(signOf(lon) - ascSign, 12) + 1);

  const placements = BODIES.map((b) => {
    const lon = eclipticLongitude(b.key, date);
    const before = eclipticLongitude(b.key, new Date(utc - hour));
    const after = eclipticLongitude(b.key, new Date(utc + hour));
    const speed = mod(after - before + 180, 360) - 180;
    let uncertain = false;
    if (!timeKnown) {
      const dayStart = eclipticLongitude(b.key, new Date(utc - 12 * hour));
      const dayEnd = eclipticLongitude(b.key, new Date(utc + 12 * hour));
      uncertain = signOf(dayStart) !== signOf(dayEnd);
    }
    return { ...b, lon, sign: signOf(lon), deg: degText(lon), house: houseOf(lon), retro: speed < 0 && b.key !== 'Sun' && b.key !== 'Moon', uncertain };
  });
  const nodeLon = meanNode(date);
  const node = { key: 'Node', name: '북교점', symbol: '☊', lon: nodeLon, sign: signOf(nodeLon), deg: degText(nodeLon), house: houseOf(nodeLon), retro: true, uncertain: false, weight: 0 };

  const points = placements.slice();
  const aspects = [];
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const a = points[i], b = points[j];
      const s = sep(a.lon, b.lon);
      for (const asp of ASPECTS) {
        const lum = ['Sun', 'Moon'].includes(a.key) || ['Sun', 'Moon'].includes(b.key);
        const orb = asp.orb + (lum ? 2 : 0);
        const diff = Math.abs(s - asp.angle);
        if (diff <= orb) {
          if (!timeKnown && (a.key === 'Moon' || b.key === 'Moon') && diff > orb - 6) continue; // 달은 하루 12° 움직임
          aspects.push({ a: a.name, b: b.name, aKey: a.key, bKey: b.key, type: asp.name, symbol: asp.symbol, tone: asp.tone, orb: Math.round(diff * 10) / 10 });
        }
      }
    }
  }
  aspects.sort((p, q) => p.orb - q.orb);

  const elements = [0, 0, 0, 0];
  const modes = [0, 0, 0];
  for (const p of placements) { if (p.weight) { elements[SIGN_ELEMENT[p.sign]] += p.weight; modes[SIGN_MODE[p.sign]] += p.weight; } }
  if (ascSign !== null) { elements[SIGN_ELEMENT[ascSign]] += 2; modes[SIGN_MODE[ascSign]] += 2; }

  return {
    utc, timeKnown,
    sun: placements[0], moon: placements[1],
    asc: asc === null ? null : { lon: asc, sign: ascSign, deg: degText(asc) },
    mc: mc === null ? null : { lon: mc, sign: signOf(mc), deg: degText(mc) },
    placements, node, aspects, elements, modes,
    houses: ascSign === null ? null : Array.from({ length: 12 }, (_, i) => ({ house: i + 1, sign: mod(ascSign + i, 12) })),
  };
}
