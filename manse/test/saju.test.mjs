import test from 'node:test';
import assert from 'node:assert/strict';
import lunarJs from 'lunar-javascript';
import { computeSaju, solarTermsOfYear, lunarToSolar, solarToLunar } from '../src/core/saju.js';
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
  assert.equal(s.wolun[0].hanja, '庚寅'); // 丙년 인월 = 庚寅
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
