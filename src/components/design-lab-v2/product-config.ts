import type { GarmentColor, GarmentPart, StudioView } from './types';

export const GARMENT_COLORS: Array<{
  id: GarmentColor;
  label: string;
  hex: string;
}> = [
  { id: 'black', label: 'Midnight', hex: '#17191d' },
  { id: 'lightgrey', label: 'Cloud', hex: '#c9cbd0' },
  { id: 'red', label: 'Crimson', hex: '#a71d31' },
  { id: 'blue', label: 'Royal blue', hex: '#174ea6' },
  { id: 'orange', label: 'Burnt orange', hex: '#c7561d' },
];

export const GARMENT_PARTS: Array<{ id: GarmentPart; label: string }> = [
  { id: 'body', label: 'Body' },
  { id: 'sleeves', label: 'Sleeves' },
  { id: 'hood', label: 'Hood' },
];

export const PRINT_ZONES: Record<StudioView, {
  left: string;
  top: string;
  width: string;
  height: string;
}> = {
  front: { left: '34%', top: '25%', width: '32%', height: '39%' },
  back: { left: '29%', top: '22%', width: '42%', height: '45%' },
};

export const TEXT_COLORS = [
  '#ffffff',
  '#121417',
  '#f2c94c',
  '#a71d31',
  '#174ea6',
];

export const STORAGE_BASE_URL =
  'https://hpwyafqbadlkschxnple.supabase.co/storage/v1/object/public/uniformconnect/Design%20Lab';

export const getHoodieLayerUrl = (
  part: GarmentPart,
  color: GarmentColor,
) => {
  const normalizedColor = color === 'lightgrey' ? 'lightgrey' : color;
  const partName = part === 'body' ? 'Body' : part === 'sleeves' ? 'Sleeves' : 'Hood';
  return `${STORAGE_BASE_URL}/${partName}-Hoodie-${normalizedColor}.png`;
};

