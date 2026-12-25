import test from 'node:test';
import assert from 'node:assert/strict';
import * as Astronomy from 'astronomy-engine';
import { computeAstro, angles, eclipticLongitude, SIGNS, signOf } from '../src/core/astro.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(((a - b + 540) % 360) - 180) <= tol, `${msg}: ${a} vs ${b}`);

test('J2000 런던: 상승 양자리 24°쯤, 중천 염소자리 9°쯤', () => {
  const { asc, mc } = angles(new Date(Date.UTC(2000, 0, 1, 12)), 51.5, -0.12);
  near(mc, 279.6, 0.5, 'MC');
  near(asc, 24.0, 1.0, 'ASC');
});

test('적도에서 춘분점이 남중할 때 상승점은 게자리 0°', () => {
  // 항성시 0h 인 순간을 찾아서 확인 (RAMC=0 → MC=0°, 적도 ASC=90°)
  let t = Date.UTC(2020, 2, 20, 0);
  for (let i = 0; i < 200; i++) { const g = Astronomy.SiderealTime(new Date(t)); t -= (g > 12 ? g - 24 : g) * 3600e3 * 0.99727; }
  const { asc, mc } = angles(new Date(t), 0, 0);
  near(mc, 0, 0.01, 'MC');
  near(asc, 90, 0.01, 'ASC');
});

test('행성 황경: 달은 라이브러리의 다른 함수와, 태양은 춘분에 0°', () => {
  const d = new Date(Date.UTC(1995, 5, 15, 3, 30));
  near(eclipticLongitude('Moon', d), Astronomy.EclipticGeoMoon(d).lon, 0.02, 'Moon');
  near(eclipticLongitude('Sun', new Date(Date.UTC(2024, 2, 20, 3, 6, 24))), 0, 0.001, 'Sun');
  // 2020-12-21 목성·토성 대접근: 둘 다 물병자리 0° 부근
  const gc = new Date(Date.UTC(2020, 11, 21, 18));
  near(eclipticLongitude('Jupiter', gc), 300.5, 0.5, 'Jupiter');
  near(eclipticLongitude('Saturn', gc), 300.5, 0.5, 'Saturn');
});

test('차트: 2000-01-01 12:00 서울', () => {
  const c = computeAstro({ solar: { y: 2000, m: 1, d: 1 }, hour: 12, minute: 0, timeKnown: true, tz: 'Asia/Seoul', lat: 37.57, lon: 126.98 });
  assert.equal(SIGNS[c.sun.sign], '염소자리');
  assert.equal(SIGNS[c.moon.sign], '전갈자리');
  assert.equal(c.placements.length, 10);
  assert.equal(c.houses.length, 12);
  assert.equal(c.houses[0].sign, c.asc.sign);
  assert.equal(c.sun.house, ((c.sun.sign - c.asc.sign + 12) % 12) + 1);
  assert.ok(c.aspects.every((a) => a.orb <= 10));
  assert.equal(c.elements.reduce((a, b) => a + b), 11); // 태양2 달2 수금화목토 5 + 상승2
});

test('별자리 경계: 2024 춘분 전후로 물고기 → 양', () => {
  const a = computeAstro({ solar: { y: 2024, m: 3, d: 20 }, hour: 12, minute: 0, timeKnown: true, tz: 'Asia/Seoul', lat: 37.57, lon: 126.98 });
  const b = computeAstro({ solar: { y: 2024, m: 3, d: 20 }, hour: 12, minute: 10, timeKnown: true, tz: 'Asia/Seoul', lat: 37.57, lon: 126.98 });
  assert.equal(SIGNS[a.sun.sign], '물고기자리');
  assert.equal(SIGNS[b.sun.sign], '양자리');
  const unknown = computeAstro({ solar: { y: 2024, m: 3, d: 20 }, timeKnown: false, tz: 'Asia/Seoul' });
  assert.equal(unknown.asc, null);
  assert.equal(unknown.sun.uncertain, true);
  assert.equal(signOf(359.9), 11);
});

test('역행: 2024-04-10 수성 역행, 금성 순행', () => {
  const c = computeAstro({ solar: { y: 2024, m: 4, d: 10 }, hour: 12, minute: 0, timeKnown: true, tz: 'Asia/Seoul', lat: 37.57, lon: 126.98 });
  assert.equal(c.placements.find((p) => p.key === 'Mercury').retro, true);
  assert.equal(c.placements.find((p) => p.key === 'Venus').retro, false);
});
