import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createSeededRng,
  getDayDiff,
  getMorningWeather,
  getSeedForMode,
  getSeededRoomTwist,
} from './dailySeed';
import { generateDailyDemon, isOverlapBanned } from './demonGen';
import { ROOMS } from './rooms';
import {
  computeCohortInsights,
  computePercentile,
  decodeRunCode,
  encodeRunCode,
  evaluateRunBadges,
  generateDailyCohort,
  generateShareCard,
} from './socialStats';

test('seeded PRNG and weather are deterministic per seed key', () => {
  const a = createSeededRng('2026-12-22', 'test');
  const b = createSeededRng('2026-12-22', 'test');
  assert.equal(a(), b());
  assert.equal(a(), b());
  assert.equal(getMorningWeather('2026-12-22').id, getMorningWeather('2026-12-22').id);
  assert.equal(getDayDiff('2026-12-21', '2026-12-22'), 1);
  assert.equal(getSeedForMode('custom', '  exam-01 '), 'EXAM-01');
});

test('seeded room twist preserves room platforms and adds bonus cache in West/East wings', () => {
  const twist = getSeededRoomTwist(ROOMS.plump_hollows, '2026-12-22');
  assert.ok(twist.enemies.length === ROOMS.plump_hollows.enemies.length);
  assert.ok(twist.bonusCaches.length >= 1);
});

test('Daily Demon respects telegraph, recovery, HP cap, and banned overlap guardrails', () => {
  const demon = generateDailyDemon('2026-12-22');
  assert.equal(demon.fullName, generateDailyDemon('2026-12-22').fullName);
  assert.ok(demon.hpCap >= 480 && demon.hpCap <= 620);
  for (const mv of [demon.slot1, demon.slot2, demon.slot3]) {
    assert.ok(mv.telegraphSec >= 0.65 && mv.telegraphSec <= 0.9);
    assert.ok(mv.recoverySec >= 0.75);
  }
  assert.ok(demon.bannedOverlaps.length >= 2);
  assert.equal(isOverlapBanned(demon, ['doomscroll_ring'], 'gravity_pull'), true);
  assert.equal(isOverlapBanned(demon, ['gravity_pull'], 'doomscroll_ring'), true);
  assert.equal(isOverlapBanned(demon, ['blanket_arc'], 'doomscroll_ring'), false);
});

test('cohort, percentiles, badges, BB1 run code round-trip, and share card work cleanly', () => {
  const cohort = generateDailyCohort('2026-12-22', 120);
  assert.equal(cohort.length, 120);
  const insights = computeCohortInsights(cohort);
  assert.ok(insights.avgLevel >= 1);

  const sample = cohort[0];
  const pct = computePercentile(sample, cohort, 'peak_hit');
  assert.ok(pct >= 1 && pct <= 99);

  const code = encodeRunCode(sample);
  assert.ok(code.startsWith('BB1:'));
  const decoded = decodeRunCode(code);
  assert.ok(decoded.run);
  assert.equal(decoded.run?.seedKey, sample.seedKey);
  assert.equal(decoded.run?.snapshot.weaponId, sample.snapshot.weaponId);
  assert.ok(decodeRunCode('bad_code').error);

  const badges = evaluateRunBadges({
    wakeMinutes: 420,
    clockGoalMinutes: 480,
    shockwaveHits: 0,
    deaths: 0,
    greedOrbs: 0,
    flasksSipped: 0,
    peakHit: 95,
    level: 4,
  });
  assert.equal(badges.length, 6);

  const card = generateShareCard(sample, generateDailyDemon('2026-12-22'), getMorningWeather('2026-12-22'), pct);
  assert.ok(card.includes('BEDBORNE'));
  assert.ok(card.includes(sample.snapshot.buildTag));
});
