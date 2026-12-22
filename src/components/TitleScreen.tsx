import React from 'react';
import { Calendar, Flame } from 'lucide-react';

interface TitleScreenProps {
  onStart: () => void;
  hasSave: boolean;
  onNewRun: () => void;
  onOpenDailyBoard: () => void;
  dailyWeatherTag: string;
  dailyWeatherHex: string;
  dailyDemonName: string;
  dailyStreak: number;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onStart,
  hasSave,
  onNewRun,
  onOpenDailyBoard,
  dailyWeatherTag,
  dailyWeatherHex,
  dailyDemonName,
  dailyStreak,
}) => {
  return (
    <div className="pointer-events-none fixed inset-0 flex flex-col items-center justify-between px-6 pt-8 pb-6 bg-gradient-to-b from-[#110c1c]/82 via-[#110c1c]/28 to-transparent">
      {/* Upper negative-space title lockup */}
      <div className="mt-2 flex flex-col items-center gap-2.5 text-center">
        <svg
          viewBox="0 0 360 76"
          className="w-[300px] sm:w-[440px] drop-shadow-[0_4px_0_rgba(12,8,20,0.95)]"
          aria-label="BEDBORNE"
          role="img"
        >
          <path d="M180 6 L186 12 L180 18 L174 12 Z" fill="#f7cf73" />
          <rect x="64" y="11" width="96" height="2" fill="#8f7ca8" />
          <rect x="200" y="11" width="96" height="2" fill="#8f7ca8" />
          <text
            x="180"
            y="56"
            textAnchor="middle"
            fill="#f7ebd2"
            stroke="#1a1226"
            strokeWidth="8"
            paintOrder="stroke fill"
            style={{
              fontFamily: 'ui-monospace, "Cascadia Mono", Consolas, monospace',
              fontSize: '46px',
              fontWeight: 900,
              letterSpacing: '0.14em',
            }}
          >
            BEDBORNE
          </text>
          <rect x="86" y="64" width="188" height="3" fill="#d9a44c" />
        </svg>

        {/* Compact Daily Weather & Streak indicator */}
        <div className="flex flex-wrap items-center justify-center gap-2 text-[10px] font-bold tracking-wider">
          <span
            className="border px-2 py-0.5 bg-[#140e1f]/80"
            style={{ borderColor: dailyWeatherHex, color: dailyWeatherHex }}
          >
            {dailyWeatherTag}
          </span>
          <span className="border border-[#7f6f99]/70 px-2 py-0.5 bg-[#140e1f]/80 text-[#e8dcf7]">
            {dailyDemonName}
          </span>
          {dailyStreak > 0 && (
            <span className="border border-[#ffd978]/80 px-2 py-0.5 bg-[#291d12]/85 text-[#ffd978] flex items-center gap-1 tabular-nums">
              <Flame className="h-3 w-3" /> {dailyStreak}D
            </span>
          )}
        </div>

        <p className="pixel-text-shadow max-w-md text-xs sm:text-sm tracking-wide text-[#f2eafc] bg-[#140e1f]/55 px-3 py-1">
          Climb the endless bed. Defeat sleep inertia before morning class.
        </p>

        <div className="pointer-events-auto mt-2 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="pixel-btn-amber cursor-pointer px-8 py-3 text-sm sm:text-base font-bold tracking-[0.18em] whitespace-nowrap"
          >
            {hasSave ? 'CONTINUE' : 'WAKE UP'}
          </button>
          {hasSave && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onNewRun();
              }}
              className="pixel-btn cursor-pointer px-5 py-3 text-xs sm:text-sm font-bold tracking-widest text-[#e8dcf7] whitespace-nowrap"
            >
              NEW RUN
            </button>
          )}
          <button
            type="button"
            data-daily-board="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenDailyBoard();
            }}
            className="pixel-btn cursor-pointer px-4 py-3 text-xs sm:text-sm font-bold tracking-widest text-[#ffd978] whitespace-nowrap flex items-center gap-1.5"
          >
            <Calendar className="h-3.5 w-3.5" /> DAILY BOARD
          </button>
        </div>
      </div>

      {/* Flat borderless bottom control hint */}
      <div className="pixel-text-shadow text-[9px] sm:text-[10px] tracking-wide text-[#efe6fa] text-center bg-[#140e1f]/72 px-3 py-1 whitespace-nowrap">
        A/D Move · Space Jump (x2 &amp; Wall) · Down+Jump Drop · Shift Roll · J/Click Slash · K Slam · E Brew · F Interact · M Map
      </div>
    </div>
  );
};
