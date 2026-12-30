import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Pause,
  Play,
  Presentation,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { GridScene3D } from './components/GridScene3D';
import { MismatchGraph } from './components/MismatchGraph';
import { DetectionSidebar } from './components/DetectionSidebar';
import { PresentationDeck } from './components/PresentationDeck';
import { LandingScreen } from './components/LandingScreen';
import { CameraFocusPreset, PRESENTATION_STEPS } from './utils/presentationSteps';
import {
  AttackType,
  GRID,
  GridAnalysis,
  GridReading,
  MismatchPoint,
  analyse,
  fmt,
  makeReading,
} from './utils/gridLogic';

interface SimSnapshot {
  reading: GridReading;
  analysis: GridAnalysis;
  history: MismatchPoint[];
  simTime: number;
  energyKwh: number[];
}

function createInitialSnapshot(): SimSnapshot {
  const reading = makeReading('none', Math.random, GRID.DEFAULT_TARGET_ID);
  const analysis = analyse(reading);
  return {
    reading,
    analysis,
    history: [{ t: 0, delta: analysis.delta }],
    simTime: 0,
    energyKwh: [0, 0, 0, 0],
  };
}

export default function App() {
  const [showLanding, setShowLanding] = useState<boolean>(true);
  const [attack, setAttack] = useState<AttackType>('none');
  const [targetId, setTargetId] = useState<number>(GRID.DEFAULT_TARGET_ID);
  const [autoSpin, setAutoSpin] = useState<boolean>(true);
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [resetCameraSignal, setResetCameraSignal] = useState<number>(0);
  const [showSteps, setShowSteps] = useState<boolean>(false);
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [autoPlaySteps, setAutoPlaySteps] = useState<boolean>(false);
  const [focusPreset, setFocusPreset] = useState<CameraFocusPreset>('wide');
  const [focusSignal, setFocusSignal] = useState<number>(0);
  const [snap, setSnap] = useState<SimSnapshot>(() => createInitialSnapshot());

  const attackRef = useRef<AttackType>(attack);
  const targetIdRef = useRef<number>(targetId);
  const lastTsRef = useRef<number>(0);
  const simTimeRef = useRef<number>(0);
  const energyRef = useRef<number[]>([0, 0, 0, 0]);
  const historyRef = useRef<MismatchPoint[]>(snap.history);

  useEffect(() => {
    attackRef.current = attack;
  }, [attack]);

  useEffect(() => {
    targetIdRef.current = targetId;
  }, [targetId]);

  const runTick = useCallback(
    (overrideAttack?: AttackType, overrideTarget?: number) => {
      const now = performance.now();
      const prev = lastTsRef.current || now;
      const dtReal = Math.min(0.25, Math.max(0, (now - prev) / 1000));
      lastTsRef.current = now;
      const dtSim = dtReal * GRID.SIM_SPEED;
      simTimeRef.current += dtSim;

      const curAttack = overrideAttack ?? attackRef.current;
      const curTarget = overrideTarget ?? targetIdRef.current;
      const reading = makeReading(curAttack, Math.random, curTarget);
      const analysis = analyse(reading);

      const nextEnergy = energyRef.current.slice();
      analysis.billing.forEach((entry, idx) => {
        nextEnergy[idx] += ((GRID.V * entry.current) / 1000) * (dtSim / 3600);
      });
      energyRef.current = nextEnergy;

      const nextHistory = [
        ...historyRef.current,
        { t: simTimeRef.current, delta: analysis.delta },
      ].filter((pt) => pt.t >= simTimeRef.current - (GRID.WINDOW_SECONDS + 2));
      historyRef.current = nextHistory;

      setSnap({
        reading,
        analysis,
        history: nextHistory,
        simTime: simTimeRef.current,
        energyKwh: nextEnergy,
      });
    },
    [],
  );

  useEffect(() => {
    if (showLanding) return;
    lastTsRef.current = performance.now();
    const id = window.setInterval(() => runTick(), 250);
    return () => window.clearInterval(id);
  }, [runTick, showLanding]);

  const triggerAttack = (nextAttack: AttackType) => {
    attackRef.current = nextAttack;
    setAttack(nextAttack);
    runTick(nextAttack, targetIdRef.current);
  };

  const handleSelectTarget = (nextId: number) => {
    targetIdRef.current = nextId;
    setTargetId(nextId);
    if (attackRef.current !== 'none') {
      runTick(attackRef.current, nextId);
    }
  };

  const applyStep = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(PRESENTATION_STEPS.length - 1, index));
      const step = PRESENTATION_STEPS[clamped];
      setStepIndex(clamped);
      attackRef.current = step.attack;
      setAttack(step.attack);
      setFocusPreset(step.cameraFocus);
      setFocusSignal((n) => n + 1);
      setAutoSpin(step.cameraFocus === 'wide');
      runTick(step.attack, targetIdRef.current);
    },
    [runTick],
  );

  const handleEnterDemo = () => {
    setShowLanding(false);
    setShowSteps(false);
    setAutoPlaySteps(false);
    lastTsRef.current = performance.now();
  };

  const handleEnterWithSteps = () => {
    setShowLanding(false);
    setShowSteps(true);
    setAutoPlaySteps(false);
    lastTsRef.current = performance.now();
    applyStep(0);
  };

  const handleToggleSteps = () => {
    if (showSteps) {
      setShowSteps(false);
      setAutoPlaySteps(false);
      setFocusPreset('wide');
      setFocusSignal((n) => n + 1);
      return;
    }
    setShowSteps(true);
    applyStep(0);
  };

  const handleCloseSteps = useCallback(() => {
    setShowSteps(false);
    setAutoPlaySteps(false);
    setFocusPreset('wide');
    setFocusSignal((n) => n + 1);
  }, []);

  const handleSelectStep = (index: number) => {
    setAutoPlaySteps(false);
    applyStep(index);
  };

  const handlePrevStep = useCallback(() => {
    setAutoPlaySteps(false);
    applyStep(stepIndex - 1);
  }, [applyStep, stepIndex]);

  const handleNextStep = useCallback(() => {
    setAutoPlaySteps(false);
    applyStep(stepIndex + 1);
  }, [applyStep, stepIndex]);

  useEffect(() => {
    if (showLanding || !showSteps || !autoPlaySteps) return;
    const id = window.setInterval(() => {
      if (stepIndex >= PRESENTATION_STEPS.length - 1) {
        setAutoPlaySteps(false);
        return;
      }
      applyStep(stepIndex + 1);
    }, 5200);
    return () => window.clearInterval(id);
  }, [showLanding, showSteps, autoPlaySteps, stepIndex, applyStep]);

  useEffect(() => {
    if (showLanding || !showSteps) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (stepIndex < PRESENTATION_STEPS.length - 1) handleNextStep();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (stepIndex > 0) handlePrevStep();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleCloseSteps();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showLanding, showSteps, stepIndex, handleNextStep, handlePrevStep, handleCloseSteps]);

  const handleReset = () => {
    attackRef.current = 'none';
    targetIdRef.current = GRID.DEFAULT_TARGET_ID;
    lastTsRef.current = performance.now();
    simTimeRef.current = 0;
    energyRef.current = [0, 0, 0, 0];
    historyRef.current = [];
    setAttack('none');
    setTargetId(GRID.DEFAULT_TARGET_ID);
    setAutoSpin(true);
    setShowLabels(true);
    setShowSteps(false);
    setAutoPlaySteps(false);
    setStepIndex(0);
    setFocusPreset('wide');
    setResetCameraSignal((n) => n + 1);
    runTick('none', GRID.DEFAULT_TARGET_ID);
  };

  if (showLanding) {
    return <LandingScreen onEnter={handleEnterDemo} onStartSteps={handleEnterWithSteps} />;
  }

  const { reading, analysis, history, simTime, energyKwh } = snap;
  const compromised = analysis.detected ? analysis.culprit : null;
  const scanActive = showSteps && Boolean(PRESENTATION_STEPS[stepIndex]?.scanActive);

  const bannerText =
    attack === 'fakeReading' && compromised
      ? 'Fake low reading detected. Billing switched to physics backup V / R.'
      : attack === 'fakeShutdown' && compromised
        ? 'Fake shutdown command rejected. Breaker stays closed and billing uses physics backup.'
        : analysis.detected && compromised
          ? 'Physics backup engaged to keep billing accurate.'
          : 'All meters report valid values. Sum of house currents matches the feeder current within ±0.50 A.';

  return (
    <div className="min-h-screen bg-[#f3f5f1] text-[#132e34]">
      <header className="border-b border-[#cdd8d5] bg-white">
        <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-8 px-6 py-4">
          <button
            type="button"
            onClick={() => setShowLanding(true)}
            className="flex items-center gap-2.5 text-[21px] font-extrabold tracking-tight text-[#132e34] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#093f41] text-[#baf382]">
              <Zap className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <span>
              Grid<span className="text-[#0a7d74]">Guard</span>
            </span>
          </button>

          <nav
            aria-label="Primary sections"
            className="hidden items-center gap-6 text-sm font-medium text-[#4f696c] md:flex"
          >
            <button
              type="button"
              onClick={() => setShowLanding(true)}
              className="transition-colors hover:text-[#093f41] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Intro
            </button>
            <a href="#stage" className="transition-colors hover:text-[#093f41] whitespace-nowrap shrink-0">
              3D Grid
            </a>
            <a href="#controls" className="transition-colors hover:text-[#093f41] whitespace-nowrap shrink-0">
              Controls
            </a>
            <a href="#graph" className="transition-colors hover:text-[#093f41] whitespace-nowrap shrink-0">
              Mismatch Graph
            </a>
            <a href="#detection" className="transition-colors hover:text-[#093f41] whitespace-nowrap shrink-0">
              Detection
            </a>
          </nav>

          <button
            type="button"
            onClick={analysis.detected ? () => triggerAttack('none') : () => triggerAttack('fakeReading')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2a900] whitespace-nowrap shrink-0 ${
              analysis.detected
                ? 'bg-[#c9302c] text-white hover:bg-[#ad2723]'
                : 'bg-[#093f41] text-[#e8fff4] hover:bg-[#0d5255]'
            }`}
          >
            {analysis.detected ? (
              <>
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Restore Meter {compromised}</span>
              </>
            ) : (
              <>
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Simulate Attack</span>
              </>
            )}
          </button>
        </div>
      </header>

      <main id="top" className="mx-auto max-w-[1360px] px-4 py-4 sm:px-6">
        <div className="mb-3">
          <h1
            className="text-[clamp(1.45rem,2.7vw,1.95rem)] font-bold tracking-tight text-[#132e34]"
            style={{ textWrap: 'balance' }}
          >
            Physics catches the hacker on a 3D mini grid
          </h1>
          <p className="mt-0.5 max-w-3xl text-sm leading-relaxed text-[#51686a]">
            One 230 V feeder, five utility poles, and four houses. Drag the model to rotate it,
            then trigger a spoofed reading or fake shutdown to see Kirchhoff&apos;s Current Law
            isolate the lying meter.
          </p>
        </div>

        <div
          role="status"
          aria-live="polite"
          className={`mb-3.5 flex items-center gap-2.5 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors ${
            analysis.detected
              ? 'border-[#e07a7a] bg-[#fde6e6] text-[#8f1c1c]'
              : 'border-[#9bd4b0] bg-[#e6f5ec] text-[#14603a]'
          }`}
        >
          {analysis.detected ? (
            <ShieldAlert className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
          )}
          <span>
            {analysis.detected
              ? `Attack detected — Meter ${compromised} compromised. `
              : 'Grid normal — KCL holds. '}
            <span className="font-normal">{bannerText}</span>
          </span>
        </div>

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_370px]">
          <div className="grid gap-4">
            {showSteps && (
              <PresentationDeck
                currentIndex={stepIndex}
                isAutoPlaying={autoPlaySteps}
                targetId={targetId}
                onSelectStep={handleSelectStep}
                onPrev={handlePrevStep}
                onNext={handleNextStep}
                onToggleAutoPlay={() => setAutoPlaySteps((p) => !p)}
                onClose={handleCloseSteps}
              />
            )}

            <section
              id="stage"
              className="overflow-hidden rounded-2xl bg-[radial-gradient(ellipse_at_50%_40%,#2c5a63,#0e2a31_78%)] text-[#eaf7f0]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px] sm:px-5">
                <span className="font-semibold">
                  {analysis.detected
                    ? `Alert: Meter ${compromised} is reporting false data`
                    : 'Nominal: Substation and house currents match'}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleToggleSteps}
                    aria-pressed={showSteps}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-[#f2a900] whitespace-nowrap shrink-0 ${
                      showSteps
                        ? 'border-[#baf382] bg-[#baf382] text-[#093f41] hover:bg-[#a9e86d]'
                        : 'border-[#baf382]/70 bg-[#baf382]/15 text-[#dfffb8] hover:bg-[#baf382]/25'
                    }`}
                  >
                    <Presentation className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{showSteps ? 'Hide Steps' : 'Show Steps'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAutoSpin((s) => !s)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-[#eaf7f0] transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-[#f2a900] whitespace-nowrap shrink-0"
                  >
                    {autoSpin ? (
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{autoSpin ? 'Spin on' : 'Spin off'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowLabels((l) => !l)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-[#eaf7f0] transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-[#f2a900] whitespace-nowrap shrink-0"
                  >
                    {showLabels ? (
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{showLabels ? 'Labels on' : 'Labels off'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetCameraSignal((n) => n + 1)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-[#eaf7f0] transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-[#f2a900] whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reset view</span>
                  </button>
                </div>
              </div>

              <GridScene3D
                reading={reading}
                analysis={analysis}
                attack={attack}
                autoSpin={autoSpin}
                showLabels={showLabels}
                resetCameraSignal={resetCameraSignal}
                selectedTargetId={targetId}
                focusPreset={focusPreset}
                focusSignal={focusSignal}
                scanActive={scanActive}
              />

              <p className="px-4 pb-2.5 pt-2 text-center text-xs text-[#a3c7c8]">
                Drag to orbit · scroll to zoom · paired 3D bars show true physics (V/R) vs reported
                reading · click Show Steps for a guided walkthrough
              </p>

              <div className="grid grid-cols-2 gap-3 bg-[#07232a]/85 px-5 py-4 sm:grid-cols-4">
                <div>
                  <div className="text-[11px] font-semibold text-[#a3c7c8]">Feeder current</div>
                  <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#e6fff3] sm:text-xl">
                    {fmt(reading.feeder)} A
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-[#a3c7c8]">Reported sum</div>
                  <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#e6fff3] sm:text-xl">
                    {fmt(analysis.sum)} A
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-[#a3c7c8]">Mismatch Δ</div>
                  <div
                    className={`mt-1 font-mono text-lg font-semibold tabular-nums sm:text-xl ${
                      analysis.detected ? 'text-[#ff8f8f]' : 'text-[#c5f38a]'
                    }`}
                  >
                    {analysis.delta >= 0 ? '+' : ''}
                    {fmt(analysis.delta)} A
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-[#a3c7c8]">Accused meter</div>
                  <div
                    className={`mt-1 font-mono text-lg font-semibold tabular-nums sm:text-xl ${
                      analysis.detected ? 'text-[#ff8f8f]' : 'text-[#e6fff3]'
                    }`}
                  >
                    {analysis.detected ? `Meter ${compromised}` : 'None'}
                  </div>
                </div>
              </div>
            </section>

            <section
              id="controls"
              className="rounded-2xl border border-[#d8e1dd] bg-white p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold tracking-tight text-[#132e34]">
                    Attack controls
                  </h2>
                  <p className="mt-0.5 text-xs text-[#537174]">
                    Choose a target meter and inject a spoofed reading or shutdown command.
                  </p>
                </div>
                <div
                  role="group"
                  aria-label="Select target house"
                  className="inline-flex items-center gap-1 rounded-lg bg-[#eef3f1] p-1"
                >
                  {GRID.houses.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => handleSelectTarget(h.id)}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        targetId === h.id
                          ? 'bg-[#093f41] text-white'
                          : 'text-[#395559] hover:text-[#132e34]'
                      }`}
                    >
                      H{h.id}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => triggerAttack('fakeReading')}
                  className={`rounded-xl bg-[#d64545] px-4 py-3 text-[13.5px] font-bold text-white transition-colors hover:bg-[#be3838] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2a900] ${
                    attack === 'fakeReading' ? 'ring-3 ring-[#f2a900]' : ''
                  }`}
                >
                  Hack House {targetId} — Fake Reading
                </button>
                <button
                  type="button"
                  onClick={() => triggerAttack('fakeShutdown')}
                  className={`rounded-xl bg-[#d64545] px-4 py-3 text-[13.5px] font-bold text-white transition-colors hover:bg-[#be3838] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2a900] ${
                    attack === 'fakeShutdown' ? 'ring-3 ring-[#f2a900]' : ''
                  }`}
                >
                  Hack House {targetId} — Fake Shutdown
                </button>
                <button
                  type="button"
                  onClick={() => triggerAttack('none')}
                  className="rounded-xl bg-[#0a8f5b] px-4 py-3 text-[13.5px] font-bold text-white transition-colors hover:bg-[#08774b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2a900]"
                >
                  Restore Meter {targetId}
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="rounded-xl border border-[#cdd8d5] bg-[#eef3f1] px-4 py-3 text-[13.5px] font-bold text-[#132e34] transition-colors hover:bg-[#e1eae7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2a900]"
                >
                  Reset demo
                </button>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-[#537174]">
                Simulated clock runs at 60× real time. The substation feeder meter transmits over an
                isolated channel and serves as the trusted reference. Each meter adds ±0.05 A sensor
                noise.
              </p>
            </section>

            <section
              id="graph"
              className="rounded-2xl border border-[#d8e1dd] bg-white p-5"
            >
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-base font-bold tracking-tight text-[#132e34]">
                  Mismatch graph — feeder minus sum of meter reports
                </h2>
                <span className="text-xs text-[#537174]">Last 60 s simulated</span>
              </div>
              <MismatchGraph history={history} simTime={simTime} />
              <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-[#537174]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-1 w-4 rounded bg-[#0a7d74]" aria-hidden="true" />
                  Mismatch Δ (A)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-1 w-4 rounded bg-[#3cae84]" aria-hidden="true" />
                  Tolerance band ±0.50 A
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-1 w-4 rounded bg-[#d64545]" aria-hidden="true" />
                  Attack region (|Δ| &gt; 0.50 A)
                </span>
              </div>
            </section>
          </div>

          <DetectionSidebar
            reading={reading}
            analysis={analysis}
            attack={attack}
            simTime={simTime}
            energyKwh={energyKwh}
          />
        </div>
      </main>

      <footer className="px-6 py-6 text-center text-xs text-[#698280]">
        GridGuard · Educational simulation · Resistive house loads · RMS values · Feeder meter
        assumed trusted
      </footer>
    </div>
  );
}
