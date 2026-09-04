import { useMemo, useReducer, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ImagePlus,
  Layers3,
  Minus,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Shirt,
  Sparkles,
  Trash2,
  Type,
  Undo2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { cn } from '@/lib/utils';
import HoodiePreview from './HoodiePreview';
import {
  GARMENT_COLORS,
  GARMENT_PARTS,
  TEXT_COLORS,
} from './product-config';
import type {
  Decoration,
  DesignDocument,
  GarmentPart,
  StudioView,
} from './types';

const INITIAL_DOCUMENT: DesignDocument = {
  colors: {
    body: 'black',
    sleeves: 'black',
    hood: 'black',
  },
  decorations: [
    {
      id: 'sample-class-year',
      kind: 'text',
      view: 'front',
      content: 'CLASS OF 2027',
      x: 50,
      y: 42,
      scale: 0.82,
      rotation: 0,
      color: '#ffffff',
      fontFamily: 'Arial, sans-serif',
      fontWeight: '900',
    },
  ],
};

type HistoryState = {
  past: DesignDocument[];
  present: DesignDocument;
  future: DesignDocument[];
};

type HistoryAction =
  | { type: 'commit'; next: DesignDocument }
  | { type: 'live'; next: DesignDocument }
  | { type: 'checkpoint'; before: DesignDocument }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'load'; next: DesignDocument };

const historyReducer = (state: HistoryState, action: HistoryAction): HistoryState => {
  switch (action.type) {
    case 'commit':
      return {
        past: [...state.past.slice(-39), state.present],
        present: action.next,
        future: [],
      };
    case 'live':
      return { ...state, present: action.next };
    case 'checkpoint':
      return {
        past: [...state.past.slice(-39), action.before],
        present: state.present,
        future: [],
      };
    case 'undo': {
      const previous = state.past[state.past.length - 1];
      if (!previous) return state;
      return {
        past: state.past.slice(0, -1),
        present: previous,
        future: [state.present, ...state.future],
      };
    }
    case 'redo': {
      const next = state.future[0];
      if (!next) return state;
      return {
        past: [...state.past, state.present],
        present: next,
        future: state.future.slice(1),
      };
    }
    case 'load':
      return { past: [], present: action.next, future: [] };
    default:
      return state;
  }
};

const createId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const DesignLabStudio = () => {
  const navigate = useNavigate();
  const [history, dispatch] = useReducer(historyReducer, {
    past: [],
    present: INITIAL_DOCUMENT,
    future: [],
  });
  const [view, setView] = useState<StudioView>('front');
  const [activePart, setActivePart] = useState<GarmentPart>('body');
  const [selectedId, setSelectedId] = useState<string | null>('sample-class-year');
  const [quantity, setQuantity] = useState(25);
  const [draftName, setDraftName] = useState('Graduation Hoodie 01');
  const gestureStart = useRef<DesignDocument | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const document = history.present;
  const selectedDecoration = useMemo(
    () => document.decorations.find((item) => item.id === selectedId) ?? null,
    [document.decorations, selectedId],
  );
  const startingEstimate = quantity * 100;

  const commit = (next: DesignDocument) => dispatch({ type: 'commit', next });

  const updateDecoration = (id: string, updates: Partial<Decoration>, live = false) => {
    const next = {
      ...document,
      decorations: document.decorations.map((item) =>
        item.id === id ? { ...item, ...updates } : item,
      ),
    };
    dispatch({ type: live ? 'live' : 'commit', next });
  };

  const addText = () => {
    const decoration: Decoration = {
      id: createId(),
      kind: 'text',
      view,
      content: view === 'front' ? 'SENIORS 2027' : 'OUR SCHOOL',
      x: 50,
      y: view === 'front' ? 42 : 35,
      scale: 0.82,
      rotation: 0,
      color: '#ffffff',
      fontFamily: 'Arial, sans-serif',
      fontWeight: '900',
    };
    commit({ ...document, decorations: [...document.decorations, decoration] });
    setSelectedId(decoration.id);
  };

  const handleArtworkUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please upload a PNG, JPG or SVG file.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Please choose an image smaller than 5 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const decoration: Decoration = {
        id: createId(),
        kind: 'image',
        view,
        content: String(reader.result),
        x: 50,
        y: view === 'front' ? 38 : 42,
        scale: 0.8,
        rotation: 0,
        color: '#ffffff',
        fontFamily: 'Arial, sans-serif',
        fontWeight: '700',
      };
      commit({ ...document, decorations: [...document.decorations, decoration] });
      setSelectedId(decoration.id);
      toast.success('Logo added to the design');
    };
    reader.readAsDataURL(file);
  };

  const removeSelected = () => {
    if (!selectedId) return;
    commit({
      ...document,
      decorations: document.decorations.filter((item) => item.id !== selectedId),
    });
    setSelectedId(null);
  };

  const saveDraft = () => {
    localStorage.setItem(
      'uniformconnect-design-lab-v2',
      JSON.stringify({ name: draftName, document, quantity }),
    );
    toast.success('Draft saved on this device');
  };

  const loadDraft = () => {
    const saved = localStorage.getItem('uniformconnect-design-lab-v2');
    if (!saved) {
      toast.info('No saved draft found on this device');
      return;
    }
    try {
      const parsed = JSON.parse(saved) as {
        name?: string;
        document: DesignDocument;
        quantity?: number;
      };
      dispatch({ type: 'load', next: parsed.document });
      setDraftName(parsed.name ?? draftName);
      setQuantity(parsed.quantity ?? 25);
      setSelectedId(null);
      toast.success('Saved draft restored');
    } catch {
      toast.error('This saved draft could not be opened');
    }
  };

  const resetDesign = () => {
    dispatch({ type: 'load', next: INITIAL_DOCUMENT });
    setView('front');
    setSelectedId('sample-class-year');
    toast.info('Design reset');
  };

  return (
    <section className="overflow-hidden rounded-[1.75rem] border border-slate-200 bg-white shadow-[0_24px_80px_rgba(15,23,42,0.09)]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 md:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-white">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <Input
              value={draftName}
              onChange={(event) => setDraftName(event.target.value)}
              aria-label="Design name"
              className="h-7 border-0 bg-transparent px-0 text-base font-semibold shadow-none focus-visible:ring-0"
            />
            <p className="truncate text-sm text-slate-500">Essential Hoodie · Adult unisex</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Undo"
            disabled={history.past.length === 0}
            onClick={() => dispatch({ type: 'undo' })}
          >
            <Undo2 className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Redo"
            disabled={history.future.length === 0}
            onClick={() => dispatch({ type: 'redo' })}
          >
            <Redo2 className="h-4 w-4" />
          </Button>
          <div className="mx-1 h-6 w-px bg-slate-200" />
          <Button variant="ghost" className="hidden sm:inline-flex" onClick={loadDraft}>
            Open draft
          </Button>
          <Button className="rounded-xl bg-slate-950 text-white hover:bg-slate-800" onClick={saveDraft}>
            <Save className="mr-2 h-4 w-4" />
            Save
          </Button>
        </div>
      </header>

      <div className="grid min-h-[720px] lg:grid-cols-[250px_minmax(430px,1fr)_300px]">
        <aside className="border-b border-slate-200 bg-slate-50/80 p-4 lg:border-b-0 lg:border-r">
          <div className="space-y-6">
            <div>
              <Label className="mb-3 block text-sm font-semibold text-slate-900">Product</Label>
              <button
                type="button"
                className="flex w-full items-center gap-3 rounded-2xl border border-slate-950 bg-white p-3 text-left shadow-sm"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-950 text-white">
                  <Shirt className="h-5 w-5" />
                </span>
                <span className="flex-1">
                  <span className="block text-sm font-semibold">Essential Hoodie</span>
                  <span className="text-xs text-slate-500">From AED 100</span>
                </span>
                <Check className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled
                className="mt-2 flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white/60 p-3 text-left opacity-60"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                  <Layers3 className="h-5 w-5" />
                </span>
                <span className="flex-1">
                  <span className="block text-sm font-semibold">Varsity Jacket</span>
                  <span className="text-xs text-slate-500">Next prototype</span>
                </span>
              </button>
            </div>

            <div>
              <Label className="mb-3 block text-sm font-semibold text-slate-900">Garment area</Label>
              <div className="grid grid-cols-3 gap-2 lg:grid-cols-1">
                {GARMENT_PARTS.map((part) => (
                  <button
                    key={part.id}
                    type="button"
                    onClick={() => setActivePart(part.id)}
                    className={cn(
                      'flex min-h-11 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-medium transition-colors lg:justify-start',
                      activePart === part.id
                        ? 'border-slate-950 bg-slate-950 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400',
                    )}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-white/30"
                      style={{
                        backgroundColor: GARMENT_COLORS.find(
                          (color) => color.id === document.colors[part.id],
                        )?.hex,
                      }}
                    />
                    {part.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <Label className="mb-3 block text-sm font-semibold text-slate-900">
                {GARMENT_PARTS.find((part) => part.id === activePart)?.label} colour
              </Label>
              <div className="grid grid-cols-5 gap-2 lg:grid-cols-3">
                {GARMENT_COLORS.map((color) => {
                  const isSelected = document.colors[activePart] === color.id;
                  return (
                    <button
                      key={color.id}
                      type="button"
                      aria-label={`${color.label} ${activePart}`}
                      title={color.label}
                      className={cn(
                        'relative aspect-square rounded-full border-4 border-white shadow-sm ring-1 ring-slate-200 transition-transform hover:scale-105',
                        isSelected && 'ring-2 ring-slate-950 ring-offset-2',
                      )}
                      style={{ backgroundColor: color.hex }}
                      onClick={() =>
                        commit({
                          ...document,
                          colors: { ...document.colors, [activePart]: color.id },
                        })
                      }
                    >
                      {isSelected && (
                        <Check className="absolute inset-0 m-auto h-4 w-4 text-white drop-shadow" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <Label className="mb-3 block text-sm font-semibold text-slate-900">Add to {view}</Label>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" className="h-12 rounded-xl" onClick={addText}>
                  <Type className="mr-2 h-4 w-4" />
                  Text
                </Button>
                <Button
                  variant="outline"
                  className="h-12 rounded-xl"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <ImagePlus className="mr-2 h-4 w-4" />
                  Logo
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/svg+xml"
                  className="hidden"
                  onChange={handleArtworkUpload}
                />
              </div>
            </div>
          </div>
        </aside>

        <main className="relative flex min-h-[650px] flex-col bg-[#eef0f3] p-4 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
              {(['front', 'back'] as StudioView[]).map((side) => (
                <button
                  key={side}
                  type="button"
                  onClick={() => {
                    setView(side);
                    setSelectedId(null);
                  }}
                  className={cn(
                    'flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold capitalize transition-colors',
                    view === side ? 'bg-slate-950 text-white' : 'text-slate-600 hover:bg-slate-100',
                  )}
                >
                  {side === 'front' ? <ArrowLeft className="h-4 w-4" /> : null}
                  {side}
                  {side === 'back' ? <ArrowRight className="h-4 w-4" /> : null}
                </button>
              ))}
            </div>
            <p className="hidden text-sm text-slate-500 sm:block">Drag artwork directly on the garment</p>
          </div>

          <div className="flex flex-1 items-center justify-center">
            <HoodiePreview
              document={document}
              view={view}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onMove={(id, x, y) => updateDecoration(id, { x, y }, true)}
              onGestureStart={() => {
                gestureStart.current = document;
              }}
              onGestureEnd={() => {
                if (gestureStart.current) {
                  dispatch({ type: 'checkpoint', before: gestureStart.current });
                  gestureStart.current = null;
                }
              }}
            />
          </div>
        </main>

        <aside className="border-t border-slate-200 bg-white p-5 lg:border-l lg:border-t-0">
          <div className="flex h-full flex-col">
            <div className="flex-1">
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-950">
                    {selectedDecoration ? 'Edit decoration' : 'Design details'}
                  </p>
                  <p className="mt-0.5 text-sm text-slate-500">
                    {selectedDecoration ? `${view} print area` : 'Select an element to edit it'}
                  </p>
                </div>
                {selectedDecoration && (
                  <Button variant="ghost" size="icon" aria-label="Delete decoration" onClick={removeSelected}>
                    <Trash2 className="h-4 w-4 text-red-600" />
                  </Button>
                )}
              </div>

              {selectedDecoration ? (
                <div className="space-y-5">
                  {selectedDecoration.kind === 'text' && (
                    <>
                      <div className="space-y-2">
                        <Label htmlFor="decoration-text" className="text-sm">Text</Label>
                        <Input
                          id="decoration-text"
                          value={selectedDecoration.content}
                          onChange={(event) =>
                            updateDecoration(selectedDecoration.id, { content: event.target.value })
                          }
                          className="h-11 rounded-xl"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="font-family" className="text-sm">Typeface</Label>
                        <div className="relative">
                          <select
                            id="font-family"
                            value={selectedDecoration.fontFamily}
                            onChange={(event) =>
                              updateDecoration(selectedDecoration.id, { fontFamily: event.target.value })
                            }
                            className="h-11 w-full appearance-none rounded-xl border border-slate-200 bg-white px-3 pr-9 text-sm"
                          >
                            <option value="Arial, sans-serif">Modern sans</option>
                            <option value="Georgia, serif">Collegiate serif</option>
                            <option value="Impact, sans-serif">Impact</option>
                            <option value="'Courier New', monospace">Athletic mono</option>
                          </select>
                          <ChevronDown className="pointer-events-none absolute right-3 top-3.5 h-4 w-4 text-slate-500" />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label className="text-sm">Thread or print colour</Label>
                        <div className="flex flex-wrap gap-2">
                          {TEXT_COLORS.map((color) => (
                            <button
                              key={color}
                              type="button"
                              aria-label={`Set text colour ${color}`}
                              className={cn(
                                'h-9 w-9 rounded-full border-4 border-white shadow-sm ring-1 ring-slate-200',
                                selectedDecoration.color === color && 'ring-2 ring-slate-950 ring-offset-2',
                              )}
                              style={{ backgroundColor: color }}
                              onClick={() => updateDecoration(selectedDecoration.id, { color })}
                            />
                          ))}
                        </div>
                      </div>
                    </>
                  )}

                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <Label className="text-sm">Size</Label>
                      <span className="text-sm tabular-nums text-slate-500">
                        {Math.round(selectedDecoration.scale * 100)}%
                      </span>
                    </div>
                    <Slider
                      value={[selectedDecoration.scale * 100]}
                      min={35}
                      max={180}
                      step={5}
                      onValueChange={([value]) =>
                        updateDecoration(selectedDecoration.id, { scale: value / 100 })
                      }
                    />
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <Label className="text-sm">Rotation</Label>
                      <span className="text-sm tabular-nums text-slate-500">
                        {selectedDecoration.rotation}°
                      </span>
                    </div>
                    <Slider
                      value={[selectedDecoration.rotation]}
                      min={-30}
                      max={30}
                      step={1}
                      onValueChange={([value]) =>
                        updateDecoration(selectedDecoration.id, { rotation: value })
                      }
                    />
                  </div>

                  <Button
                    variant="outline"
                    className="w-full rounded-xl"
                    onClick={() =>
                      updateDecoration(selectedDecoration.id, {
                        x: 50,
                        y: view === 'front' ? 42 : 38,
                        scale: 0.82,
                        rotation: 0,
                      })
                    }
                  >
                    <RotateCcw className="mr-2 h-4 w-4" />
                    Centre and reset
                  </Button>
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center">
                  <Type className="mx-auto h-6 w-6 text-slate-400" />
                  <p className="mt-3 text-sm font-medium text-slate-700">Nothing selected</p>
                  <p className="mt-1 text-sm leading-5 text-slate-500">
                    Choose text or a logo on the hoodie to edit its size, colour and angle.
                  </p>
                </div>
              )}
            </div>

            <div className="mt-7 border-t border-slate-200 pt-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-950">Cohort quantity</p>
                  <p className="text-xs text-slate-500">Minimum 25 pieces</p>
                </div>
                <div className="flex items-center rounded-xl border border-slate-200 bg-white p-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    aria-label="Decrease quantity"
                    disabled={quantity <= 25}
                    onClick={() => setQuantity((current) => Math.max(25, current - 5))}
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </Button>
                  <span className="w-10 text-center text-sm font-semibold tabular-nums">{quantity}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    aria-label="Increase quantity"
                    onClick={() => setQuantity((current) => current + 5)}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              <div className="mt-4 rounded-2xl bg-slate-950 p-4 text-white">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-[0.14em] text-slate-400">Starting estimate</p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums">
                      AED {startingEstimate.toLocaleString('en-AE')}
                    </p>
                  </div>
                  <p className="pb-1 text-xs text-slate-400">before VAT</p>
                </div>
                <p className="mt-3 text-xs leading-5 text-slate-400">
                  Final pricing depends on fabric, decoration method and approved artwork.
                </p>
              </div>

              <Button
                className="mt-3 h-12 w-full rounded-xl bg-[#c62828] text-white hover:bg-[#a91f1f]"
                onClick={() => {
                  saveDraft();
                  navigate('/contact-us');
                }}
              >
                Continue to quote
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
              <button
                type="button"
                className="mt-3 w-full text-center text-sm font-medium text-slate-500 hover:text-slate-950"
                onClick={resetDesign}
              >
                Reset design
              </button>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
};

export default DesignLabStudio;
