import { ChevronLeft, ChevronRight, Pause, Play, Presentation, X } from 'lucide-react';
import { PRESENTATION_STEPS, PresentationStep } from '../utils/presentationSteps';

interface PresentationDeckProps {
  currentIndex: number;
  isAutoPlaying: boolean;
  targetId: number;
  onSelectStep: (index: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleAutoPlay: () => void;
  onClose: () => void;
}

export function PresentationDeck({
  currentIndex,
  isAutoPlaying,
  targetId,
  onSelectStep,
  onPrev,
  onNext,
  onToggleAutoPlay,
  onClose,
}: PresentationDeckProps) {
  const step: PresentationStep = PRESENTATION_STEPS[currentIndex] ?? PRESENTATION_STEPS[0];
  const isFirst = currentIndex === 0;
  const isLast = currentIndex === PRESENTATION_STEPS.length - 1;

  const replaceTarget = (text: string) =>
    text.replace(/Meter 3/g, `Meter ${targetId}`).replace(/House 3/g, `House ${targetId}`);

  return (
    <section
      aria-label="Guided presentation steps"
      className="gg-animate-in rounded-2xl border border-[#0a7d74]/35 bg-[#f2faf8] px-4 py-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#093f41] text-[#baf382]">
            <Presentation className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#0a7d74]">
            Presentation Guide · Step {currentIndex + 1} of {PRESENTATION_STEPS.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onPrev}
            disabled={isFirst}
            aria-label="Previous step"
            className="inline-flex items-center gap-1 rounded-lg border border-[#c3d6d2] bg-white px-2.5 py-1 text-xs font-bold text-[#132e34] transition-colors hover:bg-[#e8f2f0] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Prev</span>
          </button>
          <button
            type="button"
            onClick={isLast ? onClose : onNext}
            className="inline-flex items-center gap-1 rounded-lg bg-[#093f41] px-2.5 py-1 text-xs font-bold text-[#eafff4] transition-colors hover:bg-[#0d5457] whitespace-nowrap shrink-0"
          >
            <span>{isLast ? 'Finish guide' : 'Next step'}</span>
            {!isLast && <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />}
          </button>
          <button
            type="button"
            onClick={onToggleAutoPlay}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              isAutoPlaying
                ? 'border-[#093f41] bg-[#093f41] text-[#baf382]'
                : 'border-[#b9d4cf] bg-white text-[#132e34] hover:bg-[#e5f2ef]'
            }`}
          >
            {isAutoPlaying ? (
              <Pause className="h-3 w-3" aria-hidden="true" />
            ) : (
              <Play className="h-3 w-3" aria-hidden="true" />
            )}
            <span>{isAutoPlaying ? 'Pause' : 'Auto play'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close presentation steps"
            className="inline-flex items-center justify-center rounded-lg border border-[#b9d4cf] bg-white p-1 text-[#365457] transition-colors hover:bg-[#e5f2ef] hover:text-[#132e34]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Step selector strip */}
      <div
        role="tablist"
        aria-label="Walkthrough steps"
        className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-5"
      >
        {PRESENTATION_STEPS.map((item, idx) => {
          const active = idx === currentIndex;
          const done = idx < currentIndex;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelectStep(idx)}
              className={`rounded-lg border px-2 py-1 text-left text-[11.5px] font-semibold transition-all whitespace-nowrap truncate ${
                active
                  ? 'border-[#093f41] bg-[#093f41] text-white'
                  : done
                    ? 'border-[#9bd4b0] bg-[#e4f5ec] text-[#145836] hover:bg-[#d5efe2]'
                    : 'border-[#d3e2de] bg-white text-[#3d5b5e] hover:bg-[#e9f4f2]'
              }`}
            >
              {idx + 1}. {item.shortLabel}
            </button>
          );
        })}
      </div>

      <div className="mt-2.5 rounded-xl border border-[#cde0db] bg-white px-3.5 py-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-[14.5px] font-bold tracking-tight text-[#132e34]">
            {step.title}
          </h3>
          <span className="font-mono text-[11px] font-medium text-[#537174]">
            {step.physicsFact}
          </span>
        </div>
        <p className="mt-1 text-[13px] leading-snug text-[#254247]">
          <span className="font-semibold text-[#0a7d74]">What to say: </span>
          {replaceTarget(step.whatToSay)}
        </p>
      </div>
    </section>
  );
}
