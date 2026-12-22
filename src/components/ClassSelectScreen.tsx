import React, { useEffect, useRef, useState } from 'react';
import {
  CLASS_LIST,
  ClassDef,
  ClassId,
  STAT_INFO,
  STAT_ORDER,
  getWeaponDef,
} from '../game/classes';
import { computeDerivedStats, getBuildTag } from '../game/stats';
import { drawDetailedPlayer } from '../game/art/entityArt';
import { drawPaintedWeaponGlyph } from '../game/art/painterlyRenderer';
import { PlayerState } from '../game/types';

interface ClassSelectScreenProps {
  onConfirm: (classId: ClassId) => void;
  onBack: () => void;
}

const ClassPreviewCanvas: React.FC<{ classDef: ClassDef; selected: boolean }> = ({
  classDef,
  selected,
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = true;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Warm halo glow pedestal
    const g = ctx.createRadialGradient(48, 52, 4, 48, 52, 40);
    g.addColorStop(0, selected ? 'rgba(255, 217, 120, 0.34)' : 'rgba(168, 148, 224, 0.16)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 96, 96);

    // Minimal preview PlayerState centered in world units scaled cleanly up
    const previewPlayer: PlayerState = {
      x: 11,
      y: 12,
      w: 14,
      h: 22,
      vx: 0,
      vy: 0,
      facing: 1,
      hp: 100,
      maxHp: 100,
      invuln: 0,
      hitFlash: 0,
      koTimer: 0,
      squashX: 1,
      squashY: 1,
      stamina: 100,
      ghostHp: 100,
      flasks: classDef.startingFlasks,
      grounded: true,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      dashTimer: 0,
      dashCooldown: 0,
      airDashAvailable: false,
      doubleJumpAvailable: false,
      wallSlideDir: 0,
      wallJumpLock: 0,
      dropThroughTimer: 0,
      scarfPoints: [],
      slashTimer: 0,
      slashCooldown: 0,
      slashDir: 'right',
      slashHitIds: new Set(),
      slamPhase: 'none',
      slamTimer: 0,
      slamCooldown: 0,
      slamHitIds: new Set(),
      sipTimer: 0,
      jitterSurgeTimer: 0,
      doomscrollBlurTimer: 0,
      staminaRegenDelay: 0,
      runCycle: 0,
      idleTime: 0,
      pillowBounceAnim: 0,
      inMemoryFoam: false,
      inWarmPatch: false,
      jumpHeldPrev: false,
      downHeld: false,
      upHeld: false,
    };

    const wDef = getWeaponDef(classDef.starterWeapon);
    ctx.save();
    ctx.scale(2.15, 2.15);
    drawDetailedPlayer(
      ctx,
      previewPlayer,
      0.8,
      classDef,
      wDef,
      () => {},
      (wctx, wid, wx, wy, wf, sc) => drawPaintedWeaponGlyph(wctx, wid, wx, wy, wf, sc)
    );
    ctx.restore();
  }, [classDef, selected]);

  return (
    <canvas
      ref={ref}
      width={96}
      height={96}
      className="h-16 w-16 shrink-0"
      aria-hidden="true"
    />
  );
};

export const ClassSelectScreen: React.FC<ClassSelectScreenProps> = ({ onConfirm, onBack }) => {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const selectedClass = CLASS_LIST[selectedIdx];
  const selectedWeapon = getWeaponDef(selectedClass.starterWeapon);
  const derived = computeDerivedStats(selectedClass.stats, selectedWeapon, selectedClass);
  const buildTag = getBuildTag(selectedClass.stats, selectedWeapon, selectedClass.startingLevel);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'ArrowRight' || e.code === 'KeyD' || e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        setSelectedIdx((i) => (i + 1) % CLASS_LIST.length);
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        setSelectedIdx((i) => (i - 1 + CLASS_LIST.length) % CLASS_LIST.length);
      } else if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onConfirm(CLASS_LIST[selectedIdx].id);
      } else if (e.code === 'Escape') {
        e.preventDefault();
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedIdx, onConfirm, onBack]);

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#100b1a]/88 p-3 sm:p-6 overflow-y-auto">
      <div className="pixel-panel-warm w-full max-w-4xl p-4 sm:p-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#6b4f3a] pb-3 mb-4">
          <div>
            <h1 className="text-lg sm:text-xl font-bold tracking-[0.16em] text-[#ffd978] pixel-text-shadow">
              CHOOSE YOUR SLEEPER
            </h1>
            <p className="text-[11px] text-[#e0cfe8] mt-0.5">
              Select a starting build · Arrow keys + Enter or tap any card
            </p>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="pixel-btn cursor-pointer px-3 py-1.5 text-[11px] font-bold text-[#e8dcf7]"
          >
            BACK
          </button>
        </div>

        {/* 5 Class Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {CLASS_LIST.map((cls, idx) => {
            const active = idx === selectedIdx;
            const w = getWeaponDef(cls.starterWeapon);
            return (
              <button
                key={cls.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedIdx(idx)}
                className={`cursor-pointer text-left p-2.5 border-2 transition-colors flex flex-col gap-2 ${
                  active
                    ? 'bg-[#33243b] border-[#ffd978] shadow-[0_3px_0_rgba(10,7,16,0.85)]'
                    : 'bg-[#1c1526] border-[#4f4266] hover:border-[#9e88bd]'
                }`}
              >
                <div className="flex items-center gap-2 lg:flex-col lg:items-center lg:text-center">
                  <ClassPreviewCanvas classDef={cls} selected={active} />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#f7ebd2] leading-tight">
                      {cls.name}
                    </div>
                    <div className="text-[10px] text-[#cbbfe0] tabular-nums mt-0.5">
                      Lv {cls.startingLevel} · {cls.startingFlasks} Flasks
                    </div>
                  </div>
                </div>

                {/* Compact 6-stat mini bars */}
                <div className="flex flex-col gap-1 pt-1 border-t border-[#3b2f4d]">
                  {STAT_ORDER.map((sk) => {
                    const val = cls.stats[sk];
                    const pct = Math.min(100, (val / 14) * 100);
                    return (
                      <div key={sk} className="flex items-center gap-1.5 text-[9px] tabular-nums">
                        <span className="w-6 font-bold text-[#d4c8e3]">{sk}</span>
                        <div className="flex-1 h-1.5 bg-[#120d1a] border border-[#322742]">
                          <div
                            className="h-full"
                            style={{ width: `${pct}%`, backgroundColor: STAT_INFO[sk].color }}
                          />
                        </div>
                        <span className="w-4 text-right text-[#f4ead8]">{val}</span>
                      </div>
                    );
                  })}
                </div>

                {/* Starter Weapon & Scaling badges */}
                <div className="mt-auto pt-1.5 border-t border-[#3b2f4d]">
                  <div className="text-[10px] font-bold text-[#ffd978] truncate">{w.shortName}</div>
                  <div className="flex flex-wrap gap-1 mt-1 text-[8px] font-bold text-[#d8cfe8]">
                    {(['SHP', 'HFT', 'CAF', 'LUC'] as const).map((g) =>
                      w.scaling[g] !== '-' ? (
                        <span key={g} className="bg-[#271e36] border border-[#5a4b73] px-1 py-0.5">
                          {g}:{w.scaling[g]}
                        </span>
                      ) : null
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Class Detail Footer & Start CTA */}
        <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-[#6b4f3a] pt-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold text-[#ffd978]">{selectedClass.perkName}</span>
              <span aria-hidden="true" className="text-[#8f7da8]">·</span>
              <span className="text-[#e8dcf7]">{selectedClass.perkDesc}</span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-[10px] text-[#cbbfe0] tabular-nums">
              <span>Archetype: <strong className="text-[#f7ebd2]">{buildTag}</strong></span>
              <span>HP {derived.maxHp}</span>
              <span>FP {derived.maxStamina}</span>
              <span>ATK {derived.slashDamage}</span>
              <span>Poise {derived.poiseBreak}</span>
              <span>Brew +{derived.flaskHeal}</span>
            </div>
          </div>

          <button
            type="button"
            data-start="true"
            onClick={() => onConfirm(selectedClass.id)}
            className="pixel-btn-amber cursor-pointer px-7 py-2.5 text-xs sm:text-sm font-bold tracking-[0.16em] whitespace-nowrap shrink-0"
          >
            BEGIN AS {selectedClass.name.toUpperCase()}
          </button>
        </div>
      </div>
    </div>
  );
};
