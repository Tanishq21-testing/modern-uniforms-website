export type StudioView = 'front' | 'back';

export type GarmentPart = 'body' | 'sleeves' | 'hood';

export type GarmentColor = 'black' | 'lightgrey' | 'red' | 'blue' | 'orange';

export type Decoration = {
  id: string;
  kind: 'text' | 'image';
  view: StudioView;
  content: string;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  color: string;
  fontFamily: string;
  fontWeight: '500' | '700' | '900';
};

export type DesignDocument = {
  colors: Record<GarmentPart, GarmentColor>;
  decorations: Decoration[];
};

