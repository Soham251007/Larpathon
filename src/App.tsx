import { useEffect, useRef, useState } from 'react';
import { ClassSelectScreen } from './components/ClassSelectScreen';
import { DailyBoardModal } from './components/DailyBoardModal';
import { PixelHud } from './components/PixelHud';
import { TitleScreen } from './components/TitleScreen';
import { BedborneEngine } from './game/engine';
import { RunRecord } from './game/socialStats';
import { HudSnapshot } from './game/types';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<BedborneEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [boardOpen, setBoardOpen] = useState(false);
  const [focusRun, setFocusRun] = useState<RunRecord | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new BedborneEngine(canvas, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    engine.start();

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startGame();
    }

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const hasSave = Boolean(hud?.hasSave);

  const openBoard = (focusCleared: boolean) => {
    const eng = engineRef.current;
    if (!eng) return;
    if (focusCleared) {
      setFocusRun(eng.getLastRunRecord() || eng.buildCurrentRunSnapshot(true));
    } else if (hud?.mode === 'snoozed') {
      setFocusRun(eng.buildCurrentRunSnapshot(false));
    } else {
      setFocusRun(null);
    }
    setBoardOpen(true);
  };

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#14111d] flex items-center justify-center">
      {/* Smooth hand-inked gothic canvas (960x540) */}
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        className="block max-h-full max-w-full w-full h-full object-contain"
      />

      {hud?.mode === 'title' && (
        <TitleScreen
          hasSave={hasSave}
          dailyWeatherTag={hud.dailyWeatherTag}
          dailyWeatherHex={hud.dailyWeatherHex}
          dailyDemonName={hud.dailyDemonName}
          dailyStreak={hud.dailyStreak}
          onOpenDailyBoard={() => openBoard(false)}
          onStart={() =>
            hasSave
              ? engineRef.current?.startGame()
              : engineRef.current?.openClassSelect()
          }
          onNewRun={() => engineRef.current?.openClassSelect()}
        />
      )}

      {hud?.mode === 'class_select' && (
        <ClassSelectScreen
          onConfirm={(classId) => engineRef.current?.startNewRunWithClass(classId)}
          onBack={() => engineRef.current?.returnToTitle()}
        />
      )}

      {hud && hud.mode !== 'title' && hud.mode !== 'class_select' && (
        <PixelHud
          hud={hud}
          engine={engineRef.current}
          onOpenDailyBoard={openBoard}
        />
      )}

      {boardOpen && hud && (
        <DailyBoardModal
          dailyMode={hud.dailyMode}
          seedKey={hud.seedKey}
          initialFocusRun={focusRun}
          onChangeSeed={(mode, customSeed) => {
            engineRef.current?.setDailySeed(mode, customSeed);
            setFocusRun(null);
          }}
          onProfileChange={() => engineRef.current?.refreshDailyProfile()}
          onClose={() => setBoardOpen(false)}
        />
      )}
    </main>
  );
}
