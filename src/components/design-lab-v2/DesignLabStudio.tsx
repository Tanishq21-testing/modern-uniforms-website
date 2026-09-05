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

  const selectedGarmentColor = GARMENT_COLORS.find(
    (color) => color.id === document.colors[activePart],
  );

  return (
    <section className="overflow-hidden border-y border-black/10 bg-white lg:rounded-[1.25rem] lg:border">
      <header className="flex min-h-[74px] flex-wrap items-center justify-between gap-3 border-b border-black/10 px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <Input
            value={draftName}
            onChange={(event) => setDraftName(event.target.value)}
            aria-label="Design name"
            className="h-7 max-w-[260px] border-0 bg-transparent px-0 text-[15px] font-semibold tracking-[-0.01em] shadow-none focus-visible:ring-0"
          />
          <p className="truncate text-[13px] text-[#767676]">Essential Hoodie · Adult unisex</p>
        </div>

        <div className="hidden items-center gap-7 text-[13px] text-[#8a8a8a] md:flex">
          <span className="flex items-center gap-2 text-black"><b className="font-semibold">01</b> Design</span>
          <span className="h-px w-8 bg-black/15" />
          <span className="flex items-center gap-2"><b className="font-semibold">02</b> Quantity</span>
          <span className="h-px w-8 bg-black/15" />
          <span className="flex items-center gap-2"><b className="font-semibold">03</b> Quote</span>
        </div>

        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label="Undo" disabled={history.past.length === 0} onClick={() => dispatch({ type: 'undo' })}>
            <Undo2 className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" aria-label="Redo" disabled={history.future.length === 0} onClick={() => dispatch({ type: 'redo' })}>
            <Redo2 className="h-4 w-4" />
          </Button>
          <div className="mx-1 h-5 w-px bg-black/10" />
          <Button variant="ghost" className="hidden rounded-full px-4 text-[13px] sm:inline-flex" onClick={loadDraft}>Open</Button>
          <Button className="rounded-full bg-black px-5 text-[13px] text-white hover:bg-[#2b2b2b]" onClick={saveDraft}>
            <Save className="mr-2 h-4 w-4" /> Save
          </Button>
        </div>
      </header>

      <div className="grid min-h-[760px] lg:grid-cols-[minmax(0,1fr)_390px]">
        <main className="relative flex min-h-[650px] flex-col bg-[#f5f5f7] p-4 sm:p-6 lg:p-8">
          <div className="flex items-center justify-between gap-4">
            <div className="inline-flex rounded-full border border-black/10 bg-white p-1">
              {(['front', 'back'] as StudioView[]).map((side) => (
                <button
                  key={side}
                  type="button"
                  onClick={() => { setView(side); setSelectedId(null); }}
                  className={cn(
                    'flex min-h-9 items-center gap-2 rounded-full px-4 text-[13px] font-medium capitalize transition-colors',
                    view === side ? 'bg-black text-white' : 'text-[#6e6e73] hover:text-black',
                  )}
                >
                  {side === 'front' ? <ArrowLeft className="h-3.5 w-3.5" /> : null}
                  {side}
                  {side === 'back' ? <ArrowRight className="h-3.5 w-3.5" /> : null}
                </button>
              ))}
            </div>
            <p className="hidden text-[13px] text-[#767676] sm:block">Select and drag artwork to position it</p>
          </div>

          <div className="flex flex-1 items-center justify-center py-5">
            <HoodiePreview
              document={document}
              view={view}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onMove={(id, x, y) => updateDecoration(id, { x, y }, true)}
              onGestureStart={() => { gestureStart.current = document; }}
              onGestureEnd={() => {
                if (gestureStart.current) {
                  dispatch({ type: 'checkpoint', before: gestureStart.current });
                  gestureStart.current = null;
                }
              }}
            />
          </div>

          <div className="flex items-center justify-between border-t border-black/10 pt-4 text-[12px] uppercase tracking-[0.14em] text-[#86868b]">
            <span>Essential hoodie</span>
            <span>{view} configuration</span>
          </div>
        </main>

        <aside className="border-t border-black/10 bg-white lg:max-h-[calc(100vh-96px)] lg:overflow-y-auto lg:border-l lg:border-t-0">
          <div className="divide-y divide-black/10">
            <section className="p-5 sm:p-6">
              <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#86868b]">01 · Product</p>
              <div className="mt-4 flex items-center gap-3 border-b border-black pb-4">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f5f5f7] text-black"><Shirt className="h-4 w-4" /></span>
                <span className="flex-1"><span className="block text-sm font-semibold">Essential Hoodie</span><span className="text-[13px] text-[#767676]">From AED 100</span></span>
                <Check className="h-4 w-4" />
              </div>
              <div className="flex items-center gap-3 py-4 text-[#a1a1a6]">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f5f5f7]"><Layers3 className="h-4 w-4" /></span>
                <span className="flex-1"><span className="block text-sm font-medium">Varsity Jacket</span><span className="text-[13px]">Coming next</span></span>
              </div>
            </section>

            <section className="p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div><p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#86868b]">02 · Colour</p><h2 className="mt-2 text-lg font-semibold tracking-[-0.02em]">Choose each garment area</h2></div>
                <span className="pt-7 text-[13px] text-[#767676]">{selectedGarmentColor?.label}</span>
              </div>
              <div className="mt-5 grid grid-cols-3 border-y border-black/10">
                {GARMENT_PARTS.map((part) => (
                  <button
                    key={part.id}
                    type="button"
                    onClick={() => setActivePart(part.id)}
                    className={cn('relative min-h-12 text-[13px] font-medium transition-colors', activePart === part.id ? 'text-black' : 'text-[#86868b] hover:text-black')}
                  >
                    {part.label}
                    {activePart === part.id && <span className="absolute inset-x-3 bottom-0 h-0.5 bg-black" />}
                  </button>
                ))}
              </div>
              <div className="mt-5 flex flex-wrap gap-3">
                {GARMENT_COLORS.map((color) => {
                  const isSelected = document.colors[activePart] === color.id;
                  return (
                    <button
                      key={color.id}
                      type="button"
                      aria-label={`${color.label} ${activePart}`}
                      title={color.label}
                      className={cn('relative h-10 w-10 rounded-full border-[3px] border-white ring-1 ring-black/15 transition-transform hover:scale-105', isSelected && 'ring-2 ring-black ring-offset-2')}
                      style={{ backgroundColor: color.hex }}
                      onClick={() => commit({ ...document, colors: { ...document.colors, [activePart]: color.id } })}
                    >
                      {isSelected && <Check className="absolute inset-0 m-auto h-3.5 w-3.5 text-white drop-shadow" />}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="p-5 sm:p-6">
              <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#86868b]">03 · Personalise</p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Button variant="outline" className="h-12 rounded-none border-black/15 bg-white text-sm hover:bg-[#f5f5f7]" onClick={addText}><Type className="mr-2 h-4 w-4" />Add text</Button>
                <Button variant="outline" className="h-12 rounded-none border-black/15 bg-white text-sm hover:bg-[#f5f5f7]" onClick={() => fileInputRef.current?.click()}><ImagePlus className="mr-2 h-4 w-4" />Upload logo</Button>
                <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/svg+xml" className="hidden" onChange={handleArtworkUpload} />
              </div>

              <div className="mt-6 flex items-start justify-between gap-3">
                <div><p className="text-sm font-semibold">{selectedDecoration ? 'Adjust artwork' : 'Artwork controls'}</p><p className="mt-1 text-[13px] text-[#767676]">{selectedDecoration ? `${view} print area` : 'Select artwork on the garment to edit it.'}</p></div>
                {selectedDecoration && <Button variant="ghost" size="icon" aria-label="Delete decoration" onClick={removeSelected}><Trash2 className="h-4 w-4" /></Button>}
              </div>

              {selectedDecoration ? (
                <div className="mt-5 space-y-5">
                  {selectedDecoration.kind === 'text' && (
                    <>
                      <div className="space-y-2"><Label htmlFor="decoration-text" className="text-[13px]">Text</Label><Input id="decoration-text" value={selectedDecoration.content} onChange={(event) => updateDecoration(selectedDecoration.id, { content: event.target.value })} className="h-11 rounded-none border-black/15" /></div>
                      <div className="space-y-2">
                        <Label htmlFor="font-family" className="text-[13px]">Typeface</Label>
                        <div className="relative"><select id="font-family" value={selectedDecoration.fontFamily} onChange={(event) => updateDecoration(selectedDecoration.id, { fontFamily: event.target.value })} className="h-11 w-full appearance-none rounded-none border border-black/15 bg-white px-3 pr-9 text-sm"><option value="Arial, sans-serif">Modern sans</option><option value="Georgia, serif">Collegiate serif</option><option value="Impact, sans-serif">Impact</option><option value="'Courier New', monospace">Athletic mono</option></select><ChevronDown className="pointer-events-none absolute right-3 top-3.5 h-4 w-4 text-[#86868b]" /></div>
                      </div>
                      <div className="space-y-3"><Label className="text-[13px]">Print colour</Label><div className="flex flex-wrap gap-3">{TEXT_COLORS.map((color) => <button key={color} type="button" aria-label={`Set text colour ${color}`} className={cn('h-8 w-8 rounded-full border-[3px] border-white ring-1 ring-black/15', selectedDecoration.color === color && 'ring-2 ring-black ring-offset-2')} style={{ backgroundColor: color }} onClick={() => updateDecoration(selectedDecoration.id, { color })} />)}</div></div>
                    </>
                  )}
                  <div className="space-y-3"><div className="flex items-center justify-between"><Label className="text-[13px]">Scale</Label><span className="text-[13px] tabular-nums text-[#767676]">{Math.round(selectedDecoration.scale * 100)}%</span></div><Slider value={[selectedDecoration.scale * 100]} min={35} max={180} step={5} onValueChange={([value]) => updateDecoration(selectedDecoration.id, { scale: value / 100 })} /></div>
                  <div className="space-y-3"><div className="flex items-center justify-between"><Label className="text-[13px]">Rotation</Label><span className="text-[13px] tabular-nums text-[#767676]">{selectedDecoration.rotation}°</span></div><Slider value={[selectedDecoration.rotation]} min={-30} max={30} step={1} onValueChange={([value]) => updateDecoration(selectedDecoration.id, { rotation: value })} /></div>
                  <Button variant="outline" className="w-full rounded-none border-black/15" onClick={() => updateDecoration(selectedDecoration.id, { x: 50, y: view === 'front' ? 42 : 38, scale: 0.82, rotation: 0 })}><RotateCcw className="mr-2 h-4 w-4" />Centre and reset</Button>
                </div>
              ) : (
                <div className="mt-5 border border-dashed border-black/15 px-5 py-6 text-center"><Type className="mx-auto h-5 w-5 text-[#a1a1a6]" /><p className="mt-3 text-[13px] leading-5 text-[#767676]">Add text or upload a logo, then select it on the hoodie.</p></div>
              )}
            </section>

            <section className="p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <div><p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#86868b]">04 · Quantity</p><p className="mt-1 text-[13px] text-[#767676]">Minimum 25 pieces</p></div>
                <div className="flex items-center rounded-full border border-black/15 p-1">
                  <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full" aria-label="Decrease quantity" disabled={quantity <= 25} onClick={() => setQuantity((current) => Math.max(25, current - 5))}><Minus className="h-3.5 w-3.5" /></Button>
                  <span className="w-10 text-center text-sm font-semibold tabular-nums">{quantity}</span>
                  <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full" aria-label="Increase quantity" onClick={() => setQuantity((current) => current + 5)}><Plus className="h-3.5 w-3.5" /></Button>
                </div>
              </div>
              <div className="mt-6 flex items-end justify-between border-y border-black/10 py-5"><div><p className="text-[13px] text-[#767676]">Starting estimate</p><p className="mt-1 text-[28px] font-semibold tracking-[-0.03em] tabular-nums">AED {startingEstimate.toLocaleString('en-AE')}</p></div><p className="pb-1 text-[12px] text-[#86868b]">before VAT</p></div>
              <p className="mt-4 text-[12px] leading-5 text-[#86868b]">Final pricing is confirmed after fabric, decoration method and artwork review.</p>
              <Button className="mt-5 h-12 w-full rounded-full bg-black text-white hover:bg-[#2b2b2b]" onClick={() => { saveDraft(); navigate('/contact-us'); }}>Request final quote<ArrowRight className="ml-2 h-4 w-4" /></Button>
              <button type="button" className="mt-3 w-full text-center text-[13px] text-[#767676] hover:text-black" onClick={resetDesign}>Reset design</button>
            </section>
          </div>
        </aside>
      </div>
    </section>
  );
};

export default DesignLabStudio;
