import React, { useEffect } from 'react';
import { ArrowRight, ClipboardCheck } from 'lucide-react';
import { MushafProgram } from '../MushafProgram';
import { useAnnotationActions } from '../annotation';
import { playChime, triggerConfetti } from '../../utils/feedbackEffects';
import { toArabicDigits } from '../../utils/mushafData';
import { useSessionReport } from '../reports/reportStore';

interface MushafViewProps {
  isActive?: boolean;
  isPresentationMode: boolean;
  onTogglePresentationMode: () => void;
  showReturnToReport?: boolean;
  canSendToReport?: boolean;
  studentIdOverride?: string;
  onGoHome?: () => void;
  onOpenReports?: () => void;
}

export const MushafView: React.FC<MushafViewProps> = ({
  isActive = true,
  isPresentationMode,
  onTogglePresentationMode,
  showReturnToReport = false,
  canSendToReport = true,
  studentIdOverride,
  onGoHome,
  onOpenReports,
}) => {
  const { setFallbackSurfaceId } = useAnnotationActions();
  const { draft } = useSessionReport();

  useEffect(() => {
    if (!isActive) return;
    setFallbackSurfaceId('view:mushaf');
  }, [isActive, setFallbackSurfaceId]);

  const capturedCount = draft.mistakes.length;

  return (
    <main id="mushaf-standalone-shell" aria-label="المصحف الشريف">
      <MushafProgram
        variant="standalone"
        isActive={isActive}
        initialTajweed={true}
        isPresentationMode={isPresentationMode}
        onTogglePresentationMode={onTogglePresentationMode}
        onPlayChime={playChime}
        onTriggerConfetti={triggerConfetti}
        canSendToReport={canSendToReport}
        studentIdOverride={studentIdOverride}
        onGoHome={onGoHome}
        onOpenReports={onOpenReports}
      />

      {isActive && showReturnToReport && onOpenReports && (
        <button
          type="button"
          onClick={onOpenReports}
          dir="rtl"
          className="fixed bottom-5 left-5 z-[60] inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/30 bg-gradient-to-l from-[#00289E] to-[#0047FF] px-4 py-2.5 text-[13.5px] font-extrabold text-white shadow-[0_14px_30px_-8px_rgba(0,22,94,0.55)] ring-2 ring-white/80 transition hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0"
          aria-label="العودة إلى التقرير"
        >
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          <ClipboardCheck className="h-4 w-4 shrink-0 text-amber-200" aria-hidden="true" />
          <span>العودة للتقرير</span>
          {capturedCount > 0 && (
            <span className="inline-flex min-w-[22px] items-center justify-center rounded-lg bg-amber-300 px-1.5 py-0.5 text-[11.5px] font-extrabold tabular-nums text-[#001A6B]">
              {toArabicDigits(capturedCount)}
            </span>
          )}
        </button>
      )}
    </main>
  );
};

export default MushafView;
