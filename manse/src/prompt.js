// 계산 결과를 AI에게 그대로 붙여 넣을 수 있는 프롬프트로 조립
import * as G from './core/ganji.js';
import { SIGNS, W_ELEMENTS, W_MODES } from './core/astro.js';
import { fmtDate, fmtTime, partsAt, pad2 } from './core/time.js';
import { luckRelations } from './core/saju.js';

export const TOPICS = [
  { key: 'total', label: '종합 풀이', ask: '사주와 출생 차트를 종합한 전체 풀이 (타고난 그릇, 강점과 약점, 인생의 큰 흐름)' },
  { key: 'character', label: '성격·기질', ask: '성격과 기질, 겉으로 보이는 모습과 속마음의 차이' },
  { key: 'career', label: '직업·적성', ask: '적성에 맞는 직업과 일하는 방식, 피해야 할 환경' },
  { key: 'money', label: '재물운', ask: '재물운과 돈을 버는 방식, 모으는 방법, 조심할 시기' },
  { key: 'love', label: '연애·결혼', ask: '연애 성향, 어울리는 상대, 결혼운과 배우자 자리 해석' },
  { key: 'health', label: '건강', ask: '오행 균형으로 본 건강상 유의점과 생활 습관 조언' },
  { key: 'people', label: '인간관계', ask: '가족·친구·직장에서의 인간관계 패턴과 조언' },
  { key: 'year', label: '올해 운세', ask: '올해 세운과 월운을 바탕으로 한 올해 운세와 달별 흐름' },
  { key: 'daeun', label: '대운 흐름', ask: '대운 10년 단위 흐름, 지금 대운의 의미와 다음 대운 준비' },
];

export const TONES = [
  { key: 'cat', label: '냥냥체', ask: "고양이 점술가 '팔자좋냥' 컨셉으로, 말끝에 '~냥', '~다냥'을 붙여 귀엽게 말해 줘. 말투만 귀엽게 하고 내용은 정확하고 구체적으로." },
  { key: 'friendly', label: '친근', ask: '친한 언니·오빠가 말해 주듯 편안한 말투로, 어려운 용어는 바로 풀어서 설명해 줘.' },
  { key: 'expert', label: '전문가', ask: '경력 많은 명리학자 겸 점성가처럼 근거(어떤 글자·어떤 배치 때문인지)를 짚어 가며 체계적으로 설명해 줘.' },
  { key: 'blunt', label: '솔직', ask: '듣기 좋은 말만 하지 말고 약점과 주의할 점도 돌려 말하지 않고 솔직하게 짚어 줘.' },
];

const el = (i) => G.ELEMENTS[i];
const yy = (yin) => (yin ? '음' : '양');
const god = (i) => (i === null ? '일간(나)' : G.TEN_GODS[i]);
const kst = (ms, off) => { const p = partsAt(ms, off); return `${fmtDate(p)} ${fmtTime(p)}`; };

export function sajuLines(s, { luck = true } = {}) {
  const L = [];
  const p = s.pillars;
  L.push('[사주 원국] (만세력 계산값 — 절기 기준)');
  for (const x of p) {
    const hidden = x.hidden.map((h) => `${G.STEMS[h.stem]}(${G.TEN_GODS[h.god]})`).join(' ');
    L.push(`- ${x.pos}주 ${x.name}(${x.hanja}): 천간 ${G.STEMS[x.stem]} ${yy(x.stemYin)}${el(x.stemElement)} = ${god(x.stemGod)} / 지지 ${G.BRANCHES[x.branch]} ${yy(x.branchYin)}${el(x.branchElement)} = ${G.TEN_GODS[x.branchGod]} / 지장간 ${hidden} / 12운성 ${G.STAGES[x.stage]} / 12신살 ${G.TWELVE_SINSAL[x.sinsalByYear]}(년지 기준)·${G.TWELVE_SINSAL[x.sinsalByDay]}(일지 기준) / 납음 ${x.naeum}${x.gongmang ? ' / 공망' : ''}`);
  }
  if (!s.timeKnown) L.push('- 시주: 태어난 시간을 몰라 제외함');
  L.push(`- 일간: ${G.STEMS[s.dayStem]}${el(G.STEM_ELEMENT[s.dayStem])}(${yy(G.stemYin(s.dayStem))}) / 띠: ${s.animal}띠 / 공망: ${s.gongmang.map((b) => G.BRANCHES[b]).join('·')}`);
  L.push('');
  L.push('[오행·음양 분포]');
  L.push(`- 겉으로 드러난 글자 수: ${s.elements.count.map((c, i) => `${el(i)} ${c}`).join(', ')}`);
  L.push(`- 지장간 반영 비중: ${s.elements.withHidden.map((c, i) => `${el(i)} ${c}`).join(', ')}`);
  L.push(`- 음양: 양 ${s.elements.yang} / 음 ${s.elements.yin}`);
  const none = s.elements.count.map((c, i) => (c === 0 ? el(i) : null)).filter(Boolean);
  if (none.length) L.push(`- 없는 오행: ${none.join(', ')}`);
  L.push('');
  L.push('[십성 분포]');
  L.push(`- ${G.TEN_GODS.map((n, i) => `${n} ${s.godCount[i]}`).join(', ')}`);
  L.push(`- 묶음: ${G.TEN_GOD_GROUPS.map((n, i) => `${n} ${s.groupCount[i]}`).join(', ')}`);
  L.push('');
  L.push('[일간 강약] (간이 계산 — 참고용)');
  L.push(`- 일간을 돕는 기운(비겁+인성) 비중 약 ${s.strength.score}% → ${s.strength.label}${s.strength.notes.length ? ` / ${s.strength.notes.join(', ')}` : ''}`);
  if (s.strength.favor.length) L.push(`- 억부 기준 반가운 오행: ${s.strength.favor.map(el).join('·')} / 부담되는 오행: ${s.strength.avoid.map(el).join('·')}`);
  if (s.strength.johu) L.push(`- 조후: ${s.strength.johu.text}`);
  L.push('');
  L.push('[합·충·형·파·해]');
  if (s.relations.length) for (const r of s.relations) L.push(`- ${r.type}: ${r.text}${r.where ? ` (${r.where})` : ''}`);
  else L.push('- 원국 안에 뚜렷한 합·충 없음');
  L.push('');
  L.push('[신살]');
  if (s.sinsal.length) L.push(`- ${s.sinsal.map((x) => `${x.name}(${x.where.join('·')})`).join(', ')}`);
  else L.push('- 해당 없음');
  L.push('');
  L.push(`[대운] ${s.daeun.forward ? '순행' : '역행'}, 대운수 ${s.daeun.number} (만 ${s.daeun.startYears.toFixed(1)}세에 첫 대운 시작, 아래 나이는 세는나이)`);
  for (const d of s.daeun.list) {
    L.push(`- ${d.age}~${d.age + 9}세 (${d.startYear}~${d.startYear + 9}년): ${d.name}(${d.hanja}) — ${G.TEN_GODS[d.stemGod]}/${G.TEN_GODS[d.branchGod]}, 12운성 ${G.STAGES[d.stage]}${d.current ? '  ← 현재 대운' : ''}`);
  }
  if (!luck) return L;
  L.push('');
  L.push('[세운]');
  for (const y of s.seun) L.push(`- ${y.year}년 ${y.name}(${y.hanja}) — ${G.TEN_GODS[y.stemGod]}/${G.TEN_GODS[y.branchGod]}, 12운성 ${G.STAGES[y.stage]}${y.current ? '  ← 올해' : ''}`);
  L.push('');
  L.push(`[${s.nowYear}년 월운] (절입일 기준, 한국 시간)`);
  for (const w of s.wolun) {
    const t = partsAt(w.start, 540);
    L.push(`- ${w.month}월 (${t.m}/${t.d} ${w.term}~): ${w.name}(${w.hanja}) — ${G.TEN_GODS[w.stemGod]}/${G.TEN_GODS[w.branchGod]}, 12운성 ${G.STAGES[w.stage]}`);
  }
  return L;
}

export function astroLines(a) {
  const L = [];
  L.push('[서양 점성술 출생 차트] (열대 황도대, 홀사인 하우스)');
  const row = (p) => `- ${p.name}: ${SIGNS[p.sign]} ${p.deg}${p.house ? ` / ${p.house}하우스` : ''}${p.retro && p.key !== 'Node' ? ' / 역행' : ''}${p.uncertain ? ' (시간 미상이라 별자리 경계에 걸림 — 불확실)' : ''}`;
  for (const p of a.placements) L.push(row(p));
  L.push(row(a.node));
  if (a.asc) {
    L.push(`- 상승점(ASC): ${SIGNS[a.asc.sign]} ${a.asc.deg}`);
    L.push(`- 중천(MC): ${SIGNS[a.mc.sign]} ${a.mc.deg}`);
  } else {
    L.push('- 상승점·하우스: 태어난 시간을 몰라 제외함 (달의 위치도 ±6° 오차 가능)');
  }
  L.push('');
  L.push('[원소·양태 균형] (태양·달·상승 2점, 수성~토성 1점)');
  L.push(`- 원소: ${W_ELEMENTS.map((n, i) => `${n} ${a.elements[i]}`).join(', ')}`);
  L.push(`- 양태: ${W_MODES.map((n, i) => `${n} ${a.modes[i]}`).join(', ')}`);
  L.push('');
  L.push('[주요 애스펙트] (오차 작은 순)');
  if (a.aspects.length) for (const x of a.aspects.slice(0, 18)) L.push(`- ${x.a} ${x.type}(${x.symbol}) ${x.b} — 오차 ${x.orb}°`);
  else L.push('- 뚜렷한 애스펙트 없음');
  return L;
}

export function profileLines(s) {
  const L = [];
  L.push('[기본 정보]');
  if (s.name) L.push(`- 이름: ${s.name}`);
  L.push(`- 성별: ${s.gender === 'M' ? '남성' : '여성'}`);
  L.push(`- 양력: ${s.solar.y}년 ${s.solar.m}월 ${s.solar.d}일${s.timeKnown ? ` ${pad2(s.wall.h)}:${pad2(s.wall.mi)}` : ' (시간 모름)'}`);
  if (s.lunar) L.push(`- 음력: ${s.lunar.y}년 ${s.lunar.leap ? '윤' : ''}${s.lunar.m}월 ${s.lunar.d}일`);
  if (s.input.placeName) L.push(`- 태어난 곳: ${s.input.placeName}`);
  if (s.timeKnown) {
    const notes = [];
    if (s.dstMinutes) notes.push(`서머타임 ${s.dstMinutes}분 제외`);
    if (s.lmtMode === 'kr30') notes.push('한국 표준 자오선(동경 127.5°) 기준으로 30분 보정');
    if (s.lmtMode === 'lon') notes.push('출생지 경도 기준 지역시 보정');
    L.push(`- 사주 계산에 쓴 시각: ${fmtDate(s.local)} ${fmtTime(s.local)}${notes.length ? ` (${notes.join(', ')})` : ' (표준시 그대로)'}`);
    L.push(`- 자시 기준: ${s.ziRule === 'zi23' ? '23시부터 다음 날 일주로 봄' : '자정에 날짜가 바뀜(야자시·조자시 구분)'}`);
  }
  L.push(`- 절기: ${s.jeol.prev.name} ${kst(s.jeol.prev.utc, 540)} 이후, ${s.jeol.next.name} ${kst(s.jeol.next.utc, 540)} 이전에 출생 (한국 시간)`);
  return L;
}

/**
 * @param opts {topics:string[], tone:string, question:string, include:{saju:boolean, astro:boolean}}
 */
export function buildPrompt(s, a, opts = {}) {
  const topics = (opts.topics && opts.topics.length ? opts.topics : ['total']).map((k) => TOPICS.find((t) => t.key === k)).filter(Boolean);
  const tone = TONES.find((t) => t.key === opts.tone) || TONES[0];
  const useSaju = opts.include?.saju !== false;
  const useAstro = opts.include?.astro !== false && !!a;
  const who = s.name ? `${s.name} 님` : '이 사람';
  const fields = [useSaju && '사주명리', useAstro && '서양 점성술'].filter(Boolean).join('과 ');
  const today = partsAt(opts.nowMs ?? Date.now(), 540);

  const L = [];
  L.push(`너는 ${fields}에 모두 능통한 상담가야. 아래는 만세력 앱 '팔자좋냥'이 계산한 ${who}의 데이터야.`);
  L.push('계산은 이미 끝났으니 간지나 행성 위치를 다시 계산하지 말고, 아래 값을 그대로 근거로 삼아 풀이해 줘.');
  L.push('');
  L.push(...profileLines(s));
  L.push(`- 오늘 날짜: ${today.y}년 ${today.m}월 ${today.d}일 (만 나이 계산과 현재 운 판단에 사용)`);
  L.push('');
  if (useSaju) { L.push(...sajuLines(s)); L.push(''); }
  if (useAstro) { L.push(...astroLines(a)); L.push(''); }
  if (s.warnings.length) {
    L.push('[계산상 유의점]');
    for (const w of s.warnings) L.push(`- ${w.text}`);
    L.push('');
  }
  L.push('[부탁하는 것]');
  topics.forEach((t, i) => L.push(`${i + 1}. ${t.ask}`));
  if (opts.question && opts.question.trim()) L.push(`${topics.length + 1}. 추가 질문: ${opts.question.trim()}`);
  L.push('');
  L.push('[답변 방식]');
  L.push(`- ${tone.ask}`);
  L.push('- 각 해석마다 어떤 글자·십성·신살·행성 배치 때문에 그렇게 보는지 근거를 함께 적어 줘.');
  if (useSaju && useAstro) L.push('- 사주와 점성술이 같은 이야기를 하는 부분과 서로 다르게 말하는 부분을 구분해서 정리해 줘.');
  L.push('- 일간 강약과 용신은 위의 간이 계산을 참고하되, 원국 전체를 보고 네 판단을 따로 밝혀 줘.');
  L.push('- 좋은 점만 말하지 말고 조심할 점과 그에 대한 현실적인 조언도 같이 줘.');
  L.push('- 마지막에 핵심을 3~5줄로 요약해 줘.');
  return L.join('\n');
}

// ── 고른 운(대운·세운·월운·일운)만 물어보는 프롬프트 ──
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
export const LUCK_LEVELS = ['daeun', 'seun', 'wolun', 'ilun'];
export const LUCK_NAME = { daeun: '대운', seun: '세운', wolun: '월운', ilun: '일운' };
const LUCK_ASK = {
  daeun: '이 대운 10년의 큰 흐름을 풀이해 줘. 원국과의 합·충으로 달라지는 점, 일·돈·관계·건강에서 오는 기회와 조심할 것, 이 시기에 해 두면 좋은 일을 알려 줘.',
  seun: '이 해의 운세를 풀이해 줘. 대운과 세운이 원국에 함께 주는 영향, 일·돈·연애·건강별 흐름, 특히 조심할 시기와 밀어붙여도 좋은 시기를 알려 줘.',
  wolun: '이 달의 운세를 풀이해 줘. 대운·세운·월운이 겹쳐서 원국에 주는 영향, 이번 달에 힘쓸 일과 피할 일, 주 단위로 신경 쓸 점을 알려 줘.',
  ilun: '이 날 하루의 운세를 풀이해 줘. 그날 일진이 원국과 이루는 관계, 잘 풀리는 일과 조심할 일, 하루를 보내는 요령을 구체적으로 알려 줘.',
};

export function luckLabel(level, x) {
  if (level === 'daeun') return `${x.age}~${x.age + 9}세 ${x.name} 대운 (${x.startYear}~${x.startYear + 9}년)`;
  if (level === 'seun') return `${x.year}년 ${x.name}년 (${x.age}세)`;
  if (level === 'wolun') { const t = partsAt(x.start, 540); const e = partsAt(x.end - 86400000, 540); return `${x.month}월 ${x.name}월 (${t.m}/${t.d} ${x.term} ~ ${e.m}/${e.d})`; }
  return `${x.y}년 ${x.m}월 ${x.d}일 ${WEEKDAYS[x.weekday]}요일 ${x.name}일`;
}

/** @param chain {daeun, seun, wolun, ilun} — 고른 운들. level 까지만 쓴다 */
export function buildLuckPrompt(s, level, chain, opts = {}) {
  const tone = TONES.find((t) => t.key === opts.tone) || TONES[0];
  const who = s.name ? `${s.name} 님` : '이 사람';
  const today = partsAt(opts.nowMs ?? Date.now(), 540);
  const L = [];
  L.push(`너는 사주명리에 능통한 상담가야. 아래는 만세력 앱 '팔자좋냥'이 계산한 ${who}의 데이터야.`);
  L.push('계산은 이미 끝났으니 간지를 다시 계산하지 말고, 아래 값을 그대로 근거로 삼아 풀이해 줘.');
  L.push('');
  L.push(...profileLines(s));
  L.push(`- 오늘 날짜: ${today.y}년 ${today.m}월 ${today.d}일`);
  L.push('');
  L.push(...sajuLines(s, { luck: false }));
  L.push('');
  L.push(`[지금 물어보는 운] — ${LUCK_NAME[level]}`);
  for (const lv of LUCK_LEVELS.slice(0, LUCK_LEVELS.indexOf(level) + 1)) {
    const x = chain[lv];
    if (!x) continue;
    const rel = luckRelations(s.pillars, x.gz).map((r) => `${r.where}와 ${r.text}`);
    L.push(`- ${LUCK_NAME[lv]}: ${luckLabel(lv, x)} ${x.hanja} — 천간 ${G.TEN_GODS[x.stemGod]} / 지지 ${G.TEN_GODS[x.branchGod]}, 12운성 ${G.STAGES[x.stage]}${rel.length ? ` / 원국과: ${rel.join(', ')}` : ' / 원국과 뚜렷한 합·충 없음'}`);
  }
  L.push('');
  L.push('[부탁하는 것]');
  L.push(`1. ${LUCK_ASK[level]}`);
  if (opts.question && opts.question.trim()) L.push(`2. 추가 질문: ${opts.question.trim()}`);
  L.push('');
  L.push('[답변 방식]');
  L.push(`- ${tone.ask}`);
  L.push('- 해석마다 어떤 글자·십성·합충 때문에 그렇게 보는지 근거를 함께 적어 줘.');
  L.push('- 좋은 점만 말하지 말고 조심할 점과 현실적인 조언도 같이 줘.');
  L.push('- 마지막에 핵심을 3줄로 요약해 줘.');
  return L.join('\n');
}

// ── 궁합 ──
const GOOD_TYPES = ['천간합', '육합', '반합'];
const SIGN_REL_NAME = { same: '같은 별자리', element: '같은 원소(삼분 관계)', friend: '잘 맞는 원소(육분 관계)', opposite: '마주 보는 별자리(충)', square: '부딪히는 별자리(사분)', other: '접점이 적은 관계' };

/**
 * @param me, other {saju, astro}  @param m matchSaju 결과  @param ma matchAstro 결과
 */
export function buildMatchPrompt(me, other, m, ma, opts = {}) {
  const tone = TONES.find((t) => t.key === opts.tone) || TONES[0];
  const a = me.saju, b = other.saju;
  const na = a.name || '첫 번째 사람', nb = b.name || '두 번째 사람';
  const day = (s) => s.pillars.find((p) => p.pos === '일');
  const today = partsAt(opts.nowMs ?? Date.now(), 540);
  const L = [];
  L.push(`너는 사주명리와 서양 점성술에 능통한 궁합 상담가야. 아래는 만세력 앱 '팔자좋냥'이 계산한 두 사람(${na}, ${nb})의 데이터야.`);
  L.push('계산은 이미 끝났으니 간지나 행성 위치를 다시 계산하지 말고, 아래 값을 그대로 근거로 삼아 궁합을 풀이해 줘.');
  L.push(`오늘 날짜: ${today.y}년 ${today.m}월 ${today.d}일`);
  for (const [label, x] of [[`첫 번째 사람 — ${na}`, me], [`두 번째 사람 — ${nb}`, other]]) {
    L.push('', `━━━ ${label} ━━━`);
    L.push(...profileLines(x.saju), '', ...sajuLines(x.saju, { luck: false }), '', ...astroLines(x.astro));
  }
  L.push('', '━━━ 앱이 미리 찾아 둔 두 사람 사이의 관계 ━━━');
  L.push('[사주]');
  L.push(`- 일간: ${na} ${day(a).hanja[0]}(${G.STEMS[day(a).stem]}) ↔ ${nb} ${day(b).hanja[0]}(${G.STEMS[day(b).stem]}) — ${na}에게 ${nb}는 ${G.TEN_GODS[m.day.godAB]}, ${nb}에게 ${na}는 ${G.TEN_GODS[m.day.godBA]}${m.day.rel ? ` / ${m.day.rel.text}` : ''}`);
  L.push(`- 일지(배우자 자리): ${day(a).hanja[1]} ↔ ${day(b).hanja[1]} — ${m.spouse.rel.length ? m.spouse.rel.map((r) => r.text).join(', ') : (m.spouse.sameBranch ? '같은 글자' : '뚜렷한 합·충 없음')}`);
  for (const key of ['year', 'month']) {
    const part = m.parts.find((x) => x.key === key);
    L.push(`- ${part.title}끼리: ${part.rel.length ? part.rel.map((r) => r.text).join(', ') : '뚜렷한 합·충 없음'}`);
  }
  const fill = [];
  if (m.fill.toA.length) fill.push(`${na}에게 없는 ${m.fill.toA.map(el).join('·')} 기운을 ${nb}가 가짐`);
  if (m.fill.toB.length) fill.push(`${nb}에게 없는 ${m.fill.toB.map(el).join('·')} 기운을 ${na}가 가짐`);
  if (m.fill.favorA) fill.push(`${nb}의 일간 오행이 ${na}에게 반가운 기운(간이 용신)`);
  if (m.fill.favorB) fill.push(`${na}의 일간 오행이 ${nb}에게 반가운 기운(간이 용신)`);
  if (m.fill.avoidA) fill.push(`${nb}의 일간 오행이 ${na}에게 부담되는 기운`);
  if (m.fill.avoidB) fill.push(`${na}의 일간 오행이 ${nb}에게 부담되는 기운`);
  L.push(`- 오행 보완: ${fill.length ? fill.join(' / ') : '특별히 채워 주는 기운 없음'}`);
  L.push(`- 기둥끼리 합·충 (${na}의 기둥 ↔ ${nb}의 기둥): ${m.cross.length ? m.cross.map((r) => `${r.a}주↔${r.b}주 ${r.text}`).join(', ') : '없음'}`);
  L.push('[별자리]');
  L.push(`- 태양 별자리: ${SIGNS[me.astro.sun.sign]} ↔ ${SIGNS[other.astro.sun.sign]} — ${SIGN_REL_NAME[ma.sun]}`);
  L.push(`- 달 별자리: ${SIGNS[me.astro.moon.sign]} ↔ ${SIGNS[other.astro.moon.sign]} — ${SIGN_REL_NAME[ma.moon]}${ma.moonSure ? '' : ' (태어난 시간을 몰라 달 별자리가 하나 옆일 수 있음)'}`);
  L.push(`- 서로의 행성 각도 (${na}의 행성 ↔ ${nb}의 행성): ${ma.aspects.length ? ma.aspects.slice(0, 12).map((x) => `${x.a} ${x.type}(${x.symbol}) ${x.b} 오차 ${x.orb}°`).join(', ') : '뚜렷한 각도 없음'}`);
  L.push(`- 앱의 간이 점수: 사주 ${m.score}점, 별자리 ${ma.score}점 (전통 기준을 단순히 더한 참고값이니 그대로 믿지 말고 네 판단으로 다시 봐 줘)`);
  L.push('', '[부탁하는 것]');
  const asks = [
    '두 사람의 전체 궁합을 한눈에 정리해 줘 (잘 맞는 점, 부딪히는 점).',
    '서로에게 어떤 존재인지 — 일간의 십성 관계와 배우자 자리를 근거로.',
    '연애할 때, 결혼해서 같이 살 때, 돈 문제에서 각각 어떨지.',
    '싸웠을 때 서로 어떻게 풀어야 하는지 구체적인 방법.',
    '두 사람의 대운 흐름을 겹쳐 보고 앞으로 몇 년 중 좋은 시기와 조심할 시기.',
  ];
  asks.forEach((t, i) => L.push(`${i + 1}. ${t}`));
  if (opts.question && opts.question.trim()) L.push(`${asks.length + 1}. 추가 질문: ${opts.question.trim()}`);
  L.push('', '[답변 방식]');
  L.push(`- ${tone.ask}`);
  L.push('- 해석마다 어떤 글자·십성·합충·행성 각도 때문에 그렇게 보는지 근거를 함께 적어 줘.');
  L.push('- 좋은 말만 하지 말고 조심할 점과 현실적인 조언도 같이 줘. 궁합이 나쁘다고 단정하지 말고 맞춰 가는 방법을 알려 줘.');
  L.push('- 마지막에 핵심을 3줄로 요약해 줘.');
  return L.join('\n');
}

