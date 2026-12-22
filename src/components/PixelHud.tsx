import React, { useState } from 'react';
import {
  STAT_INFO,
  STAT_ORDER,
  getClassDef,
  getWeaponDef,
} from '../game/classes';
import { BedborneEngine } from '../game/engine';
import { ROOM_LIST } from '../game/rooms';
import {
  MAX_STAT_LEVEL,
  SOFT_CAP,
  computeDerivedStats,
  getStatPreviewDeltas,
} from '../game/stats';
import { HudSnapshot } from '../game/types';

import { BADGE_DEFS, BadgeId, generateShareCard } from '../game/socialStats';
import { getMorningWeather } from '../game/dailySeed';
import { generateDailyDemon } from '../game/demonGen';

interface PixelHudProps {
  hud: HudSnapshot;
  engine: BedborneEngine | null;
  onOpenDailyBoard?: (focusCleared: boolean) => void;
}

export const PixelHud: React.FC<PixelHudProps> = ({ hud, engine, onOpenDailyBoard }) => {
  const [shareCopied, setShareCopied] = React.useState(false);
  const [lampTab, setLampTab] = useState<'level' | 'equip'>('level');
  if (!engine) return null;

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const ghostHpPct = Math.max(hpPct, Math.min(100, (hud.ghostHp / Math.max(1, hud.maxHp)) * 100));
  const stamPct = Math.max(0, Math.min(100, (hud.stamina / Math.max(1, hud.maxStamina)) * 100));
  const activeWeapon = getWeaponDef(hud.weaponId);
  const activeClass = getClassDef(hud.classId);

  return (
    <div className="pointer-events-none fixed inset-0 flex flex-col justify-between p-2.5 sm:p-4">
      {/* Top Perimeter Clusters */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-Left: Willpower, Focus, Cold Brew, Slumber */}
        <div className="flex flex-col gap-1.5">
          {/* Willpower (HP) */}
          <div className="flex items-center gap-2">
            <span className="pixel-text-shadow w-7 text-[10px] font-bold tracking-wider text-[#f2b8be]">
              HP
            </span>
            <div className="relative h-3.5 w-32 sm:w-44 bg-[#1a1324] border-2 border-[#7f6f99]">
              <div
                className="absolute inset-y-0 left-0 bg-[#f7d89c]/70 transition-[width] duration-150"
                style={{ width: `${ghostHpPct}%` }}
              />
              <div
                className="absolute inset-y-0 left-0 bg-[#d94d5c]"
                style={{ width: `${hpPct}%` }}
              />
              <span className="absolute inset-0 flex items-center justify-end pr-1 text-[9px] font-bold text-white pixel-text-shadow tabular-nums">
                {hud.hp}/{hud.maxHp}
              </span>
            </div>
          </div>

          {/* Focus (Stamina) */}
          <div className="flex items-center gap-2">
            <span className="pixel-text-shadow w-7 text-[10px] font-bold tracking-wider text-[#a8e8c8]">
              FP
            </span>
            <div className="relative h-2.5 w-28 sm:w-36 bg-[#1a1324] border-2 border-[#5c5478]">
              <div
                className="absolute inset-y-0 left-0 bg-[#62c997]"
                style={{ width: `${stamPct}%` }}
              />
            </div>
          </div>

          {/* Cold Brew Charges + Slumber Counter */}
          <div className="flex items-center gap-3 pt-0.5 pl-0.5">
            <div className="flex items-center gap-1" aria-label={`Cold Brew flasks: ${hud.flasks} of ${hud.maxFlasks}`}>
              {Array.from({ length: hud.maxFlasks }).map((_, idx) => (
                <svg key={idx} viewBox="0 0 12 14" className="h-5 w-4">
                  <rect x="3" y="0" width="6" height="2" fill={idx < hud.flasks ? '#e3f9ff' : '#584e6e'} />
                  <rect x="1" y="2" width="10" height="12" fill="#181220" />
                  <rect x="2" y="3" width="8" height="10" fill={idx < hud.flasks ? '#8fd8e8' : '#312942'} />
                  {idx < hud.flasks && <rect x="3" y="6" width="6" height="6" fill="#6b422d" />}
                  {idx < hud.flasks && <rect x="3" y="4" width="2" height="2" fill="#ffffff" />}
                </svg>
              ))}
              <span className="pixel-text-shadow ml-0.5 text-[10px] font-bold text-[#d4f6ff]">[E]</span>
            </div>

            <div className="flex items-center gap-1 pixel-text-shadow text-xs font-bold text-[#d2c2ff] tabular-nums">
              <svg viewBox="0 0 12 12" className="h-3.5 w-3.5">
                <rect x="4" y="1" width="4" height="10" fill="#9e88d9" />
                <rect x="1" y="4" width="10" height="4" fill="#9e88d9" />
                <rect x="3" y="3" width="6" height="6" fill="#c9b8f5" />
                <rect x="4" y="4" width="2" height="2" fill="#ffffff" />
              </svg>
              <span>{hud.slumber}</span>
            </div>

            {hud.jitterSurgeTimer > 0 && (
              <span className="pixel-text-shadow text-[10px] font-bold text-[#8fd8e8] tabular-nums">
                SURGE {hud.jitterSurgeTimer.toFixed(1)}s
              </span>
            )}
          </div>
          <div className="pixel-text-shadow pl-0.5 text-[9px] text-[#cbbfe0] tracking-wide">
            {hud.className} · Lv {hud.level} · {activeWeapon.shortName}
          </div>
        </div>

        {/* Top-Right: Morning Clock, Room Name & Utility Buttons */}
        <div className="flex flex-col items-end gap-1.5">
          <div className="flex items-center gap-2">
            <div className="pixel-text-shadow text-right">
              <div className="text-sm sm:text-base font-bold tracking-wider text-[#ffcf6e] tabular-nums leading-none">
                {hud.clockText}
              </div>
              <div className="text-[10px] text-[#cbbfe0] tracking-wide mt-0.5">
                {hud.roomName}
              </div>
            </div>
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              tabIndex={-1}
              aria-label="Toggle Mini-Map"
              onClick={(e) => {
                e.currentTarget.blur();
                engine.toggleMap();
              }}
              className={`pixel-btn cursor-pointer px-2 py-1 text-[10px] font-bold ${hud.showMap ? 'text-[#ffd978] border-[#ffd978]' : 'text-[#e8dcf7]'}`}
            >
              M
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Toggle Touch Controls"
              onClick={(e) => {
                e.currentTarget.blur();
                engine.toggleTouchControls();
              }}
              className={`pixel-btn cursor-pointer px-2 py-1 text-[10px] font-bold ${hud.showTouch ? 'text-[#8fd8e8] border-[#8fd8e8]' : 'text-[#e8dcf7]'}`}
            >
              PAD
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.muted ? 'Unmute Audio' : 'Mute Audio'}
              onClick={(e) => {
                e.currentTarget.blur();
                engine.toggleMute();
              }}
              className="pixel-btn cursor-pointer px-2 py-1 text-[10px] font-bold text-[#e8dcf7]"
            >
              {hud.muted ? 'OFF' : 'SFX'}
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause Game"
              onClick={(e) => {
                e.currentTarget.blur();
                engine.togglePause();
              }}
              className="pixel-btn cursor-pointer px-2 py-1 text-[10px] font-bold text-[#e8dcf7]"
            >
              II
            </button>
          </div>
        </div>
      </div>

      {/* Center Toast / Interact Prompt */}
      <div className="flex flex-col items-center gap-1.5 mb-auto mt-2">
        {hud.toastMessage && (
          <div className="pixel-panel px-3 py-1 text-xs font-bold tracking-wider text-[#ffdf91]">
            {hud.toastMessage}
          </div>
        )}
        {hud.sleepShadeRoom && hud.sleepShadeRoom === hud.roomId && (
          <div className="pixel-text-shadow text-[10px] tracking-wider text-[#c9b8f5]">
            Sleep Shade holds {hud.sleepShadeSlumber} Slumber
          </div>
        )}
      </div>

      {/* Compact Room-Box Mini-Map (toggle with M) */}
      {hud.showMap && hud.mode === 'playing' && (
        <div className="pointer-events-auto absolute right-3 top-20 pixel-panel p-2.5 w-[232px]">
          <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold tracking-wider text-[#d9cce8]">
            <span>BED KINGDOM</span>
            <button
              type="button"
              onClick={() => engine.toggleMap()}
              className="cursor-pointer text-[#a997c7] hover:text-white"
              aria-label="Close Mini-Map"
            >
              X
            </button>
          </div>
          <div className="relative h-[138px] w-full bg-[#14101d] border border-[#3e3352] grid grid-cols-5 grid-rows-4 gap-1.5 p-2">
            {Array.from({ length: 20 }).map((_, idx) => {
              const col = (idx % 5) - 1; // -1..3
              const row = Math.floor(idx / 5) - 1; // -1..2
              const r = ROOM_LIST.find((rm) => rm.mapX === col && rm.mapY === row);
              if (!r) return <div key={idx} />;
              const visited = hud.visitedRooms.includes(r.id);
              const isCurrent = hud.roomId === r.id;
              const bossAlive = r.boss && !hud.flags[r.boss.flagOnDefeat];
              return (
                <div
                  key={r.id}
                  title={visited ? r.name : 'Unexplored'}
                  className={`flex items-center justify-center border text-[9px] font-bold ${
                    isCurrent
                      ? 'bg-[#6b5387] border-[#ffd978] text-white'
                      : visited
                      ? 'bg-[#2f2542] border-[#8b7aa8] text-[#cbbfe0]'
                      : 'bg-[#1b1526] border-[#302740] text-[#453a59]'
                  }`}
                >
                  {visited && bossAlive ? '!' : visited && r.lamp ? 'L' : ''}
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[9px] text-[#a997c7]">
            <span>L Lamp · ! Boss</span>
            <span>
              Seals {(hud.flags.curtainSwitch ? 1 : 0) + (hud.flags.alarmSwitch ? 1 : 0)}/2
            </span>
          </div>
        </div>
      )}

      {/* Bottom Area: Interact Prompt / Boss Bar / Mobile Touch Controls */}
      <div className="flex flex-col items-center gap-2">
        {hud.interactPrompt && hud.mode === 'playing' && !hud.boss && (
          <div className="pixel-panel-warm px-3 py-1 text-[11px] font-bold tracking-wide text-[#ffe4a8]">
            {hud.interactPrompt}
          </div>
        )}

        {hud.boss && (
          <div className="w-full max-w-md px-2">
            <div className="mb-1 flex items-center justify-between text-xs font-bold pixel-text-shadow">
              <span className="text-[#f7ebd2] tracking-wide">
                {hud.boss.name}{' '}
                <span className="text-[10px] font-normal text-[#cbbfe0]">· {hud.boss.title}</span>
                {hud.boss.phase === 3 && (
                  <span className="ml-2 text-[9px] font-bold tracking-wider text-[#ff8b54]">
                    {hud.boss.weakenedCount !== undefined ? 'REM OVERDRIVE' : 'PHASE III'}
                  </span>
                )}
                {hud.boss.phase === 2 && (
                  <span className="ml-2 text-[9px] font-bold tracking-wider text-[#ff8a95]">
                    PHASE II
                  </span>
                )}
              </span>
              {hud.boss.weakenedCount !== undefined && (
                <div className="flex items-center gap-1" title="Citadel Switch Seals">
                  <span
                    className={`inline-block h-2.5 w-2.5 border ${
                      hud.flags.curtainSwitch ? 'bg-[#ffd978] border-white' : 'bg-[#2c243b] border-[#6b5d82]'
                    }`}
                  />
                  <span
                    className={`inline-block h-2.5 w-2.5 border ${
                      hud.flags.alarmSwitch ? 'bg-[#7ce0f2] border-white' : 'bg-[#2c243b] border-[#6b5d82]'
                    }`}
                  />
                </div>
              )}
            </div>
            <div className={`relative h-3.5 w-full bg-[#1a1224] border-2 ${hud.boss.phase === 3 ? 'border-[#ff6b7a]' : 'border-[#b59c6b]'}`}>
              <div
                className="absolute inset-y-0 left-0 bg-[#f7dfa3]/60 transition-[width] duration-150"
                style={{ width: `${(hud.boss.ghostHp / Math.max(1, hud.boss.maxHp)) * 100}%` }}
              />
              <div
                className={`absolute inset-y-0 left-0 ${
                  hud.boss.phase === 3
                    ? 'bg-gradient-to-r from-[#ff3850] to-[#ff9b54]'
                    : hud.boss.phase === 2
                    ? 'bg-[#e63950]'
                    : 'bg-[#c95367]'
                }`}
                style={{ width: `${(hud.boss.hp / Math.max(1, hud.boss.maxHp)) * 100}%` }}
              />
            </div>
          </div>
        )}

        {/* Toggleable Mobile Touch Controls */}
        {hud.showTouch && hud.mode === 'playing' && (
          <div className="pointer-events-auto flex w-full items-end justify-between gap-2 pb-1">
            {/* D-Pad */}
            <div className="grid grid-cols-3 gap-1">
              <div />
              <TouchBtn label="▲" action="up" engine={engine} />
              <div />
              <TouchBtn label="◀" action="left" engine={engine} />
              <TouchBtn label="▼" action="down" engine={engine} />
              <TouchBtn label="▶" action="right" engine={engine} />
            </div>
            {/* Action buttons */}
            <div className="grid grid-cols-3 gap-1">
              <TouchBtn label="BREW" action="flask" engine={engine} tone="cyan" />
              <TouchBtn label="LAMP" action="interact" engine={engine} tone="amber" />
              <TouchBtn label="ROLL" action="dash" engine={engine} />
              <TouchBtn label="SLAM" action="slam" engine={engine} />
              <TouchBtn label="SLSH" action="slash" engine={engine} tone="amber" />
              <TouchBtn label="JUMP" action="jump" engine={engine} />
            </div>
          </div>
        )}
      </div>

      {/* Study Lamp Level Up & Gear Panel (2 clean tabs) */}
      {hud.mode === 'rest' && (
        <div className="pointer-events-auto fixed inset-0 flex items-center justify-center bg-[#0d0914]/70 p-3 sm:p-4">
          <div className="pixel-panel-warm w-full max-w-md p-4">
            <div className="flex items-start justify-between border-b border-[#6b4f3a] pb-2 mb-3">
              <div>
                <h2 className="text-base font-bold tracking-wider text-[#ffd978]">STUDY LAMP</h2>
                <p className="text-[10px] text-[#e8d5bd]">
                  {hud.className} · Lv {hud.level} · {hud.buildTag}
                </p>
              </div>
              <div className="text-right tabular-nums">
                <div className="text-[9px] text-[#cbbfe0]">SLUMBER</div>
                <div className="text-sm font-bold text-[#c9b8f5]">{hud.slumber}</div>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-2 mb-3">
              <button
                type="button"
                onClick={() => setLampTab('level')}
                className={`flex-1 py-1.5 text-[11px] font-bold tracking-wider cursor-pointer border-2 ${
                  lampTab === 'level'
                    ? 'bg-[#4f3829] border-[#ffd978] text-[#ffd978]'
                    : 'bg-[#1c1522] border-[#4a3742] text-[#cbbfe0] hover:text-white'
                }`}
              >
                LEVEL UP ({hud.levelUpCost})
              </button>
              <button
                type="button"
                onClick={() => setLampTab('equip')}
                className={`flex-1 py-1.5 text-[11px] font-bold tracking-wider cursor-pointer border-2 ${
                  lampTab === 'equip'
                    ? 'bg-[#4f3829] border-[#ffd978] text-[#ffd978]'
                    : 'bg-[#1c1522] border-[#4a3742] text-[#cbbfe0] hover:text-white'
                }`}
              >
                EQUIP ({hud.unlockedWeapons.length}/10)
              </button>
            </div>

            {lampTab === 'level' ? (
              <div className="flex flex-col gap-1.5 max-h-[55vh] overflow-y-auto pr-0.5">
                {STAT_ORDER.map((sk) => {
                  const info = STAT_INFO[sk];
                  const val = hud.stats[sk];
                  const softCapped = val >= SOFT_CAP;
                  const maxed = val >= MAX_STAT_LEVEL;
                  const affordable = !maxed && hud.slumber >= hud.levelUpCost;
                  const deltas = getStatPreviewDeltas(hud.stats, sk, activeWeapon, activeClass);
                  return (
                    <div
                      key={sk}
                      className="flex items-center justify-between gap-2 bg-[#1d1522] border border-[#4a3742] px-2.5 py-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-bold">
                          <span style={{ color: info.color }}>{sk}</span>
                          <span className="text-[#f4ead8] tabular-nums">{val}</span>
                          {softCapped && (
                            <span className="text-[9px] text-[#f2a866] font-normal">SOFT CAP</span>
                          )}
                        </div>
                        <div className="text-[10px] text-[#b8a9bd] truncate">
                          {deltas.length > 0 ? (
                            <span className="text-[#78e0a8] tabular-nums">
                              {deltas.map((dl) => `${dl.label} ${dl.before}→${dl.after}`).join(' · ')}
                            </span>
                          ) : (
                            info.desc
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!affordable}
                        onClick={() => engine.upgradeStat6(sk)}
                        className={`px-2.5 py-1.5 text-[11px] font-bold tabular-nums whitespace-nowrap shrink-0 ${
                          maxed
                            ? 'bg-[#2a2233] text-[#7a6d8a] border border-[#423652]'
                            : affordable
                            ? 'pixel-btn-amber cursor-pointer'
                            : 'bg-[#2a2233] text-[#7a6d8a] border border-[#423652] cursor-not-allowed'
                        }`}
                      >
                        {maxed ? 'MAX' : `+1 (${hud.levelUpCost})`}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col gap-2 max-h-[55vh] overflow-y-auto pr-0.5">
                {hud.unlockedWeapons.map((wid) => {
                  const w = getWeaponDef(wid);
                  const wDerived = computeDerivedStats(hud.stats, w, activeClass);
                  const isEquipped = hud.weaponId === wid;
                  return (
                    <div
                      key={wid}
                      className={`flex items-center justify-between gap-2 px-2.5 py-2 border ${
                        isEquipped
                          ? 'bg-[#2e2336] border-[#ffd978]'
                          : 'bg-[#1d1522] border-[#4a3742]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#f7ebd2]">{w.name}</div>
                        <div className="flex flex-wrap gap-1.5 mt-0.5 text-[9px] text-[#cbbfe0] tabular-nums">
                          <span>ATK {wDerived.slashDamage}</span>
                          <span>Heavy {wDerived.slamDamage}</span>
                          <span>Poise {wDerived.poiseBreak}</span>
                          {wDerived.heavyRollPenalty && (
                            <span className="text-[#f2a866]">Heavy Roll</span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1 mt-1 text-[8px] font-bold text-[#e2d6f0]">
                          {(['SHP', 'HFT', 'CAF', 'LUC'] as const).map((g) => (
                            <span
                              key={g}
                              className={`px-1 py-0.5 border ${
                                w.scaling[g] === 'S' || w.scaling[g] === 'A'
                                  ? 'border-[#ffd978] text-[#ffd978] bg-[#30241c]'
                                  : 'border-[#4a3d61] text-[#b3a5c7] bg-[#181221]'
                              }`}
                            >
                              {g}:{w.scaling[g]}
                            </span>
                          ))}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isEquipped}
                        onClick={() => engine.equipWeapon(wid)}
                        className={`px-2.5 py-1.5 text-[10px] font-bold whitespace-nowrap shrink-0 ${
                          isEquipped
                            ? 'bg-[#3c2f1f] text-[#ffd978] border border-[#ffd978]'
                            : 'pixel-btn cursor-pointer text-[#f4ead8]'
                        }`}
                      >
                        {isEquipped ? 'EQUIPPED' : 'EQUIP'}
                      </button>
                    </div>
                  );
                })}
                {hud.unlockedWeapons.length < 10 && (
                  <p className="text-[10px] text-[#b8a9bd] text-center pt-1">
                    Explore high perches & catacomb alcoves across the Bed Kingdom for hidden weapons.
                  </p>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => engine.closeRestPanel()}
              className="pixel-btn mt-4 w-full cursor-pointer py-2 text-xs font-bold tracking-widest text-[#f4ead8]"
            >
              STAND UP
            </button>
          </div>
        </div>
      )}

      {/* Translucent Crimson "YOU SNOOZED" Banner */}
      {hud.mode === 'snoozed' && (
        <div className="fixed inset-0 flex flex-col items-center justify-center bg-[#1c080e]/72">
          <div className="border-y-2 border-[#d94d5c] bg-[#2e0b14]/85 w-full py-6 text-center">
            <div className="text-3xl sm:text-5xl font-bold tracking-[0.22em] text-[#e85f6d] pixel-text-shadow">
              YOU SNOOZED
            </div>
            <div className="mt-2 text-xs sm:text-sm tracking-widest text-[#ffd978] tabular-nums">
              CLOCK +10 MIN · {hud.clockText}
            </div>
            <div className="mt-1 text-[11px] tracking-wide text-[#e0cfe8]">
              {hud.className} · {hud.buildTag} · Peak Hit {hud.peakSingleHit}
            </div>
            {onOpenDailyBoard && (
              <button
                type="button"
                onClick={() => onOpenDailyBoard(false)}
                className="pointer-events-auto pixel-btn mt-3 cursor-pointer px-4 py-1.5 text-[10px] font-bold tracking-widest text-[#ffd978]"
              >
                COMPARE BUILD
              </button>
            )}
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {hud.mode === 'paused' && (
        <div className="pointer-events-auto fixed inset-0 flex items-center justify-center bg-[#0d0914]/70 p-4">
          <div className="pixel-panel w-full max-w-xs p-5 text-center">
            <h2 className="text-xl font-bold tracking-[0.2em] text-[#f7ebd2] mb-1">PAUSED</h2>
            <p className="text-[11px] text-[#cbbfe0] mb-4 tabular-nums">
              {hud.roomName} · {hud.clockText}
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => engine.togglePause()}
                className="pixel-btn-amber cursor-pointer py-2.5 text-xs font-bold tracking-widest"
              >
                RESUME
              </button>
              <button
                type="button"
                onClick={() => engine.openClassSelect()}
                className="pixel-btn cursor-pointer py-2 text-xs font-bold tracking-widest text-[#f4ead8]"
              >
                NEW BUILD
              </button>
              <button
                type="button"
                onClick={() => engine.returnToTitle()}
                className="pixel-btn cursor-pointer py-2 text-xs font-bold tracking-widest text-[#cbbfe0]"
              >
                TITLE SCREEN
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory Banner: ALARM FELLED — AWAKE */}
      {hud.mode === 'victory' && hud.victoryStats && (
        <div className="pointer-events-auto fixed inset-0 flex items-center justify-center bg-[#2b1f10]/55 p-4">
          <div className="pixel-panel-warm w-full max-w-lg p-6 text-center">
            <div className="text-xs font-bold tracking-[0.25em] text-[#ffcf6e] mb-1">
              {hud.victoryStats.buildTag.toUpperCase()} · LV {hud.victoryStats.level}
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-[0.14em] text-[#fff6e0] pixel-text-shadow">
              ALARM FELLED — AWAKE
            </h2>
            <div className="mt-1 text-xs text-[#e8d5bd]">
              {hud.victoryStats.className} · {hud.victoryStats.weaponName}
            </div>

            <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-2 text-left tabular-nums">
              <div className="bg-[#24191e] border border-[#78593f] p-2">
                <div className="text-[9px] text-[#d9bfa3]">WAKE-UP TIME</div>
                <div className="text-sm font-bold text-[#ffcf6e]">{hud.victoryStats.clockTime}</div>
              </div>
              <div className="bg-[#24191e] border border-[#78593f] p-2">
                <div className="text-[9px] text-[#d9bfa3]">SNOOZES</div>
                <div className="text-sm font-bold text-[#f2a0a8]">{hud.victoryStats.snoozes}</div>
              </div>
              <div className="bg-[#24191e] border border-[#78593f] p-2">
                <div className="text-[9px] text-[#d9bfa3]">PEAK HIT</div>
                <div className="text-sm font-bold text-[#78e0a8]">{hud.victoryStats.peakSingleHit}</div>
              </div>
              <div className="bg-[#24191e] border border-[#78593f] p-2">
                <div className="text-[9px] text-[#d9bfa3]">DMG TAKEN</div>
                <div className="text-sm font-bold text-[#f2a866]">{hud.victoryStats.totalDamageTaken}</div>
              </div>
              <div className="bg-[#24191e] border border-[#78593f] p-2">
                <div className="text-[9px] text-[#d9bfa3]">BOSSES</div>
                <div className="text-sm font-bold text-[#a8e8c8]">{hud.victoryStats.bossesDefeated}/5</div>
              </div>
              <div className="bg-[#24191e] border border-[#78593f] p-2">
                <div className="text-[9px] text-[#d9bfa3]">SLUMBER</div>
                <div className="text-sm font-bold text-[#c9b8f5]">{hud.victoryStats.totalSlumberEarned}</div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap justify-center gap-2 text-[10px] tabular-nums text-[#e8d5bd] bg-[#1f161b] border border-[#5c4333] py-1.5 px-2">
              {STAT_ORDER.map((sk) => (
                <span key={sk}>
                  <span style={{ color: STAT_INFO[sk].color }} className="font-bold">{sk}</span>{' '}
                  {hud.victoryStats!.stats[sk]}
                </span>
              ))}
            </div>

            {hud.victoryStats.percentile !== undefined && (
              <div className="mt-2 text-[11px] font-bold text-[#ffd978]">
                Faster than {hud.victoryStats.percentile}% of daily benchmark ·{' '}
                <span className="text-[#c9b8f5]">{hud.victoryStats.demonName}</span>
              </div>
            )}

            {hud.victoryStats.badges && hud.victoryStats.badges.length > 0 && (
              <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                {hud.victoryStats.badges.map((bid) => {
                  const b = BADGE_DEFS[bid as BadgeId];
                  if (!b) return null;
                  return (
                    <span
                      key={bid}
                      className="border px-2 py-0.5 text-[9px] font-bold tracking-wider bg-[#1a1324]"
                      style={{ borderColor: b.color, color: b.color }}
                      title={b.desc}
                    >
                      {b.name.toUpperCase()}
                    </span>
                  );
                })}
              </div>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
              {onOpenDailyBoard && (
                <button
                  type="button"
                  onClick={() => onOpenDailyBoard(true)}
                  className="pixel-btn flex-1 min-w-[130px] cursor-pointer py-2.5 text-xs font-bold tracking-widest text-[#ffd978]"
                >
                  COMPARE BUILD
                </button>
              )}
              <button
                type="button"
                onClick={async () => {
                  const rec = engine.getLastRunRecord() || engine.buildCurrentRunSnapshot(true);
                  const txt = generateShareCard(
                    rec,
                    generateDailyDemon(rec.seedKey),
                    getMorningWeather(rec.seedKey),
                    hud.victoryStats?.percentile
                  );
                  try {
                    await navigator.clipboard.writeText(txt);
                  } catch {
                    const ta = document.createElement('textarea');
                    ta.value = txt;
                    document.body.appendChild(ta);
                    ta.select();
                    document.execCommand('copy');
                    ta.remove();
                  }
                  setShareCopied(true);
                  window.setTimeout(() => setShareCopied(false), 1800);
                }}
                className="pixel-btn flex-1 min-w-[130px] cursor-pointer py-2.5 text-xs font-bold tracking-widest text-[#dffbff]"
              >
                {shareCopied ? 'COPIED!' : 'SHARE CARD'}
              </button>
            </div>

            <button
              type="button"
              data-start="true"
              onClick={() => engine.openClassSelect()}
              className="pixel-btn-amber mt-2.5 w-full cursor-pointer py-3 text-sm font-bold tracking-[0.18em]"
            >
              PLAY AGAIN
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

interface TouchBtnProps {
  label: string;
  action: string;
  engine: BedborneEngine;
  tone?: 'default' | 'amber' | 'cyan';
}

const TouchBtn: React.FC<TouchBtnProps> = ({ label, action, engine, tone = 'default' }) => {
  const color =
    tone === 'amber'
      ? 'bg-[#b57a31]/70 border-[#f7dfa3] text-[#fff8e0]'
      : tone === 'cyan'
      ? 'bg-[#367a8a]/70 border-[#9be7f5] text-[#e8fbff]'
      : 'bg-[#2a2138]/70 border-[#a997c7] text-[#f4ead8]';
  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={(e) => {
        e.preventDefault();
        engine.setTouchButton(action, true);
      }}
      onPointerUp={(e) => {
        e.preventDefault();
        engine.setTouchButton(action, false);
      }}
      onPointerLeave={() => engine.setTouchButton(action, false)}
      onPointerCancel={() => engine.setTouchButton(action, false)}
      className={`h-11 min-w-[44px] px-1.5 border-2 text-[10px] font-bold select-none touch-none ${color}`}
    >
      {label}
    </button>
  );
};
