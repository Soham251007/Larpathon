import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  CircleDot,
  Copy,
  Eye,
  Flame,
  RefreshCw,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  UserPlus,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  STAT_INFO,
  STAT_ORDER,
  getClassDef,
  getWeaponDef,
} from '../game/classes';
import {
  DailyMode,
  generateRandomSeedKey,
  getMorningWeather,
  getSeedForMode,
} from '../game/dailySeed';
import { DemonMoveInfo, generateDailyDemon } from '../game/demonGen';
import {
  BADGE_DEFS,
  LocalProfile,
  MetricKey,
  RunRecord,
  STREAK_PROPS,
  clearLocalSocialData,
  computeCohortInsights,
  computePercentile,
  decodeRunCode,
  encodeRunCode,
  formatMetricValue,
  generateDailyCohort,
  generateShareCard,
  getMetricValue,
  isHigherBetter,
  loadLocalProfile,
  saveLocalProfile,
} from '../game/socialStats';

interface DailyBoardModalProps {
  dailyMode: DailyMode;
  seedKey: string;
  onChangeSeed: (mode: DailyMode, customSeed?: string) => void;
  onClose: () => void;
  initialFocusRun?: RunRecord | null;
  onProfileChange?: (profile: LocalProfile) => void;
}

const METRIC_TABS: Array<{ key: MetricKey; label: string; short: string }> = [
  { key: 'fastest', label: 'Fastest Wake-Up', short: 'WAKE' },
  { key: 'peak_hit', label: 'Highest Single Hit', short: 'PEAK HIT' },
  { key: 'cleanest', label: 'Cleanest Run', short: 'CLEAN' },
  { key: 'minimalist', label: 'Minimalist Clear', short: 'LOW LV' },
  { key: 'discipline', label: 'Snooze Discipline', short: 'SNOOZE' },
];

const MoveIcon: React.FC<{ icon: DemonMoveInfo['icon'] }> = ({ icon }) => {
  const cls = 'h-3.5 w-3.5 shrink-0';
  switch (icon) {
    case 'arc':
    case 'lash':
      return <Swords className={cls} />;
    case 'lunge':
      return <Wind className={cls} />;
    case 'ring':
      return <CircleDot className={cls} />;
    case 'book':
      return <BookOpen className={cls} />;
    case 'orb':
      return <Sparkles className={cls} />;
    case 'gravity':
      return <Shield className={cls} />;
    case 'heat':
      return <Flame className={cls} />;
    case 'eye':
      return <Eye className={cls} />;
    default:
      return <Zap className={cls} />;
  }
};

export const DailyBoardModal: React.FC<DailyBoardModalProps> = ({
  dailyMode,
  seedKey,
  onChangeSeed,
  onClose,
  initialFocusRun,
  onProfileChange,
}) => {
  const [metric, setMetric] = useState<MetricKey>('fastest');
  const [profile, setProfile] = useState<LocalProfile>(() => loadLocalProfile());
  const [selectedRunId, setSelectedRunId] = useState<string | null>(
    initialFocusRun?.id ?? null
  );
  const [friendCodeInput, setFriendCodeInput] = useState('');
  const [friendError, setFriendError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'card' | 'code' | null>(null);
  const [customDraft, setCustomDraft] = useState(
    dailyMode === 'custom' ? seedKey : ''
  );
  const [showBenchmark, setShowBenchmark] = useState(true);

  const weather = useMemo(() => getMorningWeather(seedKey), [seedKey]);
  const demon = useMemo(() => generateDailyDemon(seedKey), [seedKey]);

  const cohort = useMemo(() => {
    const merged: RunRecord[] = showBenchmark ? [...generateDailyCohort(seedKey, 120)] : [];
    for (const fr of profile.friendRuns) {
      if (fr.seedKey === seedKey) merged.push({ ...fr, isFriend: true });
    }
    if (profile.showMyRuns) {
      for (const yr of profile.history) {
        if (yr.seedKey === seedKey) {
          merged.push({ ...yr, alias: profile.alias || 'Sleeper', isYou: true });
        }
      }
    }
    if (
      initialFocusRun &&
      initialFocusRun.seedKey === seedKey &&
      !merged.some((r) => r.id === initialFocusRun.id)
    ) {
      merged.push({
        ...initialFocusRun,
        alias: profile.alias || 'Sleeper',
        isYou: true,
      });
    }
    return merged;
  }, [seedKey, profile, initialFocusRun, showBenchmark]);

  const sortedRuns = useMemo(() => {
    const higher = isHigherBetter(metric);
    return [...cohort].sort((a, b) => {
      const va = getMetricValue(a, metric);
      const vb = getMetricValue(b, metric);
      return higher ? vb - va : va - vb;
    });
  }, [cohort, metric]);

  const yourLatestRun = useMemo(() => {
    if (initialFocusRun && initialFocusRun.seedKey === seedKey) return initialFocusRun;
    return sortedRuns.find((r) => r.isYou) ?? null;
  }, [initialFocusRun, seedKey, sortedRuns]);

  const selectedRun = useMemo(() => {
    if (selectedRunId) {
      const hit = sortedRuns.find((r) => r.id === selectedRunId);
      if (hit) return hit;
    }
    return yourLatestRun ?? sortedRuns[0] ?? null;
  }, [selectedRunId, sortedRuns, yourLatestRun]);

  const topRun = sortedRuns[0] ?? null;
  const insights = useMemo(() => computeCohortInsights(cohort), [cohort]);

  const graphData = useMemo(() => {
    const W = 620;
    const H = 165;
    const padX = 28;
    const padTop = 18;
    const padBot = 28;
    const plotW = W - padX * 2;
    const plotH = H - padTop - padBot;

    const vals = cohort.map((r) => getMetricValue(r, metric));
    const rawMin = Math.min(...vals, 0);
    const rawMax = Math.max(...vals, rawMin + 1);
    const higher = isHigherBetter(metric);
    const span = Math.max(1, rawMax - rawMin);

    const normX = (v: number) => {
      const frac = (v - rawMin) / span;
      return higher ? frac : 1 - frac;
    };

    const bins = 18;
    const counts = new Array(bins).fill(0);
    for (const v of vals) {
      const bi = Math.min(bins - 1, Math.max(0, Math.floor(normX(v) * bins)));
      counts[bi]++;
    }
    const maxCount = Math.max(1, ...counts);

    const curvePts = counts.map((c, i) => ({
      x: padX + ((i + 0.5) / bins) * plotW,
      y: padTop + plotH - (c / maxCount) * plotH * 0.88,
    }));

    let pathD = `M ${padX} ${padTop + plotH}`;
    if (curvePts.length > 0) {
      pathD += ` L ${curvePts[0].x} ${curvePts[0].y}`;
      for (let i = 1; i < curvePts.length; i++) {
        const prev = curvePts[i - 1];
        const curr = curvePts[i];
        const mx = (prev.x + curr.x) * 0.5;
        pathD += ` C ${mx} ${prev.y}, ${mx} ${curr.y}, ${curr.x} ${curr.y}`;
      }
      pathD += ` L ${padX + plotW} ${padTop + plotH}`;
    }
    const areaD = `${pathD} Z`;

    const dots = cohort.map((r, i) => {
      const nx = normX(getMetricValue(r, metric));
      const bi = Math.min(bins - 1, Math.max(0, Math.floor(nx * bins)));
      const binH = (counts[bi] / maxCount) * plotH * 0.84;
      const deterministicJitter = ((i * 37) % 19) / 19;
      return {
        run: r,
        x: padX + nx * plotW,
        y: padTop + plotH - 4 - deterministicJitter * Math.max(10, binH * 0.92),
      };
    });

    const leftLabel = cohort.length === 0
      ? '—'
      : higher
      ? `${Math.round(rawMin)}`
      : formatMetricValue(sortedRuns[sortedRuns.length - 1] ?? cohort[0], metric);
    const rightLabel = cohort.length === 0
      ? '—'
      : higher
      ? `${Math.round(rawMax)}`
      : formatMetricValue(sortedRuns[0] ?? cohort[0], metric);

    return { W, H, padX, padTop, padBot, plotW, plotH, pathD, areaD, dots, leftLabel, rightLabel };
  }, [cohort, metric, sortedRuns]);

  const youPercentile = yourLatestRun
    ? computePercentile(yourLatestRun, cohort, metric)
    : null;

  const updateProfile = (next: LocalProfile) => {
    setProfile(next);
    saveLocalProfile(next);
    onProfileChange?.(next);
  };

  const handleCopy = async (kind: 'card' | 'code') => {
    const targetRun = yourLatestRun ?? selectedRun;
    if (!targetRun) return;
    const text =
      kind === 'code'
        ? encodeRunCode(targetRun)
        : generateShareCard(
            targetRun,
            demon,
            weather,
            computePercentile(targetRun, cohort, metric)
          );
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopiedKey(kind);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleAddFriend = () => {
    const res = decodeRunCode(friendCodeInput);
    if (res.error || !res.run) {
      setFriendError(res.error || 'Invalid friend code.');
      return;
    }
    setFriendError(null);
    const nextFriends = [
      res.run,
      ...profile.friendRuns.filter(
        (f) => f.alias !== res.run!.alias || f.seedKey !== res.run!.seedKey
      ),
    ].slice(0, 40);
    updateProfile({ ...profile, friendRuns: nextFriends });
    setSelectedRunId(res.run.id);
    setFriendCodeInput('');
  };

  const handleClearData = () => {
    const clean = clearLocalSocialData();
    setProfile(clean);
    setSelectedRunId(null);
    onProfileChange?.(clean);
  };

  const handleRandomSeed = () => {
    const rnd = generateRandomSeedKey();
    setCustomDraft(rnd);
    onChangeSeed('custom', rnd);
  };

  const leaderboardRows = sortedRuns.slice(0, 10);
  const yourRank = yourLatestRun
    ? sortedRuns.findIndex((r) => r.id === yourLatestRun.id) + 1
    : 0;

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#0d0914]/88 p-2 sm:p-4 overflow-y-auto">
      <div className="pixel-panel-warm w-full max-w-5xl max-h-[94vh] overflow-y-auto p-3.5 sm:p-5 flex flex-col gap-3">
        {/* Top Header */}
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#6b4f3a] pb-2.5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-xl font-bold tracking-[0.14em] text-[#ffd978] pixel-text-shadow">
                DAILY RITUAL BOARD
              </h2>
              <span
                className="border px-2 py-0.5 text-[10px] font-bold tracking-wider"
                style={{
                  borderColor: weather.accentHex,
                  color: weather.accentHex,
                  backgroundColor: 'rgba(18, 13, 28, 0.85)',
                }}
              >
                {weather.shortTag}
              </span>
              <span className="border border-[#ffd978]/70 bg-[#2b1f14] px-2 py-0.5 text-[10px] font-bold text-[#ffd978] tabular-nums">
                {profile.streak} DAY STREAK
              </span>
            </div>
            <div className="text-[10px] sm:text-[11px] text-[#d8cbe8] mt-0.5">
              Seed: <span className="font-bold text-[#f7ebd2]">{seedKey}</span>
              {dailyMode === 'yesterday' && (
                <span className="ml-2 text-[#b894eb]">(Practice — does not affect streak)</span>
              )}
              <span className="ml-2 text-[#b5a6cc]">· {weather.description}</span>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close Daily Board"
            onClick={onClose}
            className="pixel-btn cursor-pointer p-1.5 text-[#f4ead8]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Seed Selector + Daily Demon Card */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
          <div className="lg:col-span-5 flex flex-col gap-2 bg-[#1a1324] border border-[#4f4266] p-2.5">
            <div className="text-[9px] font-bold tracking-widest text-[#cbbfe0]">
              SELECT RITUAL SEED
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onChangeSeed('today')}
                className={`cursor-pointer px-2.5 py-1.5 text-[10px] font-bold border ${
                  dailyMode === 'today'
                    ? 'bg-[#c88737] border-[#f7dfa3] text-[#1f1410]'
                    : 'bg-[#261c36] border-[#61507a] text-[#e8dcf7]'
                }`}
              >
                TODAY
              </button>
              <button
                type="button"
                onClick={() => onChangeSeed('yesterday')}
                className={`cursor-pointer px-2.5 py-1.5 text-[10px] font-bold border ${
                  dailyMode === 'yesterday'
                    ? 'bg-[#634899] border-[#c9b8f5] text-[#f7f2ff]'
                    : 'bg-[#261c36] border-[#61507a] text-[#e8dcf7]'
                }`}
              >
                YESTERDAY
              </button>
              <button
                type="button"
                onClick={handleRandomSeed}
                className="cursor-pointer px-2.5 py-1.5 text-[10px] font-bold border bg-[#261c36] border-[#8fd8e8] text-[#dffbff] flex items-center gap-1"
              >
                <RefreshCw className="h-3 w-3" /> RANDOM
              </button>
            </div>
            <div className="flex gap-1.5">
              <input
                type="text"
                aria-label="Custom seed"
                value={customDraft}
                onChange={(e) => setCustomDraft(e.target.value.toUpperCase())}
                placeholder="Custom seed e.g. EXAM-01"
                maxLength={16}
                className="flex-1 min-w-0 bg-[#120d1a] border border-[#4f4266] px-2 py-1 text-[11px] text-[#f4ead8] placeholder-[#827399]"
              />
              <button
                type="button"
                onClick={() =>
                  onChangeSeed('custom', getSeedForMode('custom', customDraft))
                }
                className="pixel-btn cursor-pointer px-2.5 py-1 text-[10px] font-bold text-[#ffd978]"
              >
                LOAD
              </button>
            </div>
            <div className="flex flex-wrap gap-1 pt-1 border-t border-[#322645]">
              {STREAK_PROPS.map((sp) => {
                const unlocked = profile.streak >= sp.day;
                return (
                  <span
                    key={sp.id}
                    className={`px-1.5 py-0.5 text-[9px] border ${
                      unlocked
                        ? 'border-[#ffd978] bg-[#362619] text-[#ffd978]'
                        : 'border-[#382d4a] bg-[#140e1f] text-[#7a6d8f]'
                    }`}
                  >
                    D{sp.day} {sp.label}
                  </span>
                );
              })}
            </div>
          </div>

          {/* Daily Demon Card */}
          <div
            className="lg:col-span-7 border-2 p-2.5 flex flex-col justify-between gap-2"
            style={{
              backgroundColor: 'rgba(26, 18, 36, 0.92)',
              borderColor: demon.eyeColor,
            }}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-[9px] font-bold tracking-[0.2em]" style={{ color: demon.eyeColor }}>
                  DAILY FINAL DEMON · HP {demon.hpCap}
                </div>
                <div className="text-sm sm:text-base font-bold text-[#fff4de]">
                  {demon.fullName}
                </div>
                <div className="text-[10px] text-[#cbbfe0] italic">{demon.title}</div>
              </div>
              <div className="flex items-center gap-1.5 text-[9px] text-[#e8dcf7]">
                <span
                  className="inline-block h-3 w-3 border border-white/60"
                  style={{ backgroundColor: demon.tintColor }}
                  title="Demon tint"
                />
                <span
                  className="inline-block h-3 w-3 rounded-full border border-white/60"
                  style={{ backgroundColor: demon.eyeColor }}
                  title="Eye glow"
                />
                <span className="uppercase tracking-wider text-[#d9bfa3]">
                  {demon.crownStyle} crown
                </span>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
              {[demon.slot1, demon.slot2, demon.slot3].map((mv) => (
                <div
                  key={mv.id}
                  className="bg-[#140e1f] border border-[#4a3c63] px-2 py-1.5 flex items-start gap-1.5"
                >
                  <span style={{ color: demon.eyeColor }} className="mt-0.5">
                    <MoveIcon icon={mv.icon} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold text-[#f4ead8] leading-tight truncate">
                      {mv.name}
                    </div>
                    <div className="text-[9px] text-[#b5a6cc] tabular-nums">
                      {mv.checkLabel} · {mv.telegraphSec}s warn
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Metric Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-[#4f4266] pb-2">
          {METRIC_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setMetric(tab.key)}
              className={`cursor-pointer px-3 py-1.5 text-[10px] sm:text-[11px] font-bold tracking-wider border ${
                metric === tab.key
                  ? 'bg-[#c88737] border-[#f7dfa3] text-[#1f1410]'
                  : 'bg-[#1c1528] border-[#4f4266] text-[#d8cbe8] hover:border-[#a997c7]'
              }`}
            >
              <span className="hidden sm:inline">{tab.label}</span>
              <span className="sm:hidden">{tab.short}</span>
            </button>
          ))}
        </div>

        {/* Krillion-Style Percentile Distribution SVG + Build DNA Card */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-8 bg-[#120d1c] border border-[#4f4266] p-2.5 flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
              <span className="font-bold text-[#ffd978] tracking-wide">
                {youPercentile !== null
                  ? `Higher than ${youPercentile}% of ${showBenchmark ? 'benchmark' : 'local runs'}${yourRank > 0 ? ` (Rank #${yourRank})` : ''}`
                  : cohort.length === 0
                  ? 'No local or friend runs for this seed yet'
                  : 'Distribution Curve — Finish a run to plot yourself'}
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-[#9687b0]">
                  {showBenchmark ? 'Seed benchmark (local)' : 'Local + friends only'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowBenchmark((v) => !v)}
                  className="cursor-pointer border border-[#5f4e7a] bg-[#1e162b] px-1.5 py-0.5 text-[9px] font-bold text-[#d8cbe8] hover:border-[#ffd978]"
                >
                  {showBenchmark ? 'HIDE BENCH' : 'SHOW BENCH'}
                </button>
              </div>
            </div>

            <svg
              viewBox={`0 0 ${graphData.W} ${graphData.H}`}
              className="w-full h-auto block select-none"
              role="img"
              aria-label="Daily percentile distribution graph"
            >
              <defs>
                <linearGradient id="krillArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={weather.accentHex} stopOpacity="0.46" />
                  <stop offset="100%" stopColor={weather.accentHex} stopOpacity="0.04" />
                </linearGradient>
              </defs>

              <line
                x1={graphData.padX}
                y1={graphData.padTop + graphData.plotH}
                x2={graphData.W - graphData.padX}
                y2={graphData.padTop + graphData.plotH}
                stroke="#4f4266"
                strokeWidth="1.5"
              />
              {[0.25, 0.5, 0.75].map((f) => (
                <line
                  key={f}
                  x1={graphData.padX + graphData.plotW * f}
                  y1={graphData.padTop}
                  x2={graphData.padX + graphData.plotW * f}
                  y2={graphData.padTop + graphData.plotH}
                  stroke="#281f38"
                  strokeDasharray="3 4"
                />
              ))}

              <path d={graphData.areaD} fill="url(#krillArea)" />
              <path
                d={graphData.pathD}
                fill="none"
                stroke={weather.accentHex}
                strokeWidth="2"
              />

              {graphData.dots.map((d) => {
                const isSel = selectedRun?.id === d.run.id;
                const fill = d.run.isYou
                  ? '#ffd978'
                  : d.run.isFriend
                  ? '#7be0f5'
                  : '#9b8bb8';
                const r = d.run.isYou ? 6 : d.run.isFriend ? 5 : isSel ? 5 : 2.8;
                return (
                  <g
                    key={d.run.id}
                    className="cursor-pointer"
                    onMouseEnter={() => setSelectedRunId(d.run.id)}
                    onClick={() => setSelectedRunId(d.run.id)}
                  >
                    {(d.run.isYou || d.run.isFriend || isSel) && (
                      <circle cx={d.x} cy={d.y} r={r + 4} fill={fill} fillOpacity="0.28" />
                    )}
                    <circle
                      cx={d.x}
                      cy={d.y}
                      r={r}
                      fill={fill}
                      stroke="#0c0814"
                      strokeWidth={d.run.isYou || d.run.isFriend ? 1.8 : 0.8}
                    />
                    {d.run.isYou && (
                      <text
                        x={d.x}
                        y={Math.max(11, d.y - 10)}
                        textAnchor="middle"
                        fill="#ffd978"
                        fontSize="10"
                        fontWeight="bold"
                      >
                        YOU
                      </text>
                    )}
                    {d.run.isFriend && !d.run.isYou && (
                      <text
                        x={d.x}
                        y={Math.max(11, d.y - 9)}
                        textAnchor="middle"
                        fill="#7be0f5"
                        fontSize="8.5"
                        fontWeight="bold"
                      >
                        {d.run.alias.slice(0, 8)}
                      </text>
                    )}
                  </g>
                );
              })}

              <text x={graphData.padX} y={graphData.H - 8} fill="#9c8db5" fontSize="10">
                {graphData.leftLabel}
              </text>
              <text x={graphData.W / 2} y={graphData.H - 8} textAnchor="middle" fill="#b5a6cc" fontSize="9.5">
                ← LOWER · BETTER →
              </text>
              <text x={graphData.W - graphData.padX} y={graphData.H - 8} textAnchor="end" fill="#ffd978" fontSize="10" fontWeight="bold">
                {graphData.rightLabel}
              </text>
            </svg>

            <div className="bg-[#1a1326] border-t border-[#3b2f4d] px-2.5 py-1.5 text-[10px] text-[#e0d3f2] flex flex-wrap gap-x-3 gap-y-0.5 tabular-nums">
              {cohort.length > 0 ? (
                <>
                  <span>{showBenchmark ? 'Benchmark' : 'Local'} top: <strong className="text-[#ffd978]">{insights.topWeaponPct}% {insights.topWeaponName}</strong></span>
                  <span><strong className="text-[#80e5a8]">{insights.switchesPct}%</strong> pulled Curtains/Alarm</span>
                  <span>Avg <strong className="text-[#c9b8f5]">Lv {insights.avgLevel}</strong></span>
                  <span>{cohort.length} runs plotted</span>
                </>
              ) : (
                <span>Finish this seed or paste a Friend Code (BB1:...) to populate this board.</span>
              )}
            </div>
          </div>

          <div className="lg:col-span-4 flex flex-col gap-2">
            {selectedRun && (
              <BuildDnaCard
                title={
                  selectedRun.isYou
                    ? 'YOUR BUILD DNA'
                    : selectedRun.isFriend
                    ? 'FRIEND BUILD DNA'
                    : 'INSPECTED BUILD'
                }
                run={selectedRun}
                metric={metric}
                accent={
                  selectedRun.isYou
                    ? '#ffd978'
                    : selectedRun.isFriend
                    ? '#7be0f5'
                    : '#c9b8f5'
                }
              />
            )}
            {topRun && topRun.id !== selectedRun?.id && (
              <div className="bg-[#1b1422] border border-[#d4a359]/70 px-2.5 py-2 text-[10px]">
                <div className="text-[9px] font-bold tracking-widest text-[#ffd978]">
                  #1 {METRIC_TABS.find((t) => t.key === metric)?.short}
                </div>
                <div className="flex items-center justify-between gap-2 mt-0.5">
                  <span className="font-bold text-[#fff4de] truncate">{topRun.alias}</span>
                  <span className="text-[#ffd978] tabular-nums font-bold">
                    {formatMetricValue(topRun, metric)}
                  </span>
                </div>
                <div className="text-[#cbbfe0] truncate">
                  {topRun.snapshot.buildTag} · {getWeaponDef(topRun.snapshot.weaponId).shortName}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Opt-In Profile + Friend Code + Share Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 bg-[#1a1324] border border-[#4f4266] p-2.5">
          <div className="lg:col-span-5 flex flex-col gap-1.5">
            <label className="flex items-center gap-2 text-[10px] text-[#e8dcf7] cursor-pointer">
              <input
                type="checkbox"
                checked={profile.showMyRuns}
                onChange={(e) =>
                  updateProfile({ ...profile, showMyRuns: e.target.checked })
                }
                className="accent-[#ffd978]"
              />
              Show my runs on local board
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                aria-label="Display name"
                value={profile.alias}
                onChange={(e) =>
                  updateProfile({ ...profile, alias: e.target.value.slice(0, 18) })
                }
                placeholder="Display name"
                maxLength={18}
                className="flex-1 min-w-0 bg-[#120d1a] border border-[#4f4266] px-2 py-1 text-[11px] text-[#f4ead8]"
              />
              <button
                type="button"
                onClick={handleClearData}
                title="Clear My Data"
                className="cursor-pointer border border-[#8f4959] bg-[#2a141c] px-2 py-1 text-[10px] text-[#f5b0bd] flex items-center gap-1"
              >
                <Trash2 className="h-3 w-3" /> Clear
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col gap-1.5">
            <div className="flex flex-wrap gap-1.5">
              <input
                type="text"
                aria-label="Friend run code"
                value={friendCodeInput}
                onChange={(e) => {
                  setFriendCodeInput(e.target.value);
                  if (friendError) setFriendError(null);
                }}
                placeholder="Paste Friend Code (BB1:...)"
                className="flex-1 min-w-[160px] bg-[#120d1a] border border-[#4f4266] px-2 py-1 text-[11px] text-[#f4ead8] placeholder-[#827399]"
              />
              <button
                type="button"
                onClick={handleAddFriend}
                className="pixel-btn cursor-pointer px-2.5 py-1 text-[10px] font-bold text-[#dffbff] flex items-center gap-1"
              >
                <UserPlus className="h-3 w-3" /> ADD
              </button>
              <button
                type="button"
                onClick={() => handleCopy('code')}
                className="pixel-btn cursor-pointer px-2.5 py-1 text-[10px] font-bold text-[#ffd978] flex items-center gap-1"
              >
                {copiedKey === 'code' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copiedKey === 'code' ? 'Copied!' : 'Run Code'}
              </button>
              <button
                type="button"
                onClick={() => handleCopy('card')}
                className="pixel-btn-amber cursor-pointer px-2.5 py-1 text-[10px] font-bold flex items-center gap-1"
              >
                {copiedKey === 'card' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copiedKey === 'card' ? 'Copied!' : 'Share Card'}
              </button>
            </div>
            {friendError && (
              <div className="text-[10px] text-[#ff8da1]">{friendError}</div>
            )}
          </div>
        </div>

        {/* Compact Top-10 Leaderboard Table */}
        <div className="bg-[#120d1c] border border-[#4f4266] overflow-x-auto">
          <table className="w-full text-left text-[10px] sm:text-[11px] tabular-nums">
            <thead className="bg-[#1e162b] text-[#b5a6cc] text-[9px] uppercase tracking-wider">
              <tr>
                <th className="px-2 py-1.5">#</th>
                <th className="px-2 py-1.5">Sleeper</th>
                <th className="px-2 py-1.5">BuildTag</th>
                <th className="px-2 py-1.5 hidden sm:table-cell">Weapon</th>
                <th className="px-2 py-1.5 text-right">Result</th>
                <th className="px-2 py-1.5 hidden md:table-cell">Badges</th>
              </tr>
            </thead>
            <tbody>
              {leaderboardRows.map((r, i) => {
                const isSel = selectedRun?.id === r.id;
                return (
                  <tr
                    key={r.id}
                    onClick={() => setSelectedRunId(r.id)}
                    className={`cursor-pointer border-t border-[#2a203b] ${
                      isSel
                        ? 'bg-[#332645]'
                        : r.isYou
                        ? 'bg-[#2c2216]'
                        : r.isFriend
                        ? 'bg-[#172833]'
                        : 'hover:bg-[#1d1629]'
                    }`}
                  >
                    <td className="px-2 py-1.5 font-bold text-[#ffd978]">{i + 1}</td>
                    <td className="px-2 py-1.5 font-bold text-[#f7ebd2] whitespace-nowrap">
                      {r.alias}
                      {r.isYou && <span className="ml-1 text-[9px] text-[#ffd978]">(YOU)</span>}
                      {r.isFriend && <span className="ml-1 text-[9px] text-[#7be0f5]">(FRIEND)</span>}
                      {r.isSimulated && !r.isYou && !r.isFriend && (
                        <span className="ml-1.5 border border-[#4f4266] px-1 py-px text-[8px] font-normal text-[#9b8bb8]">
                          BENCH
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-1.5 text-[#d8cbe8] truncate max-w-[140px]">
                      {r.snapshot.buildTag}
                    </td>
                    <td className="px-2 py-1.5 text-[#b5a6cc] hidden sm:table-cell">
                      {getWeaponDef(r.snapshot.weaponId).shortName}
                    </td>
                    <td className="px-2 py-1.5 text-right font-bold text-[#ffd978] whitespace-nowrap">
                      {formatMetricValue(r, metric)}
                    </td>
                    <td className="px-2 py-1.5 hidden md:table-cell">
                      <div className="flex flex-wrap gap-1">
                        {r.badges.slice(0, 3).map((b) => (
                          <span
                            key={b}
                            className="border px-1 py-0.5 text-[8px] font-bold"
                            style={{
                              borderColor: BADGE_DEFS[b].color,
                              color: BADGE_DEFS[b].color,
                            }}
                          >
                            {BADGE_DEFS[b].short}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {leaderboardRows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-4 text-center text-[#9d8db8]">
                    No runs recorded for {seedKey} yet. Clear the run or paste a Friend Code above.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const BuildDnaCard: React.FC<{
  title: string;
  run: RunRecord;
  metric: MetricKey;
  accent: string;
}> = ({ title, run, metric, accent }) => {
  const cls = getClassDef(run.snapshot.classId);
  const wpn = getWeaponDef(run.snapshot.weaponId);
  return (
    <div
      className="bg-[#181224] border-2 p-2.5 flex flex-col gap-1.5 flex-1"
      style={{ borderColor: accent }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[9px] font-bold tracking-[0.18em]" style={{ color: accent }}>
          {title}
        </span>
        <span className="text-[10px] font-bold tabular-nums text-[#f7ebd2]">
          {formatMetricValue(run, metric)}
        </span>
      </div>
      <div>
        <div className="text-xs font-bold text-[#fff4de] truncate">{run.alias}</div>
        <div className="text-[10px] text-[#cbbfe0] truncate">
          {cls.name} · {wpn.shortName} · Lv {run.snapshot.level}
        </div>
        <div className="text-[10px] font-bold" style={{ color: accent }}>
          &ldquo;{run.snapshot.buildTag}&rdquo;
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-2 gap-y-1 pt-1 border-t border-[#322742]">
        {STAT_ORDER.map((sk) => {
          const val = run.snapshot.stats[sk];
          return (
            <div key={sk} className="flex items-center gap-1 text-[9px] tabular-nums">
              <span className="w-5 font-bold" style={{ color: STAT_INFO[sk].color }}>
                {sk}
              </span>
              <div className="flex-1 h-1.5 bg-[#0e0a16] border border-[#322742]">
                <div
                  className="h-full"
                  style={{
                    width: `${Math.min(100, (val / 20) * 100)}%`,
                    backgroundColor: STAT_INFO[sk].color,
                  }}
                />
              </div>
              <span className="w-3.5 text-right text-[#f4ead8]">{val}</span>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap justify-between text-[9px] text-[#b5a6cc] tabular-nums pt-1 border-t border-[#322742]">
        <span>Switches: {run.snapshot.switchesPulled}/2</span>
        <span>Flasks left: {run.snapshot.flaskLeft}</span>
        <span>DMG: {run.damageTaken}</span>
      </div>

      {run.badges.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {run.badges.map((b) => (
            <span
              key={b}
              className="border px-1 py-0.5 text-[8px] font-bold"
              style={{
                borderColor: BADGE_DEFS[b].color,
                color: BADGE_DEFS[b].color,
              }}
              title={BADGE_DEFS[b].desc}
            >
              {BADGE_DEFS[b].short}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
