export const GRADUATION_STYLES = [
  { id: 'rally-ribbon', name: 'Rally Ribbon', number: '27', caption: 'Class of', detailLabel: 'Ribbon' },
  { id: 'script-letterman', name: 'Script Letterman', number: '2X', caption: 'Class of', detailLabel: 'Side stars' },
  { id: 'campus-arch', name: 'Campus Arch', number: '2X', caption: 'Class of', detailLabel: 'Underline' },
  { id: 'stacked-relief', name: 'Stacked Relief', number: '2027', caption: 'Class of', detailLabel: '3D shadow' },
  { id: 'commencement-cap', name: 'Commencement Cap', number: '2027', caption: 'Class of', detailLabel: 'Cap & tassel' },
  { id: 'senior-track', name: 'Senior Track', number: '27', caption: 'Seniors', detailLabel: 'Track stripes' },
] as const;

export type GraduationStyle = typeof GRADUATION_STYLES[number];
export const GRADUATION_DETAIL_COLOR = '#214B9B';
export const GRADUATION_CAPTION_LIMIT = 18;
export const GRADUATION_NUMBER_LIMIT = 4;

type MarkProps = {
  style: GraduationStyle;
  number?: string;
  caption?: string;
  fill: string;
  outline: string;
  lettering: string;
  detail: string;
};

export function GraduationMark({ style, number, caption, fill, outline, lettering, detail }: MarkProps) {
  const archId = useId();
  const digits = (number ?? style.number).toUpperCase().replace(/[^0-9X]/g, '').slice(0, GRADUATION_NUMBER_LIMIT);
  const wording = (caption ?? style.caption).trim().slice(0, GRADUATION_CAPTION_LIMIT);
  const block = "'Graduate', 'Arial Black', sans-serif";
  const script = "'Lobster', 'Bree Serif', Georgia, serif";
  const condensed = "'Oswald', 'Arial Narrow', sans-serif";
  const numberMark = (value: string, x: number, y: number, size: number, width: number, depth = false) => {
    if (!value) return null;
    return <g textAnchor="middle" fontFamily={block} fontSize={size} strokeLinejoin="round" paintOrder="stroke fill">
      {depth && <text x={x + 6} y={y + 7} textLength={width} lengthAdjust="spacingAndGlyphs" fill={detail} stroke={detail} strokeWidth="4">{value}</text>}
      <text x={x} y={y} textLength={width} lengthAdjust="spacingAndGlyphs" fill={fill} stroke={outline} strokeWidth="5">{value}</text>
    </g>;
  };
  const words = (x: number, y: number, size: number, width: number, family = condensed) => wording && <text
    x={x} y={y} textAnchor="middle" fontFamily={family} fontSize={size} fontWeight="700"
    textLength={Math.min(width, wording.length * size * 0.53)} lengthAdjust="spacingAndGlyphs" fill={lettering}
  >{wording}</text>;
  const wideNumber = Math.min(147, digits.length * 65);
  const split = digits.length > 2;
  const top = digits.slice(0, -2);
  const bottom = digits.slice(-2);
  const star = 'M0 -10 2.8 -2.8 10 0 2.8 2.8 0 10 -2.8 2.8 -10 0 -2.8 -2.8Z';

  return <svg className="art-mark" viewBox="0 0 180 156" aria-hidden="true" focusable="false">
    {style.id === 'rally-ribbon' && <>
      {numberMark(digits, 90, 133, 124, wideNumber)}
      <g transform="rotate(-9 90 79)">
        <path d="M6 62H174L166 79 174 96H6L14 79Z" fill={detail}/>
        <path d="M21 67H159M21 91H159" stroke={outline} strokeWidth="1.5"/>
        {words(90, 85, 20, 134)}
      </g>
    </>}
    {style.id === 'script-letterman' && <>
      {numberMark(digits, 90, 132, 98, Math.min(132, digits.length * 62))}
      {words(90, 48, 39, 149, script)}
      <path d={star} transform="translate(16 60) scale(.65)" fill={detail}/>
      <path d={star} transform="translate(165 53) scale(.8)" fill={detail}/>
    </>}
    {style.id === 'campus-arch' && <>
      <defs><path id={archId} d="M13 47Q90 16 167 47"/></defs>
      {wording && <text fill={lettering} fontFamily={condensed} fontSize="24" fontWeight="700" textAnchor="middle">
        <textPath href={`#${archId}`} startOffset="50%" textLength={Math.min(144, wording.length * 13)} lengthAdjust="spacingAndGlyphs">{wording.toUpperCase()}</textPath>
      </text>}
      {numberMark(digits, 90, 121, 97, wideNumber)}
      <path d="M31 134Q90 151 149 134" fill="none" stroke={detail} strokeWidth="5" strokeLinecap="round"/>
      <path d="M51 143Q90 152 129 143" fill="none" stroke={detail} strokeWidth="2" strokeLinecap="round"/>
    </>}
    {style.id === 'stacked-relief' && <>
      {split && numberMark(top, 72, 62, 68, top.length * 39, true)}
      {numberMark(bottom, split ? 106 : 87, split ? 130 : 112, split ? 71 : 108, bottom.length * (split ? 43 : 64), true)}
      <g transform="rotate(-10 89 80)">
        {words(89, split ? 86 : 38, split ? 29 : 32, 148, script)}
      </g>
    </>}
    {style.id === 'commencement-cap' && <>
      <g fill={detail}>
        <path d="m113 30 27-15 28 13-26 15Z"/>
        <path d="M126 40v10q16 7 30-3V38l-14 8Z"/>
        <path d="M164 31v19" stroke={detail} strokeWidth="2"/>
        <path d="m164 44-3 8h6Z"/>
      </g>
      {words(63, 45, 22, 98)}
      {split && numberMark(top, 81, 91, 56, top.length * 39)}
      {numberMark(bottom, split ? 99 : 90, 142, split ? 60 : 98, bottom.length * (split ? 44 : 60))}
    </>}
    {style.id === 'senior-track' && <>
      {words(90, 47, 40, 155, script)}
      {numberMark(digits, 90, 129, 96, wideNumber)}
      <path d="M27 144h104l10-6M43 150h91l10-6M143 144l10-6M147 149l10-6" fill="none" stroke={detail} strokeWidth="2.8" strokeLinecap="round"/>
    </>}
  </svg>;
}
import { useId } from 'react';

