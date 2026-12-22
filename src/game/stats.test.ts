import test from 'node:test';
import assert from 'node:assert/strict';
import { CLASSES, WEAPONS } from './classes';
import {
  SOFT_CAP,
  computeCharacterLevel,
  computeDerivedStats,
  computeLevelUpCost,
  createBuildSnapshot,
  getBuildTag,
  getStatPreviewDeltas,
  softCapValue,
} from './stats';

test('soft cap curve scales linearly up to 15 and diminishes above 15', () => {
  assert.equal(softCapValue(10), 10);
  assert.equal(softCapValue(SOFT_CAP), 15);
  const gainBefore = softCapValue(15) - softCapValue(10);
  const gainAfter = softCapValue(20) - softCapValue(15);
  assert.ok(gainAfter < gainBefore);
});

test('derived stats grant bonus flasks at CAF 14 and 20 and cap LUC i-frames at +100ms', () => {
  const c = CLASSES.overcaffeinated;
  const w = WEAPONS.cold_brew_thermos;
  const d11 = computeDerivedStats(c.stats, w, c);
  assert.equal(d11.maxFlasks, 4);

  const d14 = computeDerivedStats({ ...c.stats, CAF: 14 }, w, c);
  assert.equal(d14.maxFlasks, 5);

  const d20 = computeDerivedStats({ ...c.stats, CAF: 20, LUC: 40 }, w, c);
  assert.equal(d20.maxFlasks, 6);
  assert.equal(d20.iframeBonusSec, 0.1);
});

test('Heavy Textbook triggers heavier roll when HFT < 8 and FOC < 7', () => {
  const c = CLASSES.all_nighter;
  const w = WEAPONS.heavy_textbook;
  const heavy = computeDerivedStats({ ...c.stats, HFT: 6, FOC: 6 }, w, c);
  assert.equal(heavy.heavyRollPenalty, true);

  const agile = computeDerivedStats({ ...c.stats, HFT: 8, FOC: 6 }, w, c);
  assert.equal(agile.heavyRollPenalty, false);
});

test('weapon scaling grades produce meaningful damage differences', () => {
  const sprinter = CLASSES.sprinter;
  const lowShp = computeDerivedStats({ ...sprinter.stats, SHP: 5 }, WEAPONS.drafting_compass, sprinter);
  const highShp = computeDerivedStats({ ...sprinter.stats, SHP: 15 }, WEAPONS.drafting_compass, sprinter);
  assert.ok(highShp.slashDamage > lowShp.slashDamage + 10);
  assert.ok(highShp.pogoDamage > highShp.slashDamage);
});

test('build tags and level-up cost return valid values', () => {
  assert.equal(getBuildTag({ WIL: 8, FOC: 8, SHP: 6, HFT: 14, CAF: 5, LUC: 5 }, WEAPONS.heavy_textbook, 12), 'Textbook Juggernaut');
  assert.equal(getBuildTag({ WIL: 5, FOC: 9, SHP: 14, HFT: 4, CAF: 5, LUC: 7 }, WEAPONS.drafting_compass, 9), 'Compass Acrobat');
  assert.equal(getBuildTag({ WIL: 6, FOC: 7, SHP: 5, HFT: 5, CAF: 15, LUC: 6 }, WEAPONS.cold_brew_thermos, 10), 'Espresso Berserker');
  assert.equal(getBuildTag({ WIL: 6, FOC: 6, SHP: 6, HFT: 6, CAF: 6, LUC: 12 }, WEAPONS.steel_ruler, 8), 'Lucid Minimalist');
  assert.ok(computeLevelUpCost(10) > computeLevelUpCost(5));
});

test('BuildSnapshot and stat preview deltas work cleanly', () => {
  const c = CLASSES.early_bird;
  const lvl = computeCharacterLevel({ ...c.stats, WIL: c.stats.WIL + 2 }, c);
  assert.equal(lvl, 7);

  const snap = createBuildSnapshot({
    classId: 'early_bird',
    weaponId: 'steel_ruler',
    stats: c.stats,
    switchesPulled: 1,
    flaskLeft: 2,
  });
  assert.equal(snap.classId, 'early_bird');
  assert.equal(snap.weaponId, 'steel_ruler');
  assert.equal(snap.level, 5);
  assert.equal(snap.switchesPulled, 1);
  assert.equal(snap.flaskLeft, 2);
  assert.ok(snap.buildTag.length > 0);

  const deltas = getStatPreviewDeltas(c.stats, 'WIL', WEAPONS.steel_ruler, c);
  assert.ok(deltas.some((d) => d.label === 'HP'));
});
