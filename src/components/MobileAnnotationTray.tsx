import React, { useEffect, useState } from 'react';
import {
  Eraser,
  Highlighter,
  MousePointer2,
  PenTool,
  Pencil,
  Redo2,
  Sparkles,
  SquareDashed,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { useAnnotation } from './annotation/AnnotationContext';
import {
  APPLE_HIGHLIGHTER_COLORS,
  APPLE_LASER_COLORS,
  APPLE_PEN_COLORS,
  APPLE_PENCIL_COLORS,
  APPLE_TAPE_COLORS,
  type AnnotationTool,
  type ColorSlotIndex,
  type ColorSwatch,
  type SizeSlotIndex,
} from './annotation/types';

interface ToolDef {
  id: AnnotationTool;
  label: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number; 'aria-hidden'?: boolean }>;
}

const MOBILE_TOOLS: readonly ToolDef[] = [
  { id: 'cursor', label: 'تصفح', Icon: MousePointer2 },
  { id: 'pen', label: 'قلم', Icon: PenTool },
  { id: 'pencil', label: 'رصاص', Icon: Pencil },
  { id: 'highlighter', label: 'تمييز', Icon: Highlighter },
  { id: 'tape', label: 'شريط', Icon: SquareDashed },
  { id: 'eraser', label: 'ممحاة', Icon: Eraser },
  { id: 'laser', label: 'ليزر', Icon: Sparkles },
];

function getToolPalette(tool: AnnotationTool): readonly ColorSwatch[] {
  if (tool === 'pencil') return APPLE_PENCIL_COLORS;
  if (tool === 'highlighter') return APPLE_HIGHLIGHTER_COLORS;
  if (tool === 'tape') return APPLE_TAPE_COLORS;
  if (tool === 'laser') return APPLE_LASER_COLORS;
  return APPLE_PEN_COLORS;
}

interface MobileAnnotationTrayProps {
  onClose?: () => void;
}

export const MobileAnnotationTray: React.FC<MobileAnnotationTrayProps> = ({ onClose }) => {
  const {
    activeTool,
    setActiveTool,
    penSettings,
    updatePenSettings,
    pencilSettings,
    updatePencilSettings,
    highlighterSettings,
    updateHighlighterSettings,
    tapeSettings,
    updateTapeSettings,
    laserSettings,
    updateLaserSettings,
    eraserSettings,
    updateEraserSettings,
    undo,
    redo,
    clearSurface,
    canUndo,
    canRedo,
    activeStrokeCount,
  } = useAnnotation();

  const [confirmClear, setConfirmClear] = useState(false);
  const [showPropsPopover, setShowPropsPopover] = useState(false);

  useEffect(() => {
    if (!confirmClear) return;
    const t = window.setTimeout(() => setConfirmClear(false), 2600);
    return () => window.clearTimeout(t);
  }, [confirmClear]);

  useEffect(() => {
    if (activeTool === 'cursor') {
      setShowPropsPopover(false);
    }
  }, [activeTool]);

  const activeColorConfig = (() => {
    if (activeTool === 'pen') {
      return {
        color: penSettings.color,
        slots: penSettings.colorSlots,
        activeSlot: penSettings.activeColorSlot,
        setSlot: (idx: ColorSlotIndex) =>
          updatePenSettings({ activeColorSlot: idx, color: penSettings.colorSlots[idx] }),
        setColor: (hex: string) => {
          const next = [...penSettings.colorSlots] as [string, string, string];
          next[penSettings.activeColorSlot] = hex;
          updatePenSettings({ color: hex, colorSlots: next });
        },
      };
    }
    if (activeTool === 'pencil') {
      return {
        color: pencilSettings.color,
        slots: pencilSettings.colorSlots,
        activeSlot: pencilSettings.activeColorSlot,
        setSlot: (idx: ColorSlotIndex) =>
          updatePencilSettings({ activeColorSlot: idx, color: pencilSettings.colorSlots[idx] }),
        setColor: (hex: string) => {
          const next = [...pencilSettings.colorSlots] as [string, string, string];
          next[pencilSettings.activeColorSlot] = hex;
          updatePencilSettings({ color: hex, colorSlots: next });
        },
      };
    }
    if (activeTool === 'highlighter') {
      return {
        color: highlighterSettings.color,
        slots: highlighterSettings.colorSlots,
        activeSlot: highlighterSettings.activeColorSlot,
        setSlot: (idx: ColorSlotIndex) =>
          updateHighlighterSettings({
            activeColorSlot: idx,
            color: highlighterSettings.colorSlots[idx],
          }),
        setColor: (hex: string) => {
          const next = [...highlighterSettings.colorSlots] as [string, string, string];
          next[highlighterSettings.activeColorSlot] = hex;
          updateHighlighterSettings({ color: hex, colorSlots: next });
        },
      };
    }
    if (activeTool === 'tape') {
      return {
        color: tapeSettings.color,
        slots: tapeSettings.colorSlots,
        activeSlot: tapeSettings.activeColorSlot,
        setSlot: (idx: ColorSlotIndex) =>
          updateTapeSettings({ activeColorSlot: idx, color: tapeSettings.colorSlots[idx] }),
        setColor: (hex: string) => {
          const next = [...tapeSettings.colorSlots] as [string, string, string];
          next[tapeSettings.activeColorSlot] = hex;
          updateTapeSettings({ color: hex, colorSlots: next });
        },
      };
    }
    if (activeTool === 'laser') {
      return {
        color: laserSettings.color,
        slots: laserSettings.colorSlots,
        activeSlot: laserSettings.activeColorSlot,
        setSlot: (idx: ColorSlotIndex) =>
          updateLaserSettings({ activeColorSlot: idx, color: laserSettings.colorSlots[idx] }),
        setColor: (hex: string) => {
          const next = [...laserSettings.colorSlots] as [string, string, string];
          next[laserSettings.activeColorSlot] = hex;
          updateLaserSettings({ color: hex, colorSlots: next });
        },
      };
    }
    return null;
  })();

  const activeSizeConfig = (() => {
    if (activeTool === 'pen') {
      return {
        slots: penSettings.sizeSlots,
        activeSlot: penSettings.activeSizeSlot,
        setSlot: (idx: SizeSlotIndex) =>
          updatePenSettings({ activeSizeSlot: idx, size: penSettings.sizeSlots[idx] }),
      };
    }
    if (activeTool === 'pencil') {
      return {
        slots: pencilSettings.sizeSlots,
        activeSlot: pencilSettings.activeSizeSlot,
        setSlot: (idx: SizeSlotIndex) =>
          updatePencilSettings({ activeSizeSlot: idx, size: pencilSettings.sizeSlots[idx] }),
      };
    }
    if (activeTool === 'highlighter') {
      return {
        slots: highlighterSettings.sizeSlots,
        activeSlot: highlighterSettings.activeSizeSlot,
        setSlot: (idx: SizeSlotIndex) =>
          updateHighlighterSettings({
            activeSizeSlot: idx,
            size: highlighterSettings.sizeSlots[idx],
          }),
      };
    }
    if (activeTool === 'tape') {
      return {
        slots: tapeSettings.sizeSlots,
        activeSlot: tapeSettings.activeSizeSlot,
        setSlot: (idx: SizeSlotIndex) =>
          updateTapeSettings({ activeSizeSlot: idx, size: tapeSettings.sizeSlots[idx] }),
      };
    }
    if (activeTool === 'eraser') {
      return {
        slots: eraserSettings.sizeSlots,
        activeSlot: eraserSettings.activeSizeSlot,
        setSlot: (idx: SizeSlotIndex) =>
          updateEraserSettings({ activeSizeSlot: idx, size: eraserSettings.sizeSlots[idx] }),
      };
    }
    return null;
  })();

  const dotPreviewSizes = [5, 9, 13] as const;
  const hasProps = Boolean(activeColorConfig || activeSizeConfig || activeTool === 'eraser');

  return (
    <div className="mushaf-mobile-float-pen-wrap" aria-label="شريط الأقلام العائم">
      {/* On-demand compact popover above the pill (zero height when collapsed) */}
      {showPropsPopover && hasProps && (
        <div className="mushaf-mobile-float-popover" role="group" aria-label="خصائص الأداة">
          {activeColorConfig && (
            <div className="mushaf-mobile-pen-swatches" role="group" aria-label="ألوان القلم">
              {getToolPalette(activeTool).map((sw) => {
                const isSelected = activeColorConfig.color.toLowerCase() === sw.hex.toLowerCase();
                return (
                  <button
                    key={sw.id}
                    type="button"
                    className={`mushaf-mobile-pen-swatch ${isSelected ? 'is-selected' : ''}`}
                    style={{ backgroundColor: sw.hex }}
                    aria-label={sw.label}
                    title={sw.label}
                    onClick={() => {
                      activeColorConfig.setColor(sw.hex);
                      setShowPropsPopover(false);
                    }}
                  />
                );
              })}
            </div>
          )}

          {activeTool === 'eraser' && (
            <div className="mushaf-mobile-pen-seg" role="group" aria-label="نمط الممحاة">
              <button
                type="button"
                className={`mushaf-mobile-pen-seg-btn ${eraserSettings.mode === 'stroke' ? 'is-selected' : ''}`}
                onClick={() => updateEraserSettings({ mode: 'stroke' })}
              >
                بالخط
              </button>
              <button
                type="button"
                className={`mushaf-mobile-pen-seg-btn ${eraserSettings.mode === 'partial' ? 'is-selected' : ''}`}
                onClick={() => updateEraserSettings({ mode: 'partial' })}
              >
                جزئي
              </button>
            </div>
          )}

          {activeSizeConfig && (
            <div className="mushaf-mobile-pen-sizes" role="group" aria-label="سُمك الخط">
              {activeSizeConfig.slots.map((_, idx) => {
                const slotIdx = idx as SizeSlotIndex;
                const isSelected = activeSizeConfig.activeSlot === slotIdx;
                const dotPx = dotPreviewSizes[idx] ?? 9;
                return (
                  <button
                    key={`${activeTool}_size_${slotIdx}`}
                    type="button"
                    className={`mushaf-mobile-pen-size-btn ${isSelected ? 'is-selected' : ''}`}
                    aria-pressed={isSelected}
                    aria-label={idx === 0 ? 'رفيع' : idx === 1 ? 'متوسط' : 'عريض'}
                    onClick={() => activeSizeConfig.setSlot(slotIdx)}
                  >
                    <span
                      className="mushaf-mobile-pen-size-dot"
                      style={{
                        width: `${dotPx}px`,
                        height: `${dotPx}px`,
                        backgroundColor:
                          activeTool === 'eraser' || !activeColorConfig
                            ? 'currentColor'
                            : activeColorConfig.color,
                      }}
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Single ultra-slim floating capsule (~46px height) */}
      <div className="mushaf-mobile-float-capsule mushaf-mobile-float-pen">
        <div className="mushaf-mobile-float-pen-scroll" role="toolbar" aria-label="أدوات الرسم">
          {MOBILE_TOOLS.map(({ id, label, Icon }) => {
            const isSelected = activeTool === id;
            return (
              <button
                key={id}
                type="button"
                className={`mushaf-mobile-float-tool-btn ${isSelected ? 'is-selected' : ''}`}
                aria-pressed={isSelected}
                aria-label={label}
                title={label}
                onClick={() => {
                  if (isSelected && id !== 'cursor') {
                    setShowPropsPopover((prev) => !prev);
                  } else {
                    setActiveTool(id);
                  }
                }}
              >
                <Icon className="h-[16px] w-[16px] shrink-0" strokeWidth={isSelected ? 2.2 : 1.85} aria-hidden={true} />
              </button>
            );
          })}
        </div>

        <span className="mushaf-mobile-float-sep" aria-hidden="true" />

        {hasProps && (
          <button
            type="button"
            className={`mushaf-mobile-float-prop-trigger ${showPropsPopover ? 'is-active' : ''}`}
            aria-expanded={showPropsPopover}
            aria-label="اللون والسُمك"
            title="اللون والسُمك"
            onClick={() => setShowPropsPopover((prev) => !prev)}
          >
            {activeColorConfig ? (
              <span
                className="mushaf-mobile-float-color-dot"
                style={{ backgroundColor: activeColorConfig.color }}
                aria-hidden="true"
              />
            ) : (
              <span
                className="mushaf-mobile-float-size-indicator"
                style={{
                  width: `${dotPreviewSizes[activeSizeConfig?.activeSlot ?? 1]}px`,
                  height: `${dotPreviewSizes[activeSizeConfig?.activeSlot ?? 1]}px`,
                }}
                aria-hidden="true"
              />
            )}
          </button>
        )}

        <button
          type="button"
          className="mushaf-mobile-float-icon-btn"
          disabled={!canUndo}
          aria-label="تراجع"
          title="تراجع"
          onClick={() => undo()}
        >
          <Undo2 className="h-[15px] w-[15px]" strokeWidth={1.9} aria-hidden="true" />
        </button>

        <button
          type="button"
          className="mushaf-mobile-float-icon-btn"
          disabled={!canRedo}
          aria-label="إعادة"
          title="إعادة"
          onClick={() => redo()}
        >
          <Redo2 className="h-[15px] w-[15px]" strokeWidth={1.9} aria-hidden="true" />
        </button>

        <button
          type="button"
          className={`mushaf-mobile-float-icon-btn is-danger ${confirmClear ? 'is-confirming' : ''}`}
          disabled={activeStrokeCount === 0}
          aria-label={confirmClear ? 'تأكيد مسح الصفحة' : 'مسح رسوم الصفحة'}
          title={confirmClear ? 'اضغط مرة أخرى للتأكيد' : 'مسح'}
          onClick={() => {
            if (confirmClear) {
              clearSurface();
              setConfirmClear(false);
            } else {
              setConfirmClear(true);
            }
          }}
        >
          {confirmClear ? (
            <span className="mushaf-mobile-pen-confirm-label">مسح؟</span>
          ) : (
            <Trash2 className="h-[14px] w-[14px]" strokeWidth={1.9} aria-hidden="true" />
          )}
        </button>

        {onClose && (
          <button
            type="button"
            className="mushaf-mobile-float-icon-btn"
            aria-label="إغلاق شريط الأقلام"
            title="إغلاق"
            onClick={() => {
              setActiveTool('cursor');
              onClose();
            }}
          >
            <X className="h-[15px] w-[15px]" strokeWidth={2} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
};
