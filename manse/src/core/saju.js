// 사주팔자 계산: 절기(태양 황경) 기준 년·월주, 일진, 시주, 십성·12운성·신살·합충·대운·세운
import * as Astronomy from 'astronomy-engine';
import KoreanLunarCalendar from 'korean-lunar-calendar';
import * as G from './ganji.js';
import { wallToUtc, offsetMinutes, standardOffsetMinutes, jdn, partsAt } from './time.js';

const DAY = 86400000;
export const TERM_NAMES = ['소한', '대한', '입춘', '우수', '경칩', '춘분', '청명', '곡우', '입하', '소만', '망종', '하지',
  '소서', '대서', '입추', '처서', '백로', '추분', '한로', '상강', '입동', '소설', '대설', '동지'];

export const sunLongitude = (utcMs) => Astronomy.SunPosition(new Date(utcMs)).elon;

function searchLon(lon, startMs, days) {
  const t = Astronomy.SearchSunLongitude(G.mod(lon, 360), new Date(startMs), days);
  return t ? t.date.getTime() : null;
}

const termCache = new Map();
/** 그레고리력 한 해의 24절기 시각(UTC ms) — 소한부터 동지까지 */
export function solarTermsOfYear(year) {
  if (termCache.has(year)) return termCache.get(year);
  const out = [];
  for (let i = 0; i < 24; i++) {
    const lon = G.mod(285 + 15 * i, 360);
    const approx = Date.UTC(year, 0, 5) + i * 15.2184 * DAY;
    out.push({ name: TERM_NAMES[i], lon, utc: searchLon(lon, approx - 6 * DAY, 14), jeol: i % 2 === 0 });
  }
  termCache.set(year, out);
  return out;
}

/** 음력 → 양력. 잘못된 날짜면 null */
export function lunarToSolar(y, m, d, leap) {
  const c = new KoreanLunarCalendar();
  if (!c.setLunarDate(y, m, d, !!leap)) return null;
  const s = c.getSolarCalendar();
  return { y: s.year, m: s.month, d: s.day };
}
export function solarToLunar(y, m, d) {
  const c = new KoreanLunarCalendar();
  if (!c.setSolarDate(y, m, d)) return null;
  const l = c.getLunarCalendar();
  return { y: l.year, m: l.month, d: l.day, leap: !!l.intercalation };
}

const POS = ['년', '월', '일', '시'];

function pillarInfo(gz, dayStem, pos) {
  const stem = gz % 10;
  const branch = gz % 12;
  return {
    pos, gz, stem, branch,
    name: G.ganzhiName(gz), hanja: G.ganzhiHanja(gz),
    stemElement: G.STEM_ELEMENT[stem], branchElement: G.BRANCH_ELEMENT[branch],
    stemYin: G.stemYin(stem), branchYin: G.branchYin(branch),
    stemGod: pos === '일' ? null : G.tenGod(dayStem, stem),
    branchGod: G.tenGodOfBranch(dayStem, branch),
    hidden: G.HIDDEN[branch].map((s) => ({ stem: s, god: G.tenGod(dayStem, s) })),
    stage: G.stage(dayStem, branch),       // 일간 기준 12운성
    selfStage: G.stage(stem, branch),      // 그 기둥의 천간이 앉은 자리
    naeum: G.naeum(gz),
  };
}

function relations(pillars) {
  const out = [];
  const pair = (a, b) => `${a.pos}${a.pos === b.pos ? '' : '·' + b.pos}`;
  for (let i = 0; i < pillars.length; i++) {
    for (let j = i + 1; j < pillars.length; j++) {
      const a = pillars[i], b = pillars[j];
      for (const [x, y, e] of G.STEM_HAP) {
        if ((a.stem === x && b.stem === y) || (a.stem === y && b.stem === x)) out.push({ type: '천간합', where: pair(a, b), text: `${G.STEMS[a.stem]}${G.STEMS[b.stem]}합 (${G.ELEMENTS[e]})` });
      }
      for (const [x, y] of G.STEM_CHUNG) {
        if ((a.stem === x && b.stem === y) || (a.stem === y && b.stem === x)) out.push({ type: '천간충', where: pair(a, b), text: `${G.STEMS[a.stem]}${G.STEMS[b.stem]}충` });
      }
      const has = (list, cb) => { for (const item of list) { const [x, y] = item; if ((a.branch === x && b.branch === y) || (a.branch === y && b.branch === x)) cb(item); } };
      const bn = `${G.BRANCHES[a.branch]}${G.BRANCHES[b.branch]}`;
      has(G.BRANCH_YUKHAP, (it) => out.push({ type: '육합', where: pair(a, b), text: `${bn}합 (${G.ELEMENTS[it[2]]})` }));
      has(G.BRANCH_CHUNG, () => out.push({ type: '충', where: pair(a, b), text: `${bn}충` }));
      has(G.BRANCH_PA, () => out.push({ type: '파', where: pair(a, b), text: `${bn}파` }));
      has(G.BRANCH_HAE, () => out.push({ type: '해', where: pair(a, b), text: `${bn}해` }));
      has(G.BRANCH_WONJIN, () => out.push({ type: '원진', where: pair(a, b), text: `${bn} 원진` }));
      has(G.BRANCH_GWIMUN, () => out.push({ type: '귀문', where: pair(a, b), text: `${bn} 귀문관` }));
      for (const h of G.BRANCH_HYEONG) {
        if (a.branch !== b.branch && h.set.includes(a.branch) && h.set.includes(b.branch)) out.push({ type: '형', where: pair(a, b), text: `${bn}형 (${h.name})` });
      }
      if (a.branch === b.branch && G.BRANCH_SELF_HYEONG.includes(a.branch)) out.push({ type: '형', where: pair(a, b), text: `${bn} 자형` });
      for (const [s, w, g, e] of G.BRANCH_SAMHAP) {
        const set = [s, w, g];
        if (a.branch !== b.branch && set.includes(a.branch) && set.includes(b.branch) && (a.branch === w || b.branch === w)) {
          out.push({ type: '반합', where: pair(a, b), text: `${bn} 반합 (${G.ELEMENTS[e]}국)` });
        }
      }
    }
  }
  const branches = pillars.map((p) => p.branch);
  for (const [s, w, g, e] of G.BRANCH_SAMHAP) {
    if ([s, w, g].every((x) => branches.includes(x))) out.push({ type: '삼합', where: '', text: `${G.BRANCHES[s]}${G.BRANCHES[w]}${G.BRANCHES[g]} 삼합 (${G.ELEMENTS[e]}국)` });
  }
  for (const [a, b, c, e] of G.BRANCH_BANGHAP) {
    if ([a, b, c].every((x) => branches.includes(x))) out.push({ type: '방합', where: '', text: `${G.BRANCHES[a]}${G.BRANCHES[b]}${G.BRANCHES[c]} 방합 (${G.ELEMENTS[e]}국)` });
  }
  for (const h of G.BRANCH_HYEONG) {
    if (h.set.length === 3 && h.set.every((x) => branches.includes(x))) out.push({ type: '삼형', where: '', text: `${h.name} 성립` });
  }
  return out;
}

function sinsal(pillars) {
  const day = pillars.find((p) => p.pos === '일');
  const year = pillars.find((p) => p.pos === '년');
  const month = pillars.find((p) => p.pos === '월');
  const out = [];
  const add = (name, where) => {
    const hit = out.find((x) => x.name === name);
    if (hit) { if (!hit.where.includes(where)) hit.where.push(where); } else out.push({ name, where: [where] });
  };
  for (const p of pillars) {
    const w = `${p.pos}지`;
    if (G.CHEONEUL[day.stem].includes(p.branch)) add('천을귀인', w);
    if (G.MUNCHANG[day.stem] === p.branch) add('문창귀인', w);
    if (G.HAKDANG[day.stem] === p.branch) add('학당귀인', w);
    if (G.YANGIN[day.stem] === p.branch) add('양인살', w);
    if (G.GEONROK[day.stem] === p.branch) add('건록', w);
    if (G.HONGYEOM[day.stem] === p.branch) add('홍염살', w);
    if (G.AMROK[day.stem] === p.branch) add('암록', w);
    if (G.GEUMYEO[day.stem] === p.branch) add('금여록', w);
    // 12신살 가운데 자주 보는 것: 년지·일지 두 기준 모두
    for (const base of [year, day]) {
      if (base === p) continue;
      const k = G.twelveSinsal(base.branch, p.branch);
      const nm = { 1: '도화살', 6: '역마살', 8: '화개살', 9: '겁살', 3: '망신살', 4: '장성살', 10: '재살', 11: '천살' }[k];
      if (nm) add(nm, w);
    }
    const cd = G.CHEONDEOK[month.branch];
    if (cd >= 100 ? p.branch === cd - 100 : p.stem === cd) add('천덕귀인', cd >= 100 ? w : `${p.pos}간`);
    if (p.stem === G.WOLDEOK[month.branch]) add('월덕귀인', `${p.pos}간`);
    if (G.BAEKHO.includes(p.name)) add('백호대살', `${p.pos}주`);
    if (p !== day && G.gongmang(day.gz).includes(p.branch)) add('공망', w);
  }
  if (G.GOEGANG.includes(day.name)) add('괴강살', '일주');
  // 고신·과숙 (년지 기준)
  const season = Math.floor(G.mod(year.branch - 2, 12) / 3); // 인묘진=0, 사오미=1, 신유술=2, 해자축=3
  const gosin = [5, 8, 11, 2][season];
  const gwasuk = [1, 4, 7, 10][season];
  for (const p of pillars) {
    if (p === year) continue;
    if (p.branch === gosin) add('고신살', `${p.pos}지`);
    if (p.branch === gwasuk) add('과숙살', `${p.pos}지`);
  }
  return out;
}

function elementStats(pillars) {
  const count = [0, 0, 0, 0, 0];
  const withHidden = [0, 0, 0, 0, 0];
  let yang = 0, yin = 0;
  for (const p of pillars) {
    count[p.stemElement]++; count[p.branchElement]++;
    withHidden[p.stemElement] += 1;
    const h = G.HIDDEN[p.branch];
    const w = h.length === 3 ? [0.2, 0.2, 0.6] : [0.3, 0.7];
    h.forEach((s, i) => { withHidden[G.STEM_ELEMENT[s]] += w[i]; });
    (p.stemYin ? (yin++) : (yang++));
    (p.branchYin ? (yin++) : (yang++));
  }
  return { count, withHidden: withHidden.map((x) => Math.round(x * 10) / 10), yang, yin };
}

/** 간이 신강·신약 판정: 일간을 돕는 기운(비겁·인성)의 비중 */
function strength(pillars) {
  const day = pillars.find((p) => p.pos === '일');
  const me = day.stemElement;
  const helps = (el) => el === me || G.mod(el + 1, 5) === me; // 같은 오행 또는 나를 생하는 오행
  const W = { stem: { 년: 8, 월: 12, 시: 12 }, branch: { 년: 10, 월: 30, 일: 18, 시: 10 } };
  let total = 0, support = 0;
  const notes = [];
  for (const p of pillars) {
    if (p.pos !== '일') { const w = W.stem[p.pos]; total += w; if (helps(p.stemElement)) support += w; }
    const w = W.branch[p.pos];
    total += w;
    const h = G.HIDDEN[p.branch];
    const ws = h.length === 3 ? [0.2, 0.2, 0.6] : [0.3, 0.7];
    h.forEach((s, i) => { if (helps(G.STEM_ELEMENT[s])) support += w * ws[i]; });
  }
  const month = pillars.find((p) => p.pos === '월');
  const deukryeong = helps(G.STEM_ELEMENT[G.mainHidden(month.branch)]);
  const deukji = helps(G.STEM_ELEMENT[G.mainHidden(day.branch)]);
  if (deukryeong) notes.push('득령(월지가 일간을 도움)');
  if (deukji) notes.push('득지(일지가 일간을 도움)');
  const score = Math.round((support / total) * 100);
  let label;
  if (score >= 75) label = '극신강'; else if (score >= 55) label = '신강';
  else if (score > 45) label = '중화'; else if (score > 25) label = '신약'; else label = '극신약';
  // 간이 용신 힌트
  const strong = score >= 55, weak = score <= 45;
  const el = (k) => G.mod(me + k, 5);
  let favor = [], avoid = [];
  if (strong) { favor = [el(1), el(2), el(3)]; avoid = [el(0), el(4)]; }
  else if (weak) { favor = [el(4), el(0)]; avoid = [el(1), el(2), el(3)]; }
  const mb = month.branch;
  let johu = null;
  if ([11, 0, 1].includes(mb)) johu = { need: 1, text: '겨울에 태어나 따뜻한 화(火) 기운이 반갑다' };
  else if ([5, 6, 7].includes(mb)) johu = { need: 4, text: '여름에 태어나 시원한 수(水) 기운이 반갑다' };
  return { score, label, deukryeong, deukji, notes, favor, avoid, johu };
}

const luckInfo = (dayStem, gz) => ({
  gz, name: G.ganzhiName(gz), hanja: G.ganzhiHanja(gz),
  stemGod: G.tenGod(dayStem, gz % 10), branchGod: G.tenGodOfBranch(dayStem, gz % 12), stage: G.stage(dayStem, gz % 12),
});

/** 세운: 그 해의 간지. age 는 세는나이(태어난 해 = 1세) */
export function seunOf(dayStem, year, birthYear) {
  return { year, age: year - birthYear + 1, ...luckInfo(dayStem, G.mod(year - 4, 60)) };
}

/** 월운: 양력 한 해 안에서 시작하는 열두 달 — 1월(소한, 축월) … 12월(대설, 자월). start/end 는 절입 시각(UTC ms) */
export function wolunOf(dayStem, year) {
  const terms = solarTermsOfYear(year);
  const nextSohan = solarTermsOfYear(year + 1)[0].utc;
  const out = [];
  for (let k = 0; k < 12; k++) {
    const term = terms[k * 2];
    const monthIdx = k === 0 ? 11 : k - 1;                      // 인월=0 … 축월=11
    const yStem = G.mod((k === 0 ? year - 1 : year) - 4, 60) % 10; // 소한~입춘 전은 앞 해의 축월
    const stem = G.mod((yStem % 5) * 2 + 2 + monthIdx, 10);
    const gz = G.ganzhiIndex(stem, G.mod(2 + monthIdx, 12));
    out.push({ month: k + 1, term: term.name, start: term.utc, end: k < 11 ? terms[k * 2 + 2].utc : nextSohan, ...luckInfo(dayStem, gz) });
  }
  return out;
}

/** 일운: 절입일부터 다음 절입 전날까지, 한국 날짜 기준 하루하루의 일진 */
export function ilunOf(dayStem, startUtc, endUtc) {
  const a = partsAt(startUtc, 540), b = partsAt(endUtc, 540);
  const from = jdn(a.y, a.m, a.d), to = jdn(b.y, b.m, b.d);
  const out = [];
  for (let n = from; n < to; n++) {
    const t = new Date(Date.UTC(a.y, a.m - 1, a.d + (n - from)));
    out.push({ y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), weekday: t.getUTCDay(), ...luckInfo(dayStem, G.mod(n + 49, 60)) });
  }
  return out;
}

/** 운에서 들어온 간지가 원국 네 기둥과 이루는 합·충·형·파·해 */
export function luckRelations(pillars, gz) {
  const luck = { pos: '운', stem: gz % 10, branch: gz % 12 };
  const pairTypes = ['천간합', '천간충', '육합', '충', '형', '파', '해', '원진', '반합'];
  return pillars.flatMap((p) => relations([p, luck]).filter((r) => pairTypes.includes(r.type)).map((r) => ({ ...r, where: `${p.pos}주` })));
}

/**
 * @param input {year,month,day,hour,minute,timeKnown,calendar:'solar'|'lunar',leap,gender:'M'|'F',
 *               tz,lon,lat,lmtMode:'kr30'|'lon'|'none',ziRule:'zi23'|'midnight',name}
 * @param nowMs 현재 시각(세운·현재 대운 표시용)
 */
export function computeSaju(input, nowMs = Date.now()) {
  let { year: y, month: m, day: d } = input;
  let lunar;
  if (input.calendar === 'lunar') {
    const s = lunarToSolar(y, m, d, input.leap);
    if (!s) throw new Error('음력 날짜가 올바르지 않아요. 윤달 여부와 날짜를 확인해 주세요.');
    lunar = { y, m, d, leap: !!input.leap };
    ({ y, m, d } = s);
  } else {
    lunar = solarToLunar(y, m, d);
  }
  const timeKnown = !!input.timeKnown;
  const hh = timeKnown ? input.hour : 12;
  const mi = timeKnown ? input.minute : 0;
  const tz = input.tz || 'Asia/Seoul';
  const utc = wallToUtc(tz, y, m, d, hh, mi);
  const actualOffset = offsetMinutes(tz, utc);
  const stdOffset = standardOffsetMinutes(tz, utc);
  const dstMinutes = actualOffset - stdOffset;
  // 시간 보정 방식: 'kr30' 한국 표준 자오선(동경 127.5°) 기준으로 30분 빼기 — 대부분의 만세력 앱 방식,
  //               'lon' 태어난 곳 경도 그대로, 'none' 표준시 그대로
  let lmtMode = input.lmtMode || (input.useLmt === false ? 'none' : 'lon');
  if (!timeKnown) lmtMode = 'none';
  if (lmtMode === 'kr30' && tz !== 'Asia/Seoul') lmtMode = 'lon';
  const lmtOffset = lmtMode === 'kr30' ? 510 : (input.lon ?? 126.98) * 4;
  const useLmt = lmtMode !== 'none';
  const clockOffset = useLmt ? lmtOffset : stdOffset;
  const local = partsAt(utc, clockOffset);

  const lon = sunLongitude(utc);
  const monthIdx = Math.floor(G.mod(lon - 315, 360) / 30); // 0=인월 … 11=축월
  const sajuYear = (m <= 2 && lon >= 270 && lon < 315) ? y - 1 : y;
  const yearGz = G.mod(sajuYear - 4, 60);
  const monthStem = G.mod((yearGz % 10 % 5) * 2 + 2 + monthIdx, 10);
  const monthGz = G.ganzhiIndex(monthStem, G.mod(2 + monthIdx, 12));

  const ziRule = input.ziRule || 'zi23';
  const baseJdn = jdn(local.y, local.m, local.d);
  const lateZi = timeKnown && local.h >= 23;
  const dayGz = G.mod(baseJdn + 49 + (lateZi && ziRule === 'zi23' ? 1 : 0), 60);
  const dayStem = dayGz % 10;

  let hourGz = null;
  if (timeKnown) {
    const hb = Math.floor((local.h * 60 + local.mi + 60) / 120) % 12;
    const exactDayStem = G.mod(baseJdn + 49 + (lateZi ? 1 : 0), 60) % 10;
    hourGz = G.ganzhiIndex(G.mod((exactDayStem % 5) * 2 + hb, 10), hb);
  }

  const pillars = [pillarInfo(yearGz, dayStem, '년'), pillarInfo(monthGz, dayStem, '월'), pillarInfo(dayGz, dayStem, '일')];
  if (hourGz !== null) pillars.push(pillarInfo(hourGz, dayStem, '시'));
  const yearP = pillars[0];
  for (const p of pillars) {
    p.sinsalByYear = G.twelveSinsal(yearP.branch, p.branch);
    p.sinsalByDay = G.twelveSinsal(dayGz % 12, p.branch);
    p.gongmang = p.pos !== '일' && G.gongmang(dayGz).includes(p.branch);
  }

  // 절기 경계: 직전 절(節)과 다음 절
  const startLon = 315 + 30 * monthIdx;
  const prevJeol = searchLon(startLon, utc - 33 * DAY, 36);
  const nextJeol = searchLon(startLon + 30, utc, 36);
  const jeolName = (l) => TERM_NAMES[G.mod(Math.round((G.mod(l, 360) - 285) / 15), 24)];
  const warnings = [];
  const nearTerm = Math.min(Math.abs(utc - prevJeol), Math.abs(nextJeol - utc));
  if (!timeKnown && nearTerm < DAY / 2) warnings.push({ code: 'term-day', text: '태어난 날이 절기가 바뀌는 날이에요. 태어난 시간에 따라 월주(입춘이면 년주도)가 달라질 수 있어요.' });
  else if (timeKnown && nearTerm < 20 * 60000) warnings.push({ code: 'term-near', text: '절기가 바뀌는 시각과 20분 이내예요. 출생 시각이 조금만 달라도 월주가 바뀔 수 있어요.' });
  if (dstMinutes !== 0) warnings.push({ code: 'dst', text: `서머타임(${dstMinutes}분) 시행 기간이라 시계 시각에서 빼고 계산했어요.` });
  if (!timeKnown) warnings.push({ code: 'no-time', text: '태어난 시간을 몰라 시주는 빼고 계산했어요.' });
  if (timeKnown) {
    const boundary = (local.h * 60 + local.mi + 60) % 120;
    if (boundary < 10 || boundary > 110) warnings.push({ code: 'hour-edge', text: '시(時)가 바뀌는 경계와 10분 이내예요. 시주가 달라질 수 있으니 앞뒤 시도 함께 참고하세요.' });
  }

  // 대운
  const yangYear = G.stemYin(yearGz % 10) === 0;
  const male = input.gender !== 'F';
  const forward = yangYear === male;
  const spanDays = (forward ? nextJeol - utc : utc - prevJeol) / DAY;
  const startYears = spanDays / 3;
  const daeunNumber = Math.max(1, Math.round(startYears));
  const startMs = utc + startYears * 365.2425 * DAY;
  const daeun = [];
  for (let i = 1; i <= 10; i++) {
    const gz = G.mod(monthGz + (forward ? i : -i), 60);
    const age = daeunNumber + (i - 1) * 10;
    const begin = startMs + (i - 1) * 10 * 365.2425 * DAY;
    daeun.push({
      gz, name: G.ganzhiName(gz), hanja: G.ganzhiHanja(gz), age, startYear: new Date(begin).getUTCFullYear(),
      stemGod: G.tenGod(dayStem, gz % 10), branchGod: G.tenGodOfBranch(dayStem, gz % 12), stage: G.stage(dayStem, gz % 12),
      begin, current: nowMs >= begin && nowMs < begin + 10 * 365.2425 * DAY,
    });
  }

  // 세운 (현재 연도 기준 앞 2년 ~ 뒤 7년) 과 올해 월운
  const nowYear = new Date(nowMs + 9 * 3600e3).getUTCFullYear();
  const seun = [];
  for (let yy = nowYear - 2; yy <= nowYear + 7; yy++) seun.push({ ...seunOf(dayStem, yy, y), current: yy === nowYear });
  const wolun = wolunOf(dayStem, nowYear);

  const godCount = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (const p of pillars) { if (p.stemGod !== null) godCount[p.stemGod]++; godCount[p.branchGod]++; }
  const groupCount = [0, 1, 2, 3, 4].map((g) => godCount[g * 2] + godCount[g * 2 + 1]);

  return {
    input: { ...input },
    name: input.name || '',
    gender: male ? 'M' : 'F',
    solar: { y, m, d }, lunar, timeKnown, wall: { y, m, d, h: hh, mi },
    tz, utc, actualOffset, stdOffset, dstMinutes, useLmt, lmtMode, clockOffset, local, ziRule,
    sunLon: lon, sajuYear, monthIdx,
    animal: G.ANIMALS[yearGz % 12],
    pillars, dayStem, dayGz,
    elements: elementStats(pillars),
    strength: strength(pillars),
    godCount, groupCount,
    relations: relations(pillars),
    sinsal: sinsal(pillars),
    gongmang: G.gongmang(dayGz),
    jeol: { prev: { utc: prevJeol, name: jeolName(startLon) }, next: { utc: nextJeol, name: jeolName(startLon + 30) } },
    daeun: { forward, number: daeunNumber, startYears, startMs, list: daeun },
    seun, wolun, nowYear,
    terms: solarTermsOfYear(y),
    warnings,
  };
}
