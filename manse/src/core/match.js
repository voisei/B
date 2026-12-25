// 두 사람 궁합: 사주(일간·일지·띠·월지·오행 보완)와 별자리(태양·달 별자리, 서로의 행성 각도)
import * as G from './ganji.js';
import { luckRelations } from './saju.js';
import { ASPECTS, SIGN_ELEMENT, SIGN_MODE } from './astro.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const byPos = (s, pos) => s.pillars.find((p) => p.pos === pos);
const gzOf = (p) => G.ganzhiIndex(p.stem, p.branch);
/** 두 기둥 사이의 합·충·형·파·해·원진 */
const between = (p, q) => luckRelations([p], gzOf(q));
const STEM_TYPES = ['천간합', '천간충'];

const BRANCH_POINTS = { 육합: 16, 반합: 10, 충: -14, 원진: -8, 형: -7, 해: -5, 파: -3 };
const GROUP_POINTS = [6, 8, 3, 3, 8]; // 비겁 식상 재성 관성 인성 — 같은 기운, 내가 낳는, 내가 누르는, 나를 누르는, 나를 낳는

export function gradeOf(score) {
  if (score >= 85) return 4;
  if (score >= 70) return 3;
  if (score >= 55) return 2;
  if (score >= 40) return 1;
  return 0;
}

/**
 * @returns {score, grade, parts:[{key,title,delta,items}], day, spouse, fill, cross}
 *  parts 의 delta 를 기본 55점에 더한 것이 score (8~99 로 자름)
 */
export function matchSaju(a, b) {
  const dayA = byPos(a, '일'), dayB = byPos(b, '일');
  const parts = [];

  // 1) 일간: 두 사람의 '나' 끼리
  const stemRel = between(dayA, dayB).filter((r) => STEM_TYPES.includes(r.type));
  const godAB = G.tenGod(dayA.stem, dayB.stem); // a 눈에 비친 b
  const godBA = G.tenGod(dayB.stem, dayA.stem);
  let dDay;
  if (stemRel.some((r) => r.type === '천간합')) dDay = 18;
  else if (stemRel.some((r) => r.type === '천간충')) dDay = -8;
  else dDay = Math.round((GROUP_POINTS[Math.floor(godAB / 2)] + GROUP_POINTS[Math.floor(godBA / 2)]) / 2);
  const day = { godAB, godBA, rel: stemRel[0] || null, sameStem: dayA.stem === dayB.stem };
  parts.push({ key: 'day', title: '일간', delta: dDay });

  // 2) 일지: 배우자 자리끼리
  const brRel = between(dayA, dayB).filter((r) => !STEM_TYPES.includes(r.type));
  const sameBranch = dayA.branch === dayB.branch;
  let dSpouse = brRel.reduce((sum, r) => sum + (BRANCH_POINTS[r.type] || 0), 0);
  if (sameBranch) dSpouse += G.BRANCH_SELF_HYEONG.includes(dayA.branch) ? -2 : 4;
  dSpouse = clamp(dSpouse, -18, 16);
  const spouse = { rel: brRel, sameBranch };
  parts.push({ key: 'spouse', title: '일지(배우자 자리)', delta: dSpouse });

  // 3) 띠, 4) 월지
  const small = (pos, scale) => {
    const rel = between(byPos(a, pos), byPos(b, pos)).filter((r) => !STEM_TYPES.includes(r.type));
    const d = clamp(Math.round(rel.reduce((sum, r) => sum + (BRANCH_POINTS[r.type] || 0), 0) * scale), -6, 6);
    return { rel, d };
  };
  const year = small('년', 0.4), month = small('월', 0.3);
  parts.push({ key: 'year', title: '띠', delta: year.d, rel: year.rel });
  parts.push({ key: 'month', title: '월지', delta: month.d, rel: month.rel });

  // 5) 오행 보완: 내게 없는 기운을 상대가 넉넉히 가졌는지, 상대 일간이 내게 반가운 기운인지
  const fill = { toA: [], toB: [], favorA: false, favorB: false, avoidA: false, avoidB: false };
  a.elements.count.forEach((c, e) => { if (c === 0 && b.elements.count[e] >= 2) fill.toA.push(e); });
  b.elements.count.forEach((c, e) => { if (c === 0 && a.elements.count[e] >= 2) fill.toB.push(e); });
  fill.favorA = a.strength.favor.includes(dayB.stemElement);
  fill.favorB = b.strength.favor.includes(dayA.stemElement);
  fill.avoidA = a.strength.avoid.includes(dayB.stemElement);
  fill.avoidB = b.strength.avoid.includes(dayA.stemElement);
  const dFill = clamp((fill.toA.length + fill.toB.length) * 5, 0, 12)
    + (fill.favorA ? 5 : 0) + (fill.favorB ? 5 : 0) - (fill.avoidA ? 3 : 0) - (fill.avoidB ? 3 : 0);
  parts.push({ key: 'fill', title: '오행 보완', delta: dFill });

  // 6) 여덟 글자 전체: 기둥끼리 합이 많은지 충이 많은지
  const cross = [];
  for (const p of a.pillars) for (const q of b.pillars) for (const r of between(p, q)) cross.push({ a: p.pos, b: q.pos, type: r.type, text: r.text });
  const good = cross.filter((r) => ['천간합', '육합', '반합'].includes(r.type)).length;
  const bad = cross.filter((r) => ['천간충', '충', '형', '원진'].includes(r.type)).length;
  parts.push({ key: 'cross', title: '글자끼리 합·충', delta: clamp(good - bad, -6, 6), good, bad });

  const score = clamp(55 + parts.reduce((sum, p) => sum + p.delta, 0), 8, 99);
  return { score, grade: gradeOf(score), parts, day, spouse, fill, cross, good, bad };
}

// ── 별자리 ──
const sep = (x, y) => { const d = Math.abs(x - y) % 360; return d > 180 ? 360 - d : d; };
/** 두 별자리의 거리로 본 관계: same 같은 자리, element 같은 원소, friend 잘 맞는 원소(불·공기 / 흙·물), opposite 마주 봄, square 부딪힘, other */
export function signRelation(s1, s2) {
  const d = Math.min((s1 - s2 + 12) % 12, (s2 - s1 + 12) % 12);
  if (d === 0) return 'same';
  if (d === 4) return 'element';
  if (d === 2) return 'friend';
  if (d === 6) return 'opposite';
  if (d === 3) return 'square';
  return 'other';
}
const SIGN_POINTS = { same: 6, element: 8, friend: 6, opposite: 4, square: -5, other: 0 };
const KEY_BODIES = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars'];
const SYN_ORB = { 합: 7, 충: 7, 삼분: 6, 사분: 6, 육분: 4 };

export function matchAstro(a, b) {
  const sun = signRelation(a.sun.sign, b.sun.sign);
  const moon = signRelation(a.moon.sign, b.moon.sign);
  const moonSure = !a.moon.uncertain && !b.moon.uncertain;
  const pick = (chart) => chart.placements.filter((p) => KEY_BODIES.includes(p.key));
  const aspects = [];
  for (const p of pick(a)) for (const q of pick(b)) {
    const s = sep(p.lon, q.lon);
    for (const asp of ASPECTS) {
      const moonIn = p.key === 'Moon' || q.key === 'Moon';
      const loose = (moonIn && a.timeKnown === false) || (moonIn && b.timeKnown === false);
      const orb = SYN_ORB[asp.name] - (loose ? 3 : 0); // 시간을 모르면 달이 6°쯤 흔들리니 좁게 본다
      const diff = Math.abs(s - asp.angle);
      if (diff > orb) continue;
      const pair = [p.key, q.key].sort().join('-');
      const soft = asp.tone !== '긴장';
      let pts = soft ? 3 : -3;
      if (pair === 'Moon-Sun') pts = soft ? 8 : -2;        // 겉과 속이 만나는 자리
      else if (pair === 'Mars-Venus') pts = soft ? 8 : 3;  // 긴장각이어도 끌림은 세다
      else if (pair === 'Venus-Venus' || pair === 'Moon-Moon' || pair === 'Moon-Venus') pts = soft ? 5 : -3;
      aspects.push({ a: p.name, b: q.name, aKey: p.key, bKey: q.key, type: asp.name, symbol: asp.symbol, tone: asp.tone, orb: Math.round(diff * 10) / 10, pts });
    }
  }
  aspects.sort((x, y) => Math.abs(y.pts) - Math.abs(x.pts) || x.orb - y.orb);
  const aspectSum = clamp(aspects.reduce((sum, x) => sum + x.pts, 0), -18, 26);
  const score = clamp(Math.round(52 + SIGN_POINTS[sun] + SIGN_POINTS[moon] * (moonSure ? 1 : 0.5) + aspectSum), 8, 99);
  return { score, grade: gradeOf(score), sun, moon, moonSure, aspects, elementA: SIGN_ELEMENT[a.sun.sign], elementB: SIGN_ELEMENT[b.sun.sign], modeA: SIGN_MODE[a.sun.sign], modeB: SIGN_MODE[b.sun.sign] };
}
