import { useEffect, useMemo, useRef, useState } from 'react';
import { Move, RotateCcw } from 'lucide-react';
import images from '@/assets/images';
import { cn } from '@/lib/utils';
import { getHoodieLayerUrl, PRINT_ZONES } from './product-config';
import type { Decoration, DesignDocument, StudioView } from './types';

type HoodiePreviewProps = {
  document: DesignDocument;
  view: StudioView;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onMove: (id: string, x: number, y: number) => void;
  onGestureStart: () => void;
  onGestureEnd: () => void;
};

const clamp = (value: number) => Math.min(94, Math.max(6, value));

const fallbackImages: Record<string, string> = {
  black: images.Hoodiefrontblack,
  lightgrey: images.Hoodiefrontlightgray,
  red: images.Hoodiefrontred,
  blue: images.Hoodiefrontblue,
  orange: images.Hoodiefrontorange,
};

const backImages: Record<string, string> = {
  black: images.Hoodiebackblack,
  lightgrey: images.Hoodiebacklightgray,
  red: images.Hoodiebackred,
  blue: images.Hoodiebackblue,
  orange: images.Hoodiebackorange,
};

const DecorationItem = ({
  decoration,
  selected,
  zoneRef,
  onSelect,
  onMove,
  onGestureStart,
  onGestureEnd,
}: {
  decoration: Decoration;
  selected: boolean;
  zoneRef: React.RefObject<HTMLDivElement>;
  onSelect: (id: string) => void;
  onMove: (id: string, x: number, y: number) => void;
  onGestureStart: () => void;
  onGestureEnd: () => void;
}) => {
  const dragging = useRef(false);

  const updatePosition = (clientX: number, clientY: number) => {
    const zone = zoneRef.current;
    if (!zone) return;
    const rect = zone.getBoundingClientRect();
    onMove(
      decoration.id,
      clamp(((clientX - rect.left) / rect.width) * 100),
      clamp(((clientY - rect.top) / rect.height) * 100),
    );
  };

  return (
    <button
      type="button"
      aria-label={`Move ${decoration.kind === 'text' ? decoration.content : 'uploaded logo'}`}
      className={cn(
        'absolute touch-none select-none rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/80',
        selected && 'ring-2 ring-white outline outline-1 outline-black/70',
      )}
      style={{
        left: `${decoration.x}%`,
        top: `${decoration.y}%`,
        transform: `translate(-50%, -50%) rotate(${decoration.rotation}deg) scale(${decoration.scale})`,
        transformOrigin: 'center',
      }}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(decoration.id);
      }}
      onPointerDown={(event) => {
        event.stopPropagation();
        dragging.current = true;
        event.currentTarget.setPointerCapture(event.pointerId);
        onSelect(decoration.id);
        onGestureStart();
        updatePosition(event.clientX, event.clientY);
      }}
      onPointerMove={(event) => {
        if (!dragging.current) return;
        updatePosition(event.clientX, event.clientY);
      }}
      onPointerUp={(event) => {
        if (!dragging.current) return;
        dragging.current = false;
        event.currentTarget.releasePointerCapture(event.pointerId);
        onGestureEnd();
      }}
      onPointerCancel={() => {
        if (!dragging.current) return;
        dragging.current = false;
        onGestureEnd();
      }}
    >
      {decoration.kind === 'text' ? (
        <span
          className="block whitespace-nowrap px-1 text-center leading-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]"
          style={{
            color: decoration.color,
            fontFamily: decoration.fontFamily,
            fontWeight: decoration.fontWeight,
            fontSize: 'clamp(15px, 2vw, 26px)',
          }}
        >
          {decoration.content}
        </span>
      ) : (
        <img
          src={decoration.content}
          alt="Uploaded artwork"
          draggable={false}
          className="h-20 w-20 object-contain drop-shadow-sm md:h-24 md:w-24"
        />
      )}
      {selected && (
        <span className="pointer-events-none absolute -right-7 -top-7 flex h-6 w-6 items-center justify-center rounded-full bg-white text-black shadow-md">
          <Move className="h-3.5 w-3.5" />
        </span>
      )}
    </button>
  );
};

const HoodiePreview = ({
  document,
  view,
  selectedId,
  onSelect,
  onMove,
  onGestureStart,
  onGestureEnd,
}: HoodiePreviewProps) => {
  const zoneRef = useRef<HTMLDivElement>(null);
  const [failedLayers, setFailedLayers] = useState<string[]>([]);

  useEffect(() => {
    setFailedLayers([]);
  }, [document.colors]);

  const visibleDecorations = useMemo(
    () => document.decorations.filter((item) => item.view === view),
    [document.decorations, view],
  );

  const zone = PRINT_ZONES[view];
  const useFallback = failedLayers.length > 0;

  return (
    <div
      className="relative mx-auto aspect-[4/5] w-full max-w-[570px] overflow-hidden rounded-[2rem] bg-[radial-gradient(circle_at_50%_38%,#ffffff_0%,#f2f3f5_48%,#e6e8eb_100%)] shadow-[0_24px_70px_rgba(15,23,42,0.12)]"
      onClick={() => onSelect(null)}
    >
      <div className="absolute left-5 top-5 z-30 rounded-full border border-black/10 bg-white/85 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-slate-600 backdrop-blur">
        {view} view
      </div>

      <div className="pointer-events-none absolute inset-[6%] flex items-center justify-center">
        {view === 'front' && !useFallback ? (
          <div className="relative h-full w-full">
            {(['body', 'sleeves', 'hood'] as const).map((part, index) => (
              <img
                key={`${part}-${document.colors[part]}`}
                src={getHoodieLayerUrl(part, document.colors[part])}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 h-full w-full object-contain"
                style={{ zIndex: index + 1 }}
                onError={() => setFailedLayers((current) => [...current, part])}
              />
            ))}
          </div>
        ) : (
          <img
            src={(view === 'front' ? fallbackImages : backImages)[document.colors.body]}
            alt={`Custom hoodie ${view} view`}
            className="h-full w-full object-contain"
          />
        )}
      </div>

      <div
        ref={zoneRef}
        className="absolute z-20"
        style={zone}
        aria-label={`${view} decoration area`}
      >
        <div className="pointer-events-none absolute inset-0 rounded-xl border border-dashed border-white/0 transition-colors group-hover:border-white/40" />
        {visibleDecorations.map((decoration) => (
          <DecorationItem
            key={decoration.id}
            decoration={decoration}
            selected={decoration.id === selectedId}
            zoneRef={zoneRef}
            onSelect={onSelect}
            onMove={onMove}
            onGestureStart={onGestureStart}
            onGestureEnd={onGestureEnd}
          />
        ))}
      </div>

      {visibleDecorations.length === 0 && (
        <div className="pointer-events-none absolute bottom-7 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-black/10 bg-white/85 px-4 py-2 text-sm font-medium text-slate-600 backdrop-blur">
          <RotateCcw className="h-4 w-4" />
          Add text or a logo to this side
        </div>
      )}
    </div>
  );
};

export default HoodiePreview;

