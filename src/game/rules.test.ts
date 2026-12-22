import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceClockOnSnooze,
  calculateJumpPeakHeight,
  canAffordUpgrade,
  computeDerivedStats,
  countBossesDefeated,
  countSwitchesLit,
  createDefaultFlags,
  formatClockTime,
  getBossArmorMultiplier,
  getSlashHitbox,
  getUpgradeCost,
  rectsOverlap,
  resolveSlashDirection,
  sanitizeSaveData,
} from './rules';
import { BASE_CLOCK_MINUTES } from './types';

test('clock formatting starts at 6:30 AM and ticks +10 min on snooze', () => {
  assert.equal(formatClockTime(BASE_CLOCK_MINUTES), '6:30 AM');
  const next = advanceClockOnSnooze(BASE_CLOCK_MINUTES);
  assert.equal(formatClockTime(next), '6:40 AM');
  assert.equal(formatClockTime(12 * 60 + 5), '12:05 PM');
});

test('derived stats scale cleanly with upgrade levels', () => {
  const base = computeDerivedStats({ willpower: 0, focus: 0, clarity: 0, caffeine: 0 });
  assert.equal(base.maxHp, 100);
  assert.equal(base.maxFlasks, 3);

  const upgraded = computeDerivedStats({ willpower: 2, focus: 1, clarity: 2, caffeine: 2 });
  assert.equal(upgraded.maxHp, 150);
  assert.equal(upgraded.maxStamina, 120);
  assert.equal(upgraded.slashDamage, 32);
  assert.equal(upgraded.slamDamage, 64);
  assert.equal(upgraded.maxFlasks, 4);
});

test('upgrade cost and affordability checks', () => {
  const cost = getUpgradeCost('willpower', 0);
  assert.equal(cost, 35);
  assert.equal(canAffordUpgrade(34, 'willpower', { willpower: 0, focus: 0, clarity: 0, caffeine: 0 }), false);
  assert.equal(canAffordUpgrade(35, 'willpower', { willpower: 0, focus: 0, clarity: 0, caffeine: 0 }), true);
  assert.equal(canAffordUpgrade(9999, 'willpower', { willpower: 8, focus: 0, clarity: 0, caffeine: 0 }), false);
});

test('Lord Slumber armor weakens as Curtain and Alarm switches are lit', () => {
  const flags = createDefaultFlags();
  assert.equal(countSwitchesLit(flags), 0);
  const earlyMult = getBossArmorMultiplier('slumber', flags);
  flags.curtainSwitch = true;
  const oneMult = getBossArmorMultiplier('slumber', flags);
  flags.alarmSwitch = true;
  const twoMult = getBossArmorMultiplier('slumber', flags);
  assert.ok(earlyMult < oneMult && oneMult < twoMult);
  assert.equal(countSwitchesLit(flags), 2);
});

test('boss defeat counter works accurately', () => {
  const flags = createDefaultFlags();
  assert.equal(countBossesDefeated(flags), 0);
  flags.bolsterDefeated = true;
  flags.quiltDefeated = true;
  assert.equal(countBossesDefeated(flags), 2);
});

test('directional slash resolution and pogo hitbox below player', () => {
  assert.equal(resolveSlashDirection(1, false, true, false), 'down');
  assert.equal(resolveSlashDirection(1, false, true, true), 'right');
  assert.equal(resolveSlashDirection(-1, true, false, false), 'up');

  const p = { x: 100, y: 100, w: 12, h: 16 };
  const downBox = getSlashHitbox(p, 'down');
  assert.ok(downBox.y >= p.y + p.h - 2);
  assert.equal(rectsOverlap(downBox, { x: 102, y: 120, w: 10, h: 10 }), true);
});

test('save sanitization rejects invalid values safely', () => {
  const bad = {
    lastLampRoom: 'nonexistent',
    slumber: -50,
    upgrades: { willpower: 99, focus: 'oops' },
    visitedRooms: ['plump_hollows', 'bad_room'],
  };
  const safe = sanitizeSaveData(bad);
  assert.equal(safe.lastLampRoom, 'crossroads');
  assert.equal(safe.slumber, 0);
  assert.equal(safe.upgrades.willpower, 8);
  assert.equal(safe.upgrades.focus, 0);
  assert.ok(safe.visitedRooms.includes('crossroads'));
  assert.ok(safe.visitedRooms.includes('plump_hollows'));
  assert.ok(!safe.visitedRooms.includes('bad_room' as never));
  assert.deepEqual(safe.openedChests, []);
});

test('jump peak height comfortably clears maximum single-step room gaps', () => {
  const peak = calculateJumpPeakHeight(-310, 710);
  assert.ok(peak >= 65, `Expected single jump peak >= 65px, got ${peak.toFixed(1)}px`);
  const doublePeak = peak + calculateJumpPeakHeight(-285, 710);
  assert.ok(doublePeak >= 120, `Expected double jump peak >= 120px, got ${doublePeak.toFixed(1)}px`);
});

test('save sanitization keeps valid openedChests and rejects non-strings', () => {
  const safe = sanitizeSaveData({ openedChests: ['ch_crossroads', 42, 'ch_pillow', null] });
  assert.deepEqual(safe.openedChests, ['ch_crossroads', 'ch_pillow']);
});

test('13-room catacomb expansion and 5-boss defeat counter', () => {
  const allRooms = [
    'crossroads',
    'plump_hollows',
    'bolster_chamber',
    'draped_folds',
    'quilt_loom',
    'citadel_ascent',
    'summit_arena',
    'underbed_steps',
    'dust_catacombs',
    'laundry_nave',
    'alarm_belfry',
    'mattress_vault',
    'dream_reliquary',
  ];
  const safe = sanitizeSaveData({ visitedRooms: [...allRooms, 'fake_room'] });
  assert.equal(safe.visitedRooms.length, 13);
  for (const r of allRooms) {
    assert.ok(safe.visitedRooms.includes(r as never), `Missing room ${r}`);
  }

  const flags = createDefaultFlags();
  flags.bolsterDefeated = true;
  flags.quiltDefeated = true;
  flags.bellkeeperDefeated = true;
  flags.duchessDefeated = true;
  flags.slumberDefeated = true;
  assert.equal(countBossesDefeated(flags), 5);
});

