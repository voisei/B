import * as G from '../core/ganji.js';
import { computeSaju, seunOf, wolunOf, ilunOf, luckRelations } from '../core/saju.js';
import { computeAstro, SIGNS, SIGN_SYMBOLS, W_ELEMENTS, W_MODES } from '../core/astro.js';
import { pad2, partsAt } from '../core/time.js';
import * as T from '../data/saju-text.js';
import * as A from '../data/astro-text.js';
import { buildPrompt, buildLuckPrompt, luckLabel, LUCK_LEVELS, LUCK_NAME, TOPICS, TONES } from '../prompt.js';
import { PLACES } from './places.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const EL_CLASS = ['wood', 'fire', 'earth', 'metal', 'water'];
const hasJong = (w) => { const c = w.charCodeAt(w.length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0; };
const josa = (w, a, b) => w + (hasJong(w) ? a : b);
const store = {
  get(key, fallback) { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* 저장소가 없어도 동작 */ } },
};

const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  cat: svg('<path d="M5 10V4l4 3q3-1 6 0l4-3v6q2 4-1 7.500T12 21t-6-3.500T5 10z"/><path d="M9.500 13v.5M14.500 13v.5M10.500 16.500q1.500 1.200 3 0"/>'),
  sparkle: svg('<path d="M11 4l1.700 5.300L18 11l-5.300 1.700L11 18l-1.700-5.300L4 11l5.300-1.700z"/><path d="M19 3v4M17 5h4M19 17v3M17.500 18.500h3"/>'),
  layers: svg('<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 12l9 5 9-5M3 16l9 5 9-5"/>'),
  user: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="10" r="3"/><path d="M6.500 18.500q5.500-5 11 0"/>'),
  zap: svg('<path d="M13 2L4 14h7l-1 8 10-13h-7z"/>'),
  heart: svg('<path d="M12 20C4 14 3 9 6 6.500c2.500-2 5-.500 6 1.500 1-2 3.500-3.500 6-1.500 3 2.500 2 7.500-6 13.500z"/>'),
  brief: svg('<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a1 1 0 011-1h4a1 1 0 011 1v2M3 13h18"/>'),
  swords: svg('<path d="M4 4l10 10M4 4v3.500M4 4h3.500M20 4L10 14M20 4v3.500M20 4h-3.500M6 15l3 3M5 19l2-2M18 15l-3 3M19 19l-2-2"/>'),
  star: svg('<path d="M12 3l2.700 5.700 6.300.800-4.600 4.300 1.200 6.200L12 17l-5.600 3 1.200-6.200L3 9.500l6.300-.800z"/>'),
  trend: svg('<path d="M3 17l6-6 4 4 8-9M15 6h6v6"/>'),
  cal: svg('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2.500M12 19.500V22M2 12h2.500M19.500 12H22M5 5l1.800 1.800M17.200 17.200L19 19M5 19l1.800-1.800M17.200 6.800L19 5"/>'),
  moon: svg('<path d="M20 14.500A8.500 8.500 0 119.500 4a7 7 0 0010.500 10.500z"/>'),
  eye: svg('<path d="M2 12s3.500-6.500 10-6.500S22 12 22 12s-3.500 6.500-10 6.500S2 12 2 12z"/><circle cx="12" cy="12" r="2.800"/>'),
  planet: svg('<circle cx="12" cy="12" r="5.500"/><path d="M5.500 15.500C2.500 17.800 1.800 19.500 2.800 20.300c1.700 1.400 7.200-1.300 12-5.300s7.800-8.200 6.400-9.800c-.800-1-2.600-.600-5 .600"/>'),
  flame: svg('<path d="M12 3c1 3.500 5 5.500 5 10a5 5 0 01-10 0c0-1.800.800-3 1.800-4 .200 1.500 1 2.300 1.800 2.500C10 9 10.500 5.500 12 3z"/>'),
  angle: svg('<path d="M4 19h16M4 19L15 5"/><path d="M10 19a7 7 0 00-1.800-4.700"/>'),
  grid: svg('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>'),
  copy: svg('<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 00-2-2H5a2 2 0 00-2 2v9a2 2 0 002 2h3"/>'),
  edit: svg('<path d="M4 20h4L19.500 8.500a2.100 2.100 0 00-4-4L4 16z"/><path d="M13.500 6.500l4 4"/>'),
  chev: svg('<path d="M5 9l7 7 7-7"/>'),
};

const AI_SITES = [['ChatGPT', 'https://chatgpt.com/'], ['Claude', 'https://claude.ai/new'], ['Gemini', 'https://gemini.google.com/app']];
const EXAMPLE = { name: '예시냥', gender: 'F', calendar: 'solar', leap: false, year: 2000, month: 1, day: 1, hour: 12, minute: 0, unknown: false, place: '서울', lat: '', lon: '', tz: '', lmt: 'kr30', zi: 'zi23' };
const state = {
  view: 'form',
  tab: 'saju',
  form: null,
  saju: null,
  astro: null,
  isExample: false,
  prompt: { topics: ['total'], tone: 'cat', question: '', saju: true, astro: true },
  saved: [],
  luck: {},      // 운세 탭에서 고른 대운·해·달·날
  ai: 'ChatGPT', // 복사하고 바로 열 곳 ('' 이면 복사만)
};

// ── 입력 폼 ─────────────────────────────────────────
function initForm() {
  $('place').innerHTML = PLACES.map((p) => `<option value="${p[0]}">${p[0]}</option>`).join('') + '<option value="__custom">직접 입력 (위도·경도)</option>';
  $('sijin').insertAdjacentHTML('beforeend', G.BRANCHES.map((b, i) => `<option value="${i}">${b}시 (${T.BRANCH_TIME[i]})</option>`).join(''));
  try { $('tzlist').innerHTML = Intl.supportedValuesOf('timeZone').map((z) => `<option value="${z}">`).join(''); } catch { /* 목록 없이도 직접 입력 가능 */ }
  $('save-btn').innerHTML = ICON.heart;
  $('edit-btn').innerHTML = ICON.edit;
}

function writeForm(f) {
  $('name').value = f.name || '';
  $(f.gender === 'M' ? 'gender-m' : 'gender-f').checked = true;
  $(f.calendar === 'lunar' ? 'cal-lunar' : 'cal-solar').checked = true;
  $('leap').checked = !!f.leap;
  for (const k of ['year', 'month', 'day', 'hour', 'minute', 'lat', 'lon', 'tz']) $(k).value = f[k] ?? '';
  $('unknown').checked = !!f.unknown;
  $('place').value = f.place || '서울';
  $('lmt').value = f.lmt === false ? 'none' : (f.lmt === true || !f.lmt ? 'kr30' : f.lmt); // 예전 저장값(참/거짓)도 받는다
  $('zi').value = f.zi || 'zi23';
  $('sijin').value = '';
  syncForm();
}

function readForm() {
  const num = (id) => ($(id).value === '' ? '' : Number($(id).value));
  return {
    name: $('name').value.trim(),
    gender: $('gender-m').checked ? 'M' : 'F',
    calendar: $('cal-lunar').checked ? 'lunar' : 'solar',
    leap: $('leap').checked,
    year: num('year'), month: num('month'), day: num('day'),
    hour: num('hour'), minute: num('minute'),
    unknown: $('unknown').checked,
    place: $('place').value,
    lat: num('lat'), lon: num('lon'), tz: $('tz').value.trim(),
    lmt: $('lmt').value, zi: $('zi').value,
  };
}

function syncForm() {
  $('leap-wrap').hidden = !$('cal-lunar').checked;
  $('custom-place').hidden = $('place').value !== '__custom';
  const unknown = $('unknown').checked;
  for (const id of ['hour', 'minute', 'sijin']) $(id).disabled = unknown;
}

function resolvePlace(f) {
  if (f.place === '__custom') {
    if (f.lat === '' || f.lon === '' || Math.abs(f.lat) > 90 || Math.abs(f.lon) > 180) throw new Error('위도는 -90~90, 경도는 -180~180 사이로 적어달라냥.');
    const tz = f.tz || 'Asia/Seoul';
    try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); } catch { throw new Error(`"${tz}" 시간대는 모르겠다냥. Asia/Seoul 처럼 적어달라냥.`); }
    return { name: `위도 ${f.lat}, 경도 ${f.lon}`, lat: f.lat, lon: f.lon, tz };
  }
  const p = PLACES.find((x) => x[0] === f.place) || PLACES[0];
  return { name: p[0], lat: p[1], lon: p[2], tz: p[3] };
}

function validate(f) {
  const int = (v) => Number.isInteger(v);
  const maxYear = f.calendar === 'lunar' ? 2050 : 2100;
  if (!int(f.year) || f.year < 1900 || f.year > maxYear) throw new Error(`태어난 해는 1900~${maxYear} 사이로 적어달라냥.`);
  if (!int(f.month) || f.month < 1 || f.month > 12) throw new Error('태어난 달은 1~12 사이로 적어달라냥.');
  if (!int(f.day) || f.day < 1 || f.day > 31) throw new Error('태어난 날은 1~31 사이로 적어달라냥.');
  if (f.calendar === 'solar') {
    const d = new Date(Date.UTC(f.year, f.month - 1, f.day));
    if (d.getUTCMonth() !== f.month - 1) throw new Error(`${f.year}년 ${f.month}월에는 ${f.day}일이 없다냥.`);
  }
  if (!f.unknown) {
    if (!int(f.hour) || f.hour < 0 || f.hour > 23) throw new Error('태어난 시는 0~23 사이로 적어달라냥. 모르면 "모른다냥"에 체크하라냥.');
    if (f.minute === '') f.minute = 0;
    if (!int(f.minute) || f.minute < 0 || f.minute > 59) throw new Error('분은 0~59 사이로 적어달라냥.');
  }
}

function analyze(f, { example = false } = {}) {
  validate(f);
  const place = resolvePlace(f);
  const input = {
    name: f.name, gender: f.gender, calendar: f.calendar, leap: f.leap,
    year: f.year, month: f.month, day: f.day, hour: f.hour, minute: f.minute, timeKnown: !f.unknown,
    tz: place.tz, lat: place.lat, lon: place.lon, placeName: place.name, lmtMode: f.lmt === false ? 'none' : (f.lmt === true ? 'kr30' : f.lmt), ziRule: f.zi,
  };
  let saju;
  try { saju = computeSaju(input); } catch (e) { throw new Error(f.calendar === 'lunar' ? '그런 음력 날짜는 없다냥. 윤달 체크와 날짜를 확인해 달라냥.' : e.message); }
  const astro = computeAstro({ solar: saju.solar, hour: f.hour, minute: f.minute, timeKnown: !f.unknown, tz: place.tz, lat: place.lat, lon: place.lon });
  Object.assign(state, { form: f, saju, astro, isExample: example, view: 'result', luck: {} });
  if (!example) store.set('manse.last', f);
  render();
}

// ── 공통 조각 ───────────────────────────────────────
const acc = (icon, headline, body, open = false) => `<details class="acc"${open ? ' open' : ''}><summary><span class="ic">${ICON[icon]}</span><span class="hl">${headline}</span><span class="chev">${ICON.chev}</span></summary><div class="body">${body}</div></details>`;
const say = (html) => `<p class="say">${html}</p>`;
const bar = (name, ratio, num, cls = '') => `<div class="bar-row ${cls}"><span class="name">${name}</span><div class="track"><div class="fill" style="width:${Math.round(ratio * 100)}%"></div></div><span class="num">${num}</span></div>`;

// ── 사주 ────────────────────────────────────────────
const WARN = {
  'term-day': () => '절기가 바뀌는 날에 태어났다냥. 태어난 시간에 따라 월주가 달라질 수 있다냥.',
  'term-near': () => '절기 바뀌는 시각이랑 20분도 차이 안 난다냥. 시간이 조금만 달라도 월주가 바뀐다냥.',
  dst: (s) => `서머타임 때라 시계에서 ${s.dstMinutes}분 빼고 봤다냥.`,
  'no-time': () => '태어난 시간을 몰라서 시주는 빼고 봤다냥.',
  'hour-edge': () => '시가 바뀌는 경계랑 10분도 차이 안 난다냥. 앞뒤 시도 같이 보라냥.',
};

function glyph(hanja, hangul, elIdx, yin) {
  return `<div class="glyph ${EL_CLASS[elIdx]}"><b>${hanja}</b><span>${hangul}·${yin ? '음' : '양'}${G.ELEMENTS[elIdx]}</span></div>`;
}

function pillarsBody(s) {
  const cols = s.pillars.slice().reverse(); // 시 일 월 년 순서
  const table = cols.map((p) => `
    <div class="col">
      <div class="head">${p.pos}주</div>
      <div class="god ${p.stemGod === null ? 'me' : ''}">${p.stemGod === null ? '나' : G.TEN_GODS[p.stemGod]}</div>
      ${glyph(G.STEMS_HANJA[p.stem], G.STEMS[p.stem], p.stemElement, p.stemYin)}
      ${glyph(G.BRANCHES_HANJA[p.branch], G.BRANCHES[p.branch], p.branchElement, p.branchYin)}
      <div class="god">${G.TEN_GODS[p.branchGod]}</div>
      <div class="meta">${p.hidden.map((h) => `<b>${G.STEMS_HANJA[h.stem]}</b>${G.TEN_GODS[h.god]}`).join('<br>')}</div>
      <div class="meta"><b>${G.STAGES[p.stage]}</b><br>${G.TWELVE_SINSAL[p.sinsalByYear]}${p.gongmang ? '<br>공망' : ''}</div>
    </div>`).join('');
  const lunar = s.lunar ? ` · 음력 ${s.lunar.leap ? '윤' : ''}${s.lunar.m}월 ${s.lunar.d}일` : '';
  const used = s.timeKnown ? ` · 계산 시각 ${pad2(s.local.h)}:${pad2(s.local.mi)}${s.lmtMode === 'kr30' ? ' (30분 뺌)' : s.lmtMode === 'lon' ? ' (경도 보정)' : ''}` : '';
  const warn = s.warnings.length ? `<div class="note">${s.warnings.map((w) => `<span>${WARN[w.code](s)}</span>`).join('')}</div>` : '';
  return `<p class="sub">${s.animal}띠${lunar}${used} · ${s.jeol.prev.name} 지나고 ${s.jeol.next.name} 전</p>
    <div class="pillars" style="--cols:${cols.length}">${table}</div>
    ${warn}
    <p class="sub">큰 글자 위아래는 십성, 작은 한자는 지장간, 그 밑은 12운성과 12신살이다냥.</p>`;
}

function characterBody(s) {
  const d = T.DAY_MASTER[s.dayStem];
  const day = s.pillars.find((p) => p.pos === '일');
  return `<div class="tags">${d.keywords.map((k) => `<span class="tag y">${k}</span>`).join('')}</div>
    ${say(d.text)}${say(`<b>잘 맞는 일</b> ${d.good}`)}${say(`<b>조심할 것</b> ${d.bad}`)}
    <div class="note"><span><b>${day.name} 일주</b> ${josa(T.STEM_IMAGE[day.stem], '이', '가')} ${T.BRANCH_IMAGE[day.branch]} 위에 앉았다냥. 배우자 자리엔 ${G.TEN_GODS[day.branchGod]}(${T.TEN_GOD_TEXT[day.branchGod].short})이 있다냥.</span><span>${T.STAGE_TEXT[day.stage]}</span></div>`;
}

function strengthBody(s) {
  const st = s.strength;
  const tags = st.favor.map((e) => `<span class="tag el ${EL_CLASS[e]}">반가운 ${G.ELEMENTS[e]}</span>`).join('') + st.avoid.map((e) => `<span class="tag el ${EL_CLASS[e]}">부담되는 ${G.ELEMENTS[e]}</span>`).join('');
  return `<div><div class="meter"><i style="left:${st.score}%"></i></div><div class="meter-labels"><span>신약</span><span>${st.label} · ${st.score}</span><span>신강</span></div></div>
    ${say(T.STRENGTH_TEXT[st.label].text)}
    ${tags ? `<div class="tags">${tags}</div>` : ''}
    ${st.johu ? say(`${st.johu.text}냥.`) : ''}
    <p class="sub">간단히 계산한 거라 참고만 하라냥. 제대로 된 판단은 AI 복붙 탭에서 물어보라냥.</p>`;
}

function elementHeadline(s) {
  const c = s.elements.count;
  const none = c.map((n, i) => (n === 0 ? i : -1)).filter((i) => i >= 0);
  if (none.length) { const e = T.ELEMENT_TEXT[none[0]]; return `${josa(none.map((i) => T.ELEMENT_TEXT[i].short).join('·'), '이', '가')} 하나도 없다냥! ${e.color} 수혈이 시급하다냥`; }
  const top = c.indexOf(Math.max(...c));
  if (c[top] >= 3) return `${josa(T.ELEMENT_TEXT[top].short, '이', '가')} ${c[top]}개나 된다냥, ${T.ELEMENT_TEXT[top].trait} 과다 주의냥`;
  return '다섯 기운이 골고루다냥, 편식 없는 냥이';
}

function elementBody(s) {
  const total = s.pillars.length * 2;
  const notes = [];
  s.elements.count.forEach((c, i) => {
    if (c === 0) notes.push(`<b>${T.ELEMENT_TEXT[i].name} 없음</b> ${T.ELEMENT_TEXT[i].none}`);
    else if (c >= 3) notes.push(`<b>${T.ELEMENT_TEXT[i].name} ${c}개</b> ${T.ELEMENT_TEXT[i].many}`);
  });
  return `<div class="bars">${s.elements.count.map((c, i) => bar(T.ELEMENT_TEXT[i].name, c / total, `${c}개`, EL_CLASS[i])).join('')}</div>
    <p class="sub">양 ${s.elements.yang} · 음 ${s.elements.yin} · 지장간까지 치면 ${s.elements.withHidden.map((v, i) => `${G.ELEMENTS[i]} ${v}`).join(' ')}</p>
    ${notes.length ? `<div class="list">${notes.map((n) => `<div class="item">${n}</div>`).join('')}</div>` : say('치우친 데가 없어서 무난하다냥.')}`;
}

function tenGodBody(s) {
  const max = s.pillars.length * 2 - 1;
  const notes = [];
  s.groupCount.forEach((c, i) => {
    if (c === 0) notes.push(`<b>${T.GROUP_TEXT[i].name} 없음</b> ${T.GROUP_TEXT[i].none}`);
    else if (c >= 3) notes.push(`<b>${T.GROUP_TEXT[i].name} ${c}개</b> ${T.GROUP_TEXT[i].many}`);
  });
  const present = s.godCount.map((c, i) => (c ? i : -1)).filter((i) => i >= 0);
  return `<div class="bars">${s.groupCount.map((c, i) => bar(G.TEN_GOD_GROUPS[i], c / max, `${c}개`)).join('')}</div>
    ${notes.length ? `<div class="list">${notes.map((n) => `<div class="item">${n}</div>`).join('')}</div>` : ''}
    <div class="list">${present.map((i) => `<div class="item"><b>${G.TEN_GODS[i]} ${s.godCount[i]}</b> <small>${T.TEN_GOD_TEXT[i].short}</small><br>${T.TEN_GOD_TEXT[i].text}</div>`).join('')}</div>`;
}

function relationHeadline(s) {
  const clash = s.relations.find((r) => ['충', '삼형', '형'].includes(r.type));
  if (clash) return `${clash.text.split(' (')[0]}, 부딪쳐야 움직이는 팔자다냥`;
  const love = s.relations.find((r) => r.type === '원진');
  if (love) return `${love.text}, 애증의 발톱 주의냥`;
  const hap = s.relations.find((r) => ['삼합', '방합', '육합', '천간합', '반합'].includes(r.type));
  if (hap) return `${hap.text.split(' (')[0]}, 끌어당기는 인연이 있다냥`;
  return '글자끼리 싸움 없이 조용하다냥';
}

function relationBody(s) {
  if (!s.relations.length) return say('합도 충도 없어서 글자들이 제 할 일만 한다냥.');
  return `<div class="list">${s.relations.map((r) => `<div class="item"><b>${r.text}</b> <small>${r.type}${r.where ? ` · ${r.where}` : ''}</small><br>${T.RELATION_TEXT[r.type] || ''}</div>`).join('')}</div>`;
}

function sinsalHeadline(s) {
  const names = s.sinsal.map((x) => x.name);
  const hit = T.SINSAL_PRIORITY.find((n) => names.includes(n));
  return hit ? T.SINSAL_TEXT[hit].catch : (names.length ? '숨은 별들을 찾아봤다냥' : '눈에 띄는 별은 없다냥, 평범이 복이다냥');
}

function sinsalBody(s) {
  if (!s.sinsal.length) return say('두드러진 신살이 없다냥.');
  return `<div class="list">${s.sinsal.map((x) => `<div class="item"><b>${x.name}</b> <small>${x.where.join('·')}</small><br>${T.SINSAL_TEXT[x.name]?.text || ''}</div>`).join('')}</div>
    <p class="sub">공망은 ${s.gongmang.map((b) => G.BRANCHES[b]).join('·')}다냥.</p>`;
}

function sajuView(s) {
  const d = T.DAY_MASTER[s.dayStem];
  const month = s.pillars.find((p) => p.pos === '월');
  const topGroup = s.groupCount.indexOf(Math.max(...s.groupCount));
  return [
    acc('sparkle', `${T.BRANCH_SEASON[month.branch]}에 태어난 ${d.nick} 냥이`, pillarsBody(s), true),
    acc('user', d.catch, characterBody(s)),
    acc('zap', T.STRENGTH_TEXT[s.strength.label].catch, strengthBody(s)),
    acc('layers', elementHeadline(s), elementBody(s)),
    acc('brief', T.GROUP_TEXT[topGroup].catch, tenGodBody(s)),
    acc('swords', relationHeadline(s), relationBody(s)),
    acc('star', sinsalHeadline(s), sinsalBody(s)),
  ].join('');
}

// ── 운세 (대운 → 년운 → 월운 → 일운) ───────────────
const WD = ['일', '월', '화', '수', '목', '금', '토'];
const dayKey = (x) => `${x.y}-${x.m}-${x.d}`;

/** 고른 값이 비었거나 범위를 벗어나면 지금 시점에 맞춰 채운다 */
function luckState(s) {
  const L = state.luck;
  const now = Date.now();
  const today = partsAt(now, 540);
  const list = s.daeun.list;
  if (!(L.d >= 0 && L.d < list.length)) L.d = Math.max(0, list.findIndex((x) => x.current));
  const daeun = list[L.d];
  const years = Array.from({ length: 10 }, (_, i) => seunOf(s.dayStem, daeun.startYear + i, s.solar.y));
  if (!years.some((y) => y.year === L.year)) L.year = years.some((y) => y.year === today.y) ? today.y : years[0].year;
  const seun = years.find((y) => y.year === L.year);
  const months = wolunOf(s.dayStem, L.year);
  if (!(L.month >= 1 && L.month <= 12)) L.month = (months.find((m) => now >= m.start && now < m.end) || months[0]).month;
  const wolun = months[L.month - 1];
  const days = ilunOf(s.dayStem, wolun.start, wolun.end);
  const isToday = (x) => x.y === today.y && x.m === today.m && x.d === today.d;
  if (!days.some((x) => dayKey(x) === L.day)) L.day = dayKey(days.find(isToday) || days[0]);
  const ilun = days.find((x) => dayKey(x) === L.day);
  return { daeun, years, seun, months, wolun, days, ilun, today, now, isToday, chain: { daeun, seun, wolun, ilun } };
}

function luckCell(x, top, attr, sel, now) {
  return `<button type="button" class="luck${sel ? ' sel' : ''}${now ? ' now' : ''}" ${attr} aria-pressed="${sel}"><span class="age">${top}</span>
    <b><i class="${EL_CLASS[G.STEM_ELEMENT[x.gz % 10]]}">${G.STEMS_HANJA[x.gz % 10]}</i><i class="${EL_CLASS[G.BRANCH_ELEMENT[x.gz % 12]]}">${G.BRANCHES_HANJA[x.gz % 12]}</i></b>
    <span class="g">${G.TEN_GODS[x.stemGod]}<br>${G.TEN_GODS[x.branchGod]}</span></button>`;
}

function luckPane(s, level, title, cells, x) {
  const rel = luckRelations(s.pillars, x.gz).map((r) => `${r.where} ${r.text.split(' (')[0]}`);
  const label = `AI에 묻기`;
  const aria = `이 ${LUCK_NAME[level]} 복사${state.ai ? `하고 ${state.ai} 열기` : '하기'}`;
  const btn = state.ai
    ? `<a class="btn mini" href="${AI_SITES.find((x2) => x2[0] === state.ai)[1]}" target="_blank" rel="noopener" data-luck="${level}" aria-label="${aria}">${label}</a>`
    : `<button class="btn mini" type="button" data-luck="${level}" aria-label="${aria}">${label}</button>`;
  return `<section class="pane tight">
      <div class="head"><h2>${title}</h2>${btn}</div>
      <div class="scroller" data-level="${level}">${cells}</div>
      <p class="say"><b>${luckLabel(level, x)}</b><br>${T.TEN_GOD_TEXT[x.stemGod].name} 기운: ${T.TEN_GOD_TEXT[x.stemGod].text}</p>
      <p class="sub">${G.TEN_GODS[x.stemGod]}·${G.TEN_GODS[x.branchGod]}, 12운성 ${G.STAGES[x.stage]}${rel.length ? ` · 원국과 ${rel.join(', ')}` : ''}</p>
      <p class="status" data-status="${level}" role="status"></p>
    </section>`;
}

function luckView(s) {
  const v = luckState(s);
  const L = state.luck;
  const nowYear = v.today.y;
  return `<section class="pane tight">
      <div class="field"><span class="lab">"AI에 묻기"를 누르면 복사하고 열 곳</span>
        <div class="seg">${[...AI_SITES.map((x) => x[0]), ''].map((n) => `<label><input type="radio" name="ai" value="${n}" ${state.ai === n ? 'checked' : ''}>${n || '복사만'}</label>`).join('')}</div></div>
      <p class="sub">칸을 누르면 아래가 그 시기로 바뀐다냥. 분홍 글자가 지금이다냥.</p>
    </section>
    ${luckPane(s, 'daeun', `대운 · ${s.daeun.forward ? '순행' : '역행'} ${s.daeun.number}`, s.daeun.list.map((x, i) => luckCell(x, `${x.age}세`, `data-d="${i}"`, i === L.d, x.current)).join(''), v.daeun)}
    ${luckPane(s, 'seun', `년운 · ${v.daeun.name} 대운`, v.years.map((x) => luckCell(x, `${x.year}`, `data-y="${x.year}"`, x.year === L.year, x.year === nowYear)).join(''), v.seun)}
    ${luckPane(s, 'wolun', `월운 · ${L.year}년`, v.months.map((x) => luckCell(x, `${x.month}월`, `data-m="${x.month}"`, x.month === L.month, v.now >= x.start && v.now < x.end)).join(''), v.wolun)}
    ${luckPane(s, 'ilun', `일운 · ${L.year}년 ${L.month}월`, v.days.map((x) => luckCell(x, `${x.m}/${x.d} ${WD[x.weekday]}`, `data-day="${dayKey(x)}"`, dayKey(x) === L.day, v.isToday(x))).join(''), v.ilun)}`;
}

/** 다시 그린 뒤 가로 목록 위치: 누른 줄과 그 윗줄은 그대로, 새로 바뀐 아랫줄은 고른 칸이 가운데 오게 */
function placeScrollers(kept = {}, keepUpTo = -1) {
  document.querySelectorAll('.scroller[data-level]').forEach((sc) => {
    const idx = LUCK_LEVELS.indexOf(sc.dataset.level);
    const sel = sc.querySelector('.sel');
    if (idx <= keepUpTo && kept[sc.dataset.level] !== undefined) sc.scrollLeft = kept[sc.dataset.level];
    else if (sel) sc.scrollLeft = sel.offsetLeft - (sc.clientWidth - sel.offsetWidth) / 2;
  });
}

// ── 별자리 ──────────────────────────────────────────
function astroView(a) {
  const sun = A.SIGN_TEXT[a.sun.sign], moon = A.SIGN_TEXT[a.moon.sign], asc = a.asc ? A.SIGN_TEXT[a.asc.sign] : null;
  const cell = (k, p) => (p
    ? `<div><span class="sym">${SIGN_SYMBOLS[p.sign]}</span><span class="k">${k}</span><span class="v">${SIGNS[p.sign]}</span><span class="d">${p.deg}</span></div>`
    : `<div><span class="sym">?</span><span class="k">${k}</span><span class="v">시간 필요</span><span class="d">&nbsp;</span></div>`);
  const all = [...a.placements, a.node];
  const rows = all.map((p) => `<tr><td><span class="sym">${p.symbol}</span>${p.name}</td><td>${SIGNS[p.sign]}${p.uncertain ? ' ?' : ''}</td><td>${p.deg}${p.retro && p.key !== 'Node' ? ' <small>역행</small>' : ''}</td><td>${p.house ?? '–'}</td></tr>`).join('')
    + (a.asc ? `<tr><td><span class="sym"></span>상승점</td><td>${SIGNS[a.asc.sign]}</td><td>${a.asc.deg}</td><td>1</td></tr><tr><td><span class="sym"></span>중천</td><td>${SIGNS[a.mc.sign]}</td><td>${a.mc.deg}</td><td>${((a.mc.sign - a.asc.sign + 12) % 12) + 1}</td></tr>` : '');
  const personal = a.placements.filter((p) => ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'].includes(p.key));
  const maxEl = Math.max(...a.elements, 1);
  const topEl = a.elements.indexOf(maxEl);
  const topMode = a.modes.indexOf(Math.max(...a.modes));
  const elNotes = a.elements.map((c, i) => (c === 0 ? `<b>${W_ELEMENTS[i]} 없음</b> ${A.W_ELEMENT_TEXT[i].none}` : c === maxEl ? `<b>${W_ELEMENTS[i]} ${c}점</b> ${A.W_ELEMENT_TEXT[i].many}` : null)).filter(Boolean);
  const aspects = a.aspects.slice(0, 8);
  const out = [
    acc('sparkle', `태양 ${sun.name} · 달 ${moon.name}${asc ? ` · 상승 ${asc.name}` : ''}다냥`,
      `<div class="big3">${cell('태양', a.sun)}${cell('달', a.moon)}${cell('상승', a.asc)}</div>
       ${a.asc ? '' : '<div class="note"><span>태어난 시간을 몰라서 상승궁과 하우스는 못 봤다냥. 달도 6°쯤 틀릴 수 있다냥.</span></div>'}
       <p class="sub">태양은 겉으로 드러난 나, 달은 속마음, 상승은 남들 눈에 비친 첫인상이다냥.</p>`, true),
    acc('sun', `태양 ${sun.name}, ${sun.catch}`, `<div class="tags">${sun.keywords.map((k) => `<span class="tag y">${k}</span>`).join('')}<span class="tag">${sun.dates}</span><span class="tag">수호성 ${sun.ruler}</span></div>${say(sun.sun)}`),
    acc('moon', `달 ${moon.name}, 속은 ${moon.catch}`, say(moon.moon)),
    asc ? acc('eye', `상승 ${asc.name}, 남들 눈엔 ${asc.catch}`, say(asc.asc)) : '',
    acc('planet', '열 행성이 어디 앉았나 보자냥',
      `<div class="tablewrap"><table><thead><tr><th>천체</th><th>별자리</th><th>도수</th><th>하우스</th></tr></thead><tbody>${rows}</tbody></table></div>
       <div class="list">${personal.map((p) => `<div class="item"><b>${p.name} ${SIGNS[p.sign]}</b> <small>${A.PLANET_TEXT[p.key]}</small><br>${A.SIGN_TEXT[p.sign].style} 드러난다냥.${p.house ? ` 무대는 ${p.house}하우스(${A.HOUSE_TEXT[p.house - 1]})다냥.` : ''}${p.retro ? ' 역행이라 속으로 되새긴다냥.' : ''}</div>`).join('')}</div>`),
    acc('flame', A.W_ELEMENT_TEXT[topEl].catch,
      `<div class="bars">${a.elements.map((c, i) => bar(W_ELEMENTS[i], c / maxEl, `${c}점`)).join('')}</div>
       <div class="list">${elNotes.map((n) => `<div class="item">${n}</div>`).join('')}<div class="item"><b>${W_MODES.map((m, i) => `${m} ${a.modes[i]}`).join(' · ')}</b><br>${A.W_MODE_TEXT[topMode]}</div></div>`),
    acc('angle', aspects.length ? `${aspects[0].a}·${aspects[0].b} ${aspects[0].type}, 제일 진한 각도다냥` : '행성끼리 뚜렷한 각도는 없다냥',
      aspects.length ? `<div class="list">${aspects.map((x) => `<div class="item"><b>${x.a} ${x.symbol} ${x.b}</b> <small>${x.type} · 오차 ${x.orb}°</small><br>${A.ASPECT_TEXT[x.type]}</div>`).join('')}</div>` : say('눈에 띄는 애스펙트가 없다냥.')),
    a.houses ? acc('grid', '삶의 열두 방, 어디가 북적이나 보자냥',
      `<div class="list">${a.houses.map((h) => { const inside = all.filter((p) => p.house === h.house).map((p) => p.name); return `<div class="item"><b>${h.house}하우스 ${SIGNS[h.sign]}</b> <small>${A.HOUSE_TEXT[h.house - 1]}</small>${inside.length ? `<br>${inside.join(', ')}` : ''}</div>`; }).join('')}</div>`) : '',
  ];
  return out.join('');
}

// ── AI 복붙 ─────────────────────────────────────────

function promptText() {
  const p = state.prompt;
  return buildPrompt(state.saju, state.astro, { topics: p.topics, tone: p.tone, question: p.question, include: { saju: p.saju, astro: p.astro } });
}

function aiView() {
  const p = state.prompt;
  return `<section class="pane">
      <h2>뭘 물어볼 거냥?</h2>
      <div class="chips">${TOPICS.map((t) => `<label class="chip"><input type="checkbox" id="topic-${t.key}" data-topic="${t.key}" ${p.topics.includes(t.key) ? 'checked' : ''}>${t.label}</label>`).join('')}</div>
      <div class="field"><span class="lab">AI가 답할 말투</span>
        <div class="seg">${TONES.map((t) => `<label><input type="radio" name="tone" id="tone-${t.key}" value="${t.key}" ${p.tone === t.key ? 'checked' : ''}>${t.label}</label>`).join('')}</div></div>
      <div class="row"><label class="check"><input type="checkbox" id="inc-saju" ${p.saju ? 'checked' : ''}>사주 넣기</label><label class="check"><input type="checkbox" id="inc-astro" ${p.astro ? 'checked' : ''}>별자리 넣기</label></div>
      <div class="field"><label for="question">따로 묻고 싶은 것 (안 써도 된다냥)</label>
        <textarea id="question" placeholder="내년에 이직해도 될까?">${esc(p.question)}</textarea></div>
    </section>
    <section class="pane">
      <h2>복사해서 AI한테 물어보라냥</h2>
      <div class="gobtns">
        ${AI_SITES.map(([n, u]) => `<a class="btn" href="${u}" target="_blank" rel="noopener" data-copy="${n}">복사하고 ${n} 열기</a>`).join('')}
        <button class="btn ghost" type="button" data-copy="">복사만 하기</button>
      </div>
      <p class="status" id="status" role="status"></p>
      <p class="sub">누르면 계산한 내용이 통째로 복사된다냥. 열린 채팅창에 붙여넣기만 하면 끝이다냥.</p>
    </section>
    ${acc('eye', '복사될 내용 미리 보기냥 <span class="sub" id="prompt-len"></span>', '<pre class="prompt" id="prompt-text" tabindex="0"></pre>')}`;
}

function refreshPrompt() {
  const el = $('prompt-text');
  if (!el) return;
  const text = promptText();
  el.textContent = text;
  $('prompt-len').textContent = `${text.length.toLocaleString('ko-KR')}자`;
}

/** 누른 그 자리에서 바로 복사가 끝나도록 동기 방식부터 시도한다 (바로 다른 앱으로 넘어가도 복사가 남게) */
function copyNow(text) {
  try { if (window.AndroidBridge?.copy) { window.AndroidBridge.copy(text); return true; } } catch { /* 다음 방법 */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0';
    document.body.appendChild(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    ta.remove();
    if (ok) return true;
  } catch { /* 다음 방법 */ }
  try { navigator.clipboard.writeText(text).catch(() => {}); return true; } catch { return false; }
}

// ── 그리기 ──────────────────────────────────────────
const TABS = [['saju', 'cat', '사주', '여덟 글자'], ['luck', 'trend', '운세', '대운·년·월·일'], ['astro', 'sparkle', '별자리', '열 행성'], ['ai', 'copy', 'AI 복붙', 'GPT·Claude']];
const sameProfile = (x, f) => ['name', 'gender', 'calendar', 'leap', 'year', 'month', 'day', 'hour', 'minute', 'unknown', 'place'].every((k) => x[k] === f[k]);

function renderSaved() {
  const el = $('saved');
  el.hidden = state.saved.length === 0;
  el.innerHTML = state.saved.map((f, i) => `<span class="pill"><button type="button" data-load="${i}">${esc(f.name || `${f.year}.${f.month}.${f.day}`)}</button><button type="button" class="x" data-del="${i}" aria-label="${esc(f.name || '저장한 사람')} 지우기">×</button></span>`).join('');
}

function render() {
  const s = state.saju;
  const result = state.view === 'result' && !!s;
  $('form').hidden = result;
  $('result').hidden = !result;
  $('tabs').hidden = !result;
  document.body.classList.toggle('has-tabs', result);
  for (const id of ['who', 'save-btn', 'edit-btn']) $(id).hidden = !result;
  $('back').hidden = !s;
  $('demo').hidden = !!s;
  if (!result) return;
  const f = state.form;
  $('who').innerHTML = `<b>${esc(s.name || '이름 없는 냥이')}</b><span>${s.solar.y}.${s.solar.m}.${s.solar.d}${s.timeKnown ? ` ${pad2(s.wall.h)}:${pad2(s.wall.mi)}` : ''} · ${esc(s.input.placeName)} · ${s.gender === 'M' ? '남' : '여'}</span>`;
  $('save-btn').classList.toggle('on', state.saved.some((x) => sameProfile(x, f)));
  $('tabs').innerHTML = TABS.map(([k, icon, label, sub]) => `<button type="button" role="tab" aria-selected="${state.tab === k}" data-tab="${k}">${ICON[icon]}<b>${label}</b><span>${sub}</span></button>`).join('');
  $('result').innerHTML = state.tab === 'saju' ? sajuView(s) : state.tab === 'luck' ? luckView(s) : state.tab === 'astro' ? astroView(state.astro) : aiView();
  if (state.tab === 'ai') refreshPrompt();
  if (state.tab === 'luck') placeScrollers();
}

function go(view) { state.view = view; render(); window.scrollTo(0, 0); }

// ── 이벤트 ──────────────────────────────────────────
function tryAnalyze(f, opts) {
  const err = $('error');
  try { analyze(f, opts); err.hidden = true; window.scrollTo(0, 0); } catch (ex) { err.textContent = ex.message; err.hidden = false; }
}

function bind() {
  $('form').addEventListener('submit', (e) => { e.preventDefault(); tryAnalyze(readForm()); });
  $('demo').addEventListener('click', () => tryAnalyze({ ...EXAMPLE }, { example: true }));
  $('back').addEventListener('click', () => go('result'));
  $('who').addEventListener('click', () => go('form'));
  $('edit-btn').addEventListener('click', () => go('form'));
  $('save-btn').addEventListener('click', () => {
    const f = { ...state.form };
    const had = state.saved.some((x) => sameProfile(x, f));
    state.saved = had ? state.saved.filter((x) => !sameProfile(x, f)) : [f, ...state.saved].slice(0, 12);
    store.set('manse.saved', state.saved);
    renderSaved();
    $('save-btn').classList.toggle('on', !had);
  });
  $('form').addEventListener('change', (e) => {
    if (e.target.id === 'sijin' && e.target.value !== '') {
      let korea = true;
      try { korea = resolvePlace(readForm()).tz === 'Asia/Seoul'; } catch { /* 직접 입력이 비어 있으면 한국으로 가정 */ }
      $('hour').value = (Number(e.target.value) * 2) % 24;
      $('minute').value = korea && $('lmt').value !== 'none' ? 30 : 0; // 한국은 경도 보정으로 30분쯤 늦게 시가 바뀐다
    }
    syncForm();
  });
  $('saved').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.load !== undefined) {
      const f = state.saved[Number(b.dataset.load)];
      writeForm(f);
      tryAnalyze({ ...f });
    } else if (b.dataset.del !== undefined) {
      state.saved.splice(Number(b.dataset.del), 1);
      store.set('manse.saved', state.saved);
      renderSaved();
    }
  });
  $('tabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tab]');
    if (!b || state.tab === b.dataset.tab) return;
    state.tab = b.dataset.tab; render(); window.scrollTo(0, 0);
  });
  $('result').addEventListener('click', (e) => {
    const cell = e.target.closest('button.luck');
    if (cell) {
      const L = state.luck;
      const level = cell.closest('.scroller').dataset.level;
      if (level === 'daeun') Object.assign(L, { d: Number(cell.dataset.d), year: null, month: null, day: null });
      else if (level === 'seun') Object.assign(L, { year: Number(cell.dataset.y), month: null, day: null });
      else if (level === 'wolun') Object.assign(L, { month: Number(cell.dataset.m), day: null });
      else L.day = cell.dataset.day;
      const kept = {};
      document.querySelectorAll('.scroller[data-level]').forEach((sc) => { kept[sc.dataset.level] = sc.scrollLeft; });
      const y = window.scrollY;
      render();
      placeScrollers(kept, LUCK_LEVELS.indexOf(level));
      window.scrollTo(0, y);
      return;
    }
    const lb = e.target.closest('[data-luck]');
    if (lb) {
      const level = lb.dataset.luck;
      const ok = copyNow(buildLuckPrompt(state.saju, level, luckState(state.saju).chain, { tone: state.prompt.tone }));
      const st = document.querySelector(`[data-status="${level}"]`);
      st.textContent = ok ? (state.ai ? `복사했다냥! ${state.ai} 채팅창에 붙여넣기만 하라냥.` : '복사했다냥! AI 채팅창에 붙여넣으라냥.') : '복사가 막혔다냥. AI 복붙 탭에서 다시 해 보라냥.';
      return;
    }
    const b = e.target.closest('[data-copy]');
    if (!b) return;
    const ok = copyNow(promptText()); // 링크는 그대로 열리게 두고 복사만 먼저 끝낸다
    const site = b.dataset.copy;
    $('status').textContent = ok
      ? (site ? `복사했다냥! ${site} 채팅창에 붙여넣기만 하라냥.` : '복사했다냥! 아무 AI 채팅창에 붙여넣으라냥.')
      : '복사가 막혔다냥. 아래 미리 보기를 펼쳐서 길게 눌러 복사하라냥.';
  });
  const onPromptInput = (e) => {
    const t = e.target;
    const p = state.prompt;
    if (t.name === 'ai') {
      state.ai = t.value;
      store.set('manse.ai', state.ai);
      const kept = {};
      document.querySelectorAll('.scroller[data-level]').forEach((sc) => { kept[sc.dataset.level] = sc.scrollLeft; });
      const y = window.scrollY;
      render(); placeScrollers(kept, LUCK_LEVELS.length); window.scrollTo(0, y);
      return;
    }
    if (t.dataset.topic) p.topics = TOPICS.map((x) => x.key).filter((k) => $(`topic-${k}`)?.checked);
    else if (t.name === 'tone') p.tone = t.value;
    else if (t.id === 'inc-saju' || t.id === 'inc-astro') {
      if (!$('inc-saju').checked && !$('inc-astro').checked) t.checked = true; // 둘 다 끌 수는 없다
      p.saju = $('inc-saju').checked; p.astro = $('inc-astro').checked;
    } else if (t.id === 'question') p.question = t.value;
    else return;
    store.set('manse.prompt', p);
    refreshPrompt();
  };
  $('result').addEventListener('change', onPromptInput);
  $('result').addEventListener('input', (e) => { if (e.target.id === 'question') onPromptInput(e); });
}

function start(hot = {}) {
  initForm();
  bind();
  state.saved = store.get('manse.saved', []);
  Object.assign(state.prompt, store.get('manse.prompt', {}), hot.prompt || {});
  if (!TONES.some((t) => t.key === state.prompt.tone)) state.prompt.tone = 'cat';
  const ai = store.get('manse.ai', 'ChatGPT');
  state.ai = ai === '' || AI_SITES.some((x) => x[0] === ai) ? ai : 'ChatGPT';
  if (TABS.some((t) => t[0] === hot.tab)) state.tab = hot.tab;
  renderSaved();
  const last = hot.form || store.get('manse.last', null);
  if (last) {
    writeForm(last);
    try { analyze({ ...last }); } catch { /* 저장된 값이 깨졌으면 입력 화면부터 */ }
  } else {
    writeForm({ ...EXAMPLE, name: '', year: '', month: '', day: '', hour: '', minute: '' });
  }
  render();
  window.claude?.hot?.snapshot?.(() => ({ form: state.isExample ? null : state.form, prompt: state.prompt, tab: state.tab }));
}

if (window.claude?.hot?.ready) window.claude.hot.ready(start);
else start(window.claude?.hot?.data ?? {});
