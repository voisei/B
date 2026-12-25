import test from 'node:test';
import assert from 'node:assert/strict';
import lunarJs from 'lunar-javascript';
import { computeSaju, solarTermsOfYear, lunarToSolar, solarToLunar, seunOf, wolunOf, ilunOf, luckRelations } from '../src/core/saju.js';
import { buildPrompt, buildLuckPrompt } from '../src/prompt.js';
import * as G from '../src/core/ganji.js';

const { Solar } = lunarJs;
const hanja = (s) => s.pillars.map((p) => p.hanja).join(' ');
const base = { calendar: 'solar', gender: 'M', tz: 'Asia/Seoul', lon: 126.98, useLmt: false, ziRule: 'zi23', timeKnown: true };

test('알려진 사주: 2000-01-01 12:00 서울', () => {
  const s = computeSaju({ ...base, year: 2000, month: 1, day: 1, hour: 12, minute: 0 });
  assert.equal(hanja(s), '己卯 丙子 戊午 戊午');
  assert.equal(s.animal, '토끼');
});

test('절기 시각이 천문연 발표와 1분 이내', () => {
  const kst = (ms) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 16);
  const near = (ms, y, mo, d, h, mi) => assert.ok(Math.abs(ms - Date.UTC(y, mo - 1, d, h - 9, mi)) <= 60000, kst(ms));
  near(solarTermsOfYear(2024)[2].utc, 2024, 2, 4, 17, 27);  // 입춘
  near(solarTermsOfYear(2025)[2].utc, 2025, 2, 3, 23, 10);
  near(solarTermsOfYear(2024)[5].utc, 2024, 3, 20, 12, 6);  // 춘분
  near(solarTermsOfYear(2024)[23].utc, 2024, 12, 21, 18, 21); // 동지
  assert.equal(solarTermsOfYear(2024)[2].name, '입춘');
});

test('입춘 전후로 년주·월주가 바뀐다', () => {
  const before = computeSaju({ ...base, year: 2024, month: 2, day: 4, hour: 17, minute: 20 });
  const after = computeSaju({ ...base, year: 2024, month: 2, day: 4, hour: 17, minute: 35 });
  assert.equal(before.pillars[0].hanja, '癸卯');
  assert.equal(before.pillars[1].hanja, '乙丑');
  assert.equal(after.pillars[0].hanja, '甲辰');
  assert.equal(after.pillars[1].hanja, '丙寅');
});

test('무작위 날짜 3000개: 독립 구현(lunar-javascript)과 네 기둥이 모두 일치', () => {
  let seed = 20261225;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  for (let i = 0; i < 3000; i++) {
    const y = 1992 + rnd(58), m = 1 + rnd(12), d = 1 + rnd(28), h = rnd(24), mi = rnd(60);
    for (const [rule, sect] of [['zi23', 1], ['midnight', 2]]) {
      const mine = computeSaju({ ...base, tz: 'Asia/Shanghai', ziRule: rule, year: y, month: m, day: d, hour: h, minute: mi });
      const ec = Solar.fromYmdHms(y, m, d, h, mi, 0).getLunar().getEightChar();
      ec.setSect(sect);
      const theirs = [ec.getYear(), ec.getMonth(), ec.getDay(), ec.getTime()].join(' ');
      assert.equal(hanja(mine), theirs, `${y}-${m}-${d} ${h}:${mi} ${rule}`);
    }
  }
});

test('지역시 보정: 서울 23:20 → 22:48 이라 아직 해시', () => {
  const raw = computeSaju({ ...base, year: 1995, month: 6, day: 15, hour: 23, minute: 20 });
  const lmt = computeSaju({ ...base, useLmt: true, year: 1995, month: 6, day: 15, hour: 23, minute: 20 });
  assert.equal(G.BRANCHES[raw.pillars[3].branch], '자');
  assert.equal(G.BRANCHES[lmt.pillars[3].branch], '해');
  assert.equal(`${lmt.local.h}:${lmt.local.mi}`, '22:47');
  assert.notEqual(raw.pillars[2].hanja, lmt.pillars[2].hanja); // 정자시 기준: 보정 전에는 다음 날 일주
});

test('서머타임(1988) 시각은 한 시간 빼고 본다', () => {
  const s = computeSaju({ ...base, year: 1988, month: 7, day: 1, hour: 12, minute: 30 });
  assert.equal(s.dstMinutes, 60);
  assert.equal(s.local.h, 11);
  assert.equal(G.BRANCHES[s.pillars[3].branch], '오'); // 11:30 → 오시
  const s2 = computeSaju({ ...base, year: 1988, month: 7, day: 1, hour: 11, minute: 30 });
  assert.equal(G.BRANCHES[s2.pillars[3].branch], '사');
});

test('음력 변환', () => {
  assert.deepEqual(lunarToSolar(2024, 1, 1, false), { y: 2024, m: 2, d: 10 });
  assert.deepEqual(solarToLunar(2023, 3, 22), { y: 2023, m: 2, d: 1, leap: true }); // 2023 윤2월
  assert.equal(lunarToSolar(2024, 1, 30, false), null); // 2024년 음력 1월은 29일까지
  assert.equal(lunarToSolar(2024, 1, 1, true), null);   // 윤1월 없음
  const a = computeSaju({ ...base, calendar: 'lunar', year: 2024, month: 1, day: 1, hour: 9, minute: 0 });
  const b = computeSaju({ ...base, year: 2024, month: 2, day: 10, hour: 9, minute: 0 });
  assert.equal(hanja(a), hanja(b));
});

test('십성·12운성·대운 방향', () => {
  const s = computeSaju({ ...base, year: 2000, month: 1, day: 1, hour: 12, minute: 0 }, Date.UTC(2026, 11, 25));
  // 일간 戊: 년간 己 = 겁재, 월간 丙 = 편인, 시간 戊 = 비견, 월지 子(癸) = 정재
  assert.equal(G.TEN_GODS[s.pillars[0].stemGod], '겁재');
  assert.equal(G.TEN_GODS[s.pillars[1].stemGod], '편인');
  assert.equal(G.TEN_GODS[s.pillars[3].stemGod], '비견');
  assert.equal(G.TEN_GODS[s.pillars[1].branchGod], '정재');
  assert.equal(G.STAGES[s.pillars[2].stage], '제왕'); // 戊 on 午
  assert.equal(s.daeun.forward, false); // 음년(己) 남자 → 역행
  assert.equal(s.daeun.list[0].hanja, '乙亥');
  // 역행: 직전 절기(대설 1999-12-07 19:47 KST)까지 약 24.7일 → 대운수 8
  assert.equal(s.daeun.number, 8);
  const f = computeSaju({ ...base, gender: 'F', year: 2000, month: 1, day: 1, hour: 12, minute: 0 });
  assert.equal(f.daeun.forward, true);
  assert.equal(f.daeun.list[0].hanja, '丁丑');
  assert.equal(s.seun.find((x) => x.current).hanja, '丙午');
  assert.equal(s.wolun.length, 12);
  assert.equal(s.wolun[0].hanja, '己丑'); // 2026년 1월(소한~) = 乙巳년 축월
  assert.equal(s.wolun[1].hanja, '庚寅'); // 2월(입춘~) = 丙午년 인월
});

test('시간 모름: 세 기둥만', () => {
  const s = computeSaju({ ...base, timeKnown: false, year: 1990, month: 5, day: 5 });
  assert.equal(s.pillars.length, 3);
  assert.ok(s.warnings.some((w) => w.code === 'no-time'));
});

test('표: 공망·12신살', () => {
  assert.deepEqual(G.gongmang(G.ganzhiIndex(0, 0)).map((b) => G.BRANCHES[b]), ['술', '해']);   // 갑자순
  assert.deepEqual(G.gongmang(G.ganzhiIndex(4, 6)).map((b) => G.BRANCHES[b]), ['자', '축']);   // 무오 → 갑인순
  assert.equal(G.TWELVE_SINSAL[G.twelveSinsal(2, 3)], '년살');  // 인오술 → 묘 도화
  assert.equal(G.TWELVE_SINSAL[G.twelveSinsal(6, 8)], '역마살');
  assert.equal(G.TWELVE_SINSAL[G.twelveSinsal(10, 10)], '화개살');
});

test('다른 만세력 앱 화면과 대조: 1999-01-11 13:30 여, 서울', () => {
  const s = computeSaju({ ...base, lmtMode: 'kr30', gender: 'F', year: 1999, month: 1, day: 11, hour: 13, minute: 30 }, Date.UTC(2026, 11, 25));
  assert.equal(hanja(s), '戊寅 乙丑 癸亥 己未');
  assert.equal(`${s.local.h}:${s.local.mi}`, '13:0'); // 화면의 (-30)
  const lon = computeSaju({ ...base, lmtMode: 'lon', gender: 'F', year: 1999, month: 1, day: 11, hour: 13, minute: 30 });
  assert.equal(lon.pillars[3].hanja, '戊午'); // 경도 그대로면 12:58 이라 오시 — 2분 차이로 갈린다
  assert.ok(lon.warnings.some((w) => w.code === 'hour-edge'));
  const era = computeSaju({ ...base, lmtMode: 'kr30', year: 1958, month: 3, day: 3, hour: 13, minute: 10 });
  assert.equal(`${era.local.h}:${era.local.mi}`, '13:10'); // 표준시가 이미 127.5° 였던 시기엔 뺄 게 없다
  assert.deepEqual(s.lunar, { y: 1998, m: 11, d: 24, leap: false });
  assert.equal(s.daeun.forward, false);
  assert.equal(s.daeun.number, 2);
  assert.deepEqual(s.daeun.list.map((d) => `${d.age}${d.hanja}`).slice(2, 10), ['22壬戌', '32辛酉', '42庚申', '52己未', '62戊午', '72丁巳', '82丙辰', '92乙卯']);
  assert.equal(s.daeun.list.find((d) => d.current).hanja, '壬戌');
  const gods = (x) => `${G.TEN_GODS[x.stemGod]}/${G.TEN_GODS[x.branchGod]}/${G.STAGES[x.stage]}`;
  assert.equal(gods(s.daeun.list[3]), '편인/편인/병');       // 辛酉
  const y26 = seunOf(s.dayStem, 2026, 1999);
  assert.equal(`${y26.hanja} ${y26.age}세 ${gods(y26)}`, '丙午 28세 정재/편재/절');
  assert.equal(seunOf(s.dayStem, 2029, 1999).hanja, '己酉');
  const months = wolunOf(s.dayStem, 2026);
  assert.deepEqual(months.slice(3).map((m) => m.hanja), ['壬辰', '癸巳', '甲午', '乙未', '丙申', '丁酉', '戊戌', '己亥', '庚子']); // 4월~12월
  assert.equal(gods(months[11]), '정인/비견/건록');           // 12월 庚子
  assert.equal(gods(months[5]), '상관/편재/절');              // 6월 甲午
  assert.deepEqual(s.elements.count, [2, 0, 4, 0, 2]);        // 木2 火0 土4 金0 水2
});

test('일운: 절입일부터 다음 절입 전날까지 이어지고 일진이 맞다', () => {
  const months = wolunOf(4, 2026);
  const days = ilunOf(4, months[11].start, months[11].end);     // 2026 대설 ~ 2027 소한 전날
  assert.equal(`${days[0].m}/${days[0].d}`, '12/7');
  assert.equal(`${days.at(-1).y}-${days.at(-1).m}-${days.at(-1).d}`, '2027-1-4');
  for (let i = 1; i < days.length; i++) assert.equal(days[i].gz, (days[i - 1].gz + 1) % 60);
  const xmas = days.find((d) => d.m === 12 && d.d === 25);
  assert.equal(xmas.weekday, 5);                                // 2026-12-25 는 금요일
  const noon = computeSaju({ ...base, year: 2026, month: 12, day: 25, hour: 12, minute: 0 });
  assert.equal(xmas.hanja, noon.pillars[2].hanja);
  // 열두 달의 날 수를 모두 합치면 한 해(소한~다음 소한)
  const total = months.reduce((n, m) => n + ilunOf(4, m.start, m.end).length, 0);
  assert.equal(total, 365);
});

test('운과 원국의 합충, 그리고 프롬프트', () => {
  const s = computeSaju({ ...base, lmtMode: 'kr30', gender: 'F', year: 1999, month: 1, day: 11, hour: 13, minute: 30 }, Date.UTC(2026, 11, 25));
  const rel = luckRelations(s.pillars, G.ganzhiIndex(2, 6)).map((r) => `${r.where} ${r.type} ${r.text}`); // 丙午
  assert.ok(rel.includes('년주 반합 인오 반합 (화국)'), rel.join(' | '));
  assert.ok(rel.some((r) => r.startsWith('월주 원진')), rel.join(' | '));
  assert.ok(rel.some((r) => r.startsWith('시주 육합')), rel.join(' | '));
  const cur = s.daeun.list.find((d) => d.current);
  const months = wolunOf(s.dayStem, 2026);
  const day = ilunOf(s.dayStem, months[11].start, months[11].end)[18];
  const chain = { daeun: cur, seun: seunOf(s.dayStem, 2026, 1999), wolun: months[11], ilun: day };
  const p = buildLuckPrompt(s, 'wolun', chain, { tone: 'cat', nowMs: Date.UTC(2026, 11, 25) });
  assert.ok(p.includes('[지금 물어보는 운] — 월운'));
  assert.ok(p.includes('대운: 22~31세 임술 대운 (2020~2029년) 壬戌'));
  assert.ok(p.includes('세운: 2026년 병오년 (28세) 丙午'));
  assert.ok(p.includes('월운: 12월 경자월 (12/7 대설 ~ 1/4) 庚子'));
  assert.ok(!p.includes('일운:'));
  assert.ok(!p.includes('[세운]'));
  assert.ok(buildLuckPrompt(s, 'ilun', chain, {}).includes('일운: 2026년 12월 25일 금요일'));
  assert.ok(buildPrompt(s, null, {}).includes('[2026년 월운]'));
});

// ── 궁합 ──
import { matchSaju, matchAstro, signRelation, gradeOf } from '../src/core/match.js';
import { computeAstro } from '../src/core/astro.js';
import { buildMatchPrompt } from '../src/prompt.js';

/** 일주가 원하는 간지인 사람을 찾는다 (2000년 1월 1일 = 戊午일에서 날짜를 밀어서) */
function personWithDay(stem, branch, extra = {}) {
  for (let i = 0; i < 60; i++) {
    const d = new Date(Date.UTC(1990, 4, 1 + i));
    const s = computeSaju({ ...base, year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: 12, minute: 0, ...extra });
    if (s.pillars[2].stem === stem && s.pillars[2].branch === branch) return s;
  }
  throw new Error('not found');
}
const astroOf = (s) => computeAstro({ solar: s.solar, hour: 12, minute: 0, timeKnown: true, tz: 'Asia/Seoul', lat: 37.57, lon: 126.98 });

test('궁합: 일간 합 + 일지 합은 높고, 일간 충 + 일지 충은 낮다', () => {
  const gapja = personWithDay(0, 0), gichuk = personWithDay(5, 1);   // 甲子 ↔ 己丑: 갑기합, 자축합
  const good = matchSaju(gapja, gichuk);
  assert.equal(good.parts.find((p) => p.key === 'day').delta, 18);
  assert.equal(good.parts.find((p) => p.key === 'spouse').delta, 16);
  assert.equal(good.day.rel.type, '천간합');
  const gyeongo = personWithDay(6, 6);                                // 甲子 ↔ 庚午: 갑경충, 자오충
  const bad = matchSaju(gapja, gyeongo);
  assert.equal(bad.parts.find((p) => p.key === 'day').delta, -8);
  assert.equal(bad.parts.find((p) => p.key === 'spouse').delta, -14);
  assert.ok(good.score > bad.score + 30, `${good.score} vs ${bad.score}`);
  assert.equal(good.score, Math.max(8, Math.min(99, 55 + good.parts.reduce((t, p) => t + p.delta, 0))));
});

test('궁합: 누구를 먼저 놓아도 점수가 같고, 십성은 서로 뒤집힌다', () => {
  let seed = 7;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  for (let i = 0; i < 200; i++) {
    const mk = () => computeSaju({ ...base, gender: rnd(2) ? 'M' : 'F', year: 1950 + rnd(70), month: 1 + rnd(12), day: 1 + rnd(28), hour: rnd(24), minute: rnd(60) });
    const a = mk(), b = mk();
    const ab = matchSaju(a, b), ba = matchSaju(b, a);
    assert.equal(ab.score, ba.score);
    assert.equal(ab.day.godAB, ba.day.godBA);
    assert.ok(ab.score >= 8 && ab.score <= 99);
    const xa = astroOf(a), xb = astroOf(b);
    assert.equal(matchAstro(xa, xb).score, matchAstro(xb, xa).score);
  }
  assert.deepEqual([8, 39, 40, 55, 70, 85, 99].map(gradeOf), [0, 0, 1, 2, 3, 4, 4]);
});

test('궁합: 별자리 관계와 프롬프트', () => {
  assert.equal(signRelation(0, 0), 'same');
  assert.equal(signRelation(0, 4), 'element');   // 양자리–사자자리 (불)
  assert.equal(signRelation(0, 10), 'friend');   // 양자리–물병자리 (불·공기)
  assert.equal(signRelation(0, 6), 'opposite');
  assert.equal(signRelation(9, 0), 'square');
  assert.equal(signRelation(0, 1), 'other');
  const a = computeSaju({ ...base, name: '혜연', lmtMode: 'kr30', gender: 'F', year: 1999, month: 1, day: 11, hour: 13, minute: 30 });
  const b = computeSaju({ ...base, name: '민수', lmtMode: 'kr30', gender: 'M', year: 1996, month: 8, day: 20, hour: 7, minute: 10 });
  const xa = astroOf(a), xb = astroOf(b);
  const self = matchAstro(xa, xa);
  assert.equal(self.sun, 'same');
  assert.ok(self.aspects.some((x) => x.aKey === 'Sun' && x.bKey === 'Sun' && x.type === '합' && x.orb === 0));
  const m = matchSaju(a, b), ma = matchAstro(xa, xb);
  const text = buildMatchPrompt({ saju: a, astro: xa }, { saju: b, astro: xb }, m, ma, { tone: 'cat', nowMs: Date.UTC(2026, 11, 25) });
  for (const need of ['혜연', '민수', '첫 번째 사람', '두 번째 사람', '일지(배우자 자리)', `사주 ${m.score}점`, `별자리 ${ma.score}점`, '태양 별자리', '냥']) assert.ok(text.includes(need), need);
  assert.ok(!text.includes('undefined') && !text.includes('NaN'));
  console.log(`      혜연×민수 사주 ${m.score} (${m.parts.map((p) => `${p.title} ${p.delta}`).join(', ')}) / 별자리 ${ma.score}`);
});
