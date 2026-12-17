import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { GraduationMark, GRADUATION_STYLES, GRADUATION_CAPTION_LIMIT, GRADUATION_DETAIL_COLOR, GRADUATION_NUMBER_LIMIT } from './GraduationArt';
import type { GraduationStyle } from './GraduationArt';
import { clearArtworkBackground } from './uploadBackground';
import { getVarsityPhotoMask, VARSITY_PHOTO_ZONES } from './varsityPhotoMask';
import { useNavigate } from 'react-router-dom';
import OrderCheckout from './OrderCheckout';

type Panel='color'|'designs'|'features'|null;
type View='front'|'left'|'back'|'right'|'detail';
type PreviewMode='studio'|'editable';
type Product='hoodie'|'varsity'|'tshirt'|'sweater';
type HoodieZone='body'|'sleeves'|'hood'|'trim';
type TShirtZone='body'|'sleeves'|'trim';
type SweaterZone='body'|'sleeves'|'trim';
type VarsityZone='body'|'sleeves'|'ribOuter'|'ribInner'|'buttons'|'pockets'|'lining';
type Zone=HoodieZone|TShirtZone|SweaterZone|VarsityZone;
type Placement='right-chest'|'left-chest'|'left-sleeve'|'back-center'|'right-sleeve'|'inside-lining';
type NameNumberFont='winner'|'varsity'|'oswald'|'brando'|'lobster'|'impact';
type OutlineWidth=0|2|4;
type Decoration={id:string;kind:'text'|'art'|'upload'|'name-number'|'initials';value:string;name:string;customText?:string;artCaption?:string;detailColor?:string;uploadAlternate?:string;backgroundRemoved?:boolean;font?:NameNumberFont;outlineWidth?:OutlineWidth;placement:Placement;color:string;secondaryColor?:string;accentColor?:string;x:number;y:number;scale:number;rotation:number;flipX:boolean;flipY:boolean};
type Design={product:Product;body:string;sleeves:string;hood:string;trim:string;ribOuter:string;ribInner:string;buttons:string;pockets:string;lining:string;ribStyle:'plain'|'stripes';quantity:number;view:View;quiltedLining:boolean;insidePocket:boolean;decorations:Decoration[]};
type ArtCategory='Graduation'|'Varsity'|'Sports'|'Symbols'|'Music';
type ArtDefinition={id:string;name:string;category:ArtCategory;defaultText?:string;editableLabel?:string;layers?:2|3;palette?:{primary:string;secondary:string;accent:string};graduation?:GraduationStyle};

const VIEWS:{id:View;label:string}[]=[{id:'front',label:'Front'},{id:'left',label:'Left'},{id:'back',label:'Back'},{id:'right',label:'Right'},{id:'detail',label:'Details'}];
const COLORS=[{name:'Jet black',hex:'#171717'},{name:'Warm white',hex:'#F0F0ED'},{name:'Stone grey',hex:'#98989A'},{name:'Forest',hex:'#214B3B'},{name:'Cobalt',hex:'#214B9B'},{name:'Oxblood',hex:'#7F1D2D'},{name:'Burnt orange',hex:'#C65F2A'},{name:'Mustard',hex:'#D09B28'}];
const HOODIE_ZONES:{id:HoodieZone;label:string;hint:string}[]=[{id:'body',label:'Hoodie body',hint:'Main fleece panel'},{id:'sleeves',label:'Sleeves',hint:'Left & right sleeves'},{id:'hood',label:'Hood',hint:'Outer hood panel'},{id:'trim',label:'Rib & drawstrings',hint:'Cuffs, waistband & cords'}];
const TSHIRT_ZONES:{id:TShirtZone;label:string;hint:string}[]=[{id:'body',label:'T-shirt body',hint:'Main jersey panel & collar'},{id:'sleeves',label:'Sleeves',hint:'Left & right short sleeves'}];
const SWEATER_ZONES:{id:SweaterZone;label:string;hint:string}[]=[{id:'body',label:'Sweater body',hint:'Main fleece panel'},{id:'sleeves',label:'Long sleeves',hint:'Left & right sleeve panels'},{id:'trim',label:'Rib trim',hint:'Collar, cuffs & waistband'}];
const VARSITY_ZONES:{id:VarsityZone;label:string;hint:string}[]=[{id:'body',label:'Jacket body',hint:'Faux leather shell'},{id:'sleeves',label:'Sleeves',hint:'Left & right sleeves'},{id:'ribOuter',label:'Rib outer',hint:'Collar, cuffs & waistband'},{id:'ribInner',label:'Rib inner stripe',hint:'Two supporting stripes'},{id:'buttons',label:'Buttons',hint:'Front snap buttons'},{id:'pockets',label:'Pocket trim',hint:'Front pocket openings'},{id:'lining',label:'Inside lining',hint:'Interior color'}];
const PLACEMENTS:{id:Placement;label:string;view:View;x:number;y:number;extra?:string}[]=[
 {id:'right-chest',label:'Chest right',view:'front',x:39,y:39},{id:'left-chest',label:'Chest left',view:'front',x:61,y:39},
 {id:'back-center',label:'Back center',view:'back',x:50,y:43},
 {id:'left-sleeve',label:'Sleeve left',view:'left',x:32,y:44},{id:'right-sleeve',label:'Sleeve right',view:'right',x:68,y:44},
 {id:'inside-lining',label:'Inside lining',view:'detail',x:56,y:49,extra:'+AED 15'}];
const DEFAULT_PLACEMENT_BY_VIEW:Record<View,Placement>={front:'left-chest',left:'left-sleeve',back:'back-center',right:'right-sleeve',detail:'inside-lining'};
// Alternate-view anchors are measured against the contained photo, not the
// preview wrapper, which can have different letterboxing on mobile and in PDFs.
const ART_PHOTO_GEOMETRY:Record<Product,{aspect:number;nearChest:number;farChest:number;sleeveX:number;sleeveY:number}>={
 hoodie:{aspect:1312/1199,nearChest:48,farChest:64,sleeveX:19,sleeveY:44},
 varsity:{aspect:1448/1086,nearChest:51,farChest:64,sleeveX:24,sleeveY:43},
 tshirt:{aspect:1199/1312,nearChest:47,farChest:64,sleeveX:14,sleeveY:37},
 sweater:{aspect:1,nearChest:49,farChest:65,sleeveX:17,sleeveY:42}
};
type ArtProjection={x:number;y:number;aspect:number;zoom:number;scaleX:number;scaleY:number;offsetX:number;offsetY:number};
function artProjection(product:Product,view:View,placement:Placement):ArtProjection|null{
 const {aspect,nearChest,farChest,sleeveX,sleeveY}=ART_PHOTO_GEOMETRY[product];
 if((view==='left'||view==='right')&&(placement==='right-chest'||placement==='left-chest')){
  const isNear=(placement==='right-chest')===(view==='left');
  const x=isNear?nearChest:farChest;
  return {x:view==='left'?x:100-x,y:37,aspect,zoom:product==='hoodie'?.93:1,scaleX:isNear?.75:.52,scaleY:.84,offsetX:.45,offsetY:.85};
 }
 if((view==='front'||view==='back')&&(placement==='left-sleeve'||placement==='right-sleeve')){
  const atLeft=(placement==='left-sleeve')===(view==='front');
  return {x:atLeft?sleeveX:100-sleeveX,y:sleeveY,aspect,zoom:1,scaleX:.53,scaleY:.78,offsetX:.16,offsetY:product==='tshirt'?.42:.85};
 }
 return null;
}
const photoPosition=(offset:number,projection:ArtProjection,axis:'x'|'y')=>{
 const {aspect,zoom}=projection;
 const imageSize=axis==='x'?`min(100cqw, calc(100cqh * ${aspect}))`:`min(100cqh, calc(100cqw / ${aspect}))`;
 return `calc(50% + ${(offset-50)*zoom/100} * ${imageSize})`;
};
const MAX_UPLOAD_BYTES=15*1024*1024;
const UPLOAD_ACCEPT='.jpg,.jpeg,.png,.heic,.heif,.pdf,image/jpeg,image/png,image/heic,image/heif,application/pdf';
const CLASS_PALETTE={primary:'#171717',secondary:'#98989A',accent:'#F0F0ED'};
const NAME_NUMBER_FONTS:{id:NameNumberFont;label:string;family:string}[]=[
 {id:'winner',label:'Winner',family:"'Alfa Slab One','Graduate','Arial Black',sans-serif"},
 {id:'varsity',label:'Varsity',family:"'Graduate','Arial Black',sans-serif"},
 {id:'oswald',label:'Oswald Bold',family:"'Oswald','Arial Narrow',sans-serif"},
 {id:'brando',label:'Brando',family:"'Bree Serif',Georgia,serif"},
 {id:'lobster',label:'Lobster',family:"'Lobster',cursive"},
 {id:'impact',label:'Impact',family:"Impact,'Anton','Arial Black',sans-serif"},
];
const nameNumberFontFamily=(font?:NameNumberFont)=>NAME_NUMBER_FONTS.find(option=>option.id===(font??'varsity'))?.family??NAME_NUMBER_FONTS[0].family;
const ARTWORKS:ArtDefinition[]=[
 ...GRADUATION_STYLES.map((graduation):ArtDefinition=>({
  id:graduation.id,name:graduation.name,category:'Graduation',defaultText:graduation.number,graduation,
  palette:{primary:'#253042',secondary:'#F0F0ED',accent:graduation.id==='rally-ribbon'?'#F0F0ED':'#5574A0'}
 })),
 {id:'class-arch',name:'Class Of Arch',category:'Graduation',defaultText:'2027',editableLabel:'Class year',layers:3,palette:CLASS_PALETTE},
 {id:'heritage-year',name:'Heritage Year',category:'Graduation',defaultText:'2027',editableLabel:'Class year',layers:3,palette:CLASS_PALETTE},
 {id:'twenty-x',name:'Twenty X',category:'Graduation',defaultText:'2027',editableLabel:'Class year',layers:3,palette:CLASS_PALETTE},
 {id:'block-class',name:'Block Class',category:'Graduation',defaultText:'2027',editableLabel:'Class year',layers:3,palette:CLASS_PALETTE},
 {id:'script-stack',name:'Script Stack',category:'Graduation',defaultText:'2027',editableLabel:'Class year',layers:3,palette:CLASS_PALETTE},
 {id:'cap-year',name:'Cap & Year',category:'Graduation',defaultText:'2027',editableLabel:'Class year',layers:3,palette:CLASS_PALETTE},
 {id:'senior-sweep',name:'Senior Sweep',category:'Graduation',defaultText:'2027',editableLabel:'Senior year',layers:3,palette:CLASS_PALETTE},
 {id:'senior-stack',name:'Senior Stack',category:'Graduation',defaultText:'2027',editableLabel:'Senior year',layers:3,palette:CLASS_PALETTE},
 {id:'graduate-seal',name:'Graduate Seal',category:'Graduation',defaultText:'2027',editableLabel:'Class year',layers:3,palette:CLASS_PALETTE},
 {id:'alumni-laurel',name:'Alumni Laurel',category:'Graduation',defaultText:'FORM',editableLabel:'School initials'},
 {id:'varsity-monogram',name:'Varsity Monogram',category:'Varsity',defaultText:'FD',editableLabel:'Team initials'},
 {id:'athletic-wings',name:'Athletic Wings',category:'Varsity'},
 {id:'campus-shield',name:'Campus Shield',category:'Varsity',defaultText:'FD',editableLabel:'Team initials'},
 {id:'club-pennant',name:'Club Pennant',category:'Varsity',defaultText:'FORM',editableLabel:'Club name'},
 {id:'champion-star',name:'Champion Star',category:'Sports'},
 {id:'ball-club',name:'Ball Club',category:'Sports'},
 {id:'track-bolt',name:'Track Bolt',category:'Sports'},
 {id:'number-block',name:'Block Number',category:'Sports',defaultText:'26',editableLabel:'Player number'},
 {id:'sun-burst',name:'Sun Burst',category:'Symbols'},
 {id:'heart-flame',name:'Heart Flame',category:'Symbols'},
 {id:'lucky-clover',name:'Lucky Clover',category:'Symbols'},
 {id:'mountain-mark',name:'Mountain Mark',category:'Symbols'},
 {id:'vinyl-club',name:'Vinyl Club',category:'Music'},
 {id:'sound-wave',name:'Sound Wave',category:'Music'},
] as const;
const ART_CATEGORIES=['All','Graduation','Varsity','Sports','Symbols','Music'] as const;
const LEGACY_ART_IDS:Record<string,string>={'✦':'sun-burst','◆':'campus-shield','●':'vinyl-club','⬢':'graduate-seal','A':'varsity-monogram','F':'varsity-monogram','M':'varsity-monogram','73':'number-block','◉':'ball-club','⌗':'sound-wave','▶':'club-pennant','★':'champion-star','✿':'lucky-clover','☀':'sun-burst','♣':'lucky-clover','▲':'mountain-mark','ϟ':'track-bolt','♥':'heart-flame','♛':'graduate-seal','➜':'athletic-wings','♫':'vinyl-club','♯':'sound-wave','◎':'vinyl-club','≋':'sound-wave'};
const PHOTO_PREVIEWS:Record<Product,Record<View,string>>={
 hoodie:{front:'/assets/product/hoodie-front-v1.png',back:'/assets/product/hoodie-back-v1.png',left:'/assets/product/hoodie-left-v1.png',right:'/assets/product/hoodie-left-v1.png',detail:'/assets/product/hoodie-front-v1.png'},
 varsity:{front:'/assets/product/varsity-front-v1.png',back:'/assets/product/varsity-back-v1.png',left:'/assets/product/varsity-left-v1.png',right:'/assets/product/varsity-left-v1.png',detail:'/assets/product/varsity-front-v1.png'},
 tshirt:{front:'',back:'',left:'',right:'',detail:''},
 sweater:{front:'',back:'',left:'',right:'',detail:''}
};
const HOODIE_TINTABLE_PREVIEWS={front:'/assets/product/hoodie-neutral-front-v1.png',back:'/assets/product/hoodie-neutral-back-v1.png',left:'/assets/product/hoodie-left-v1.png',right:'/assets/product/hoodie-left-v1.png'} as const;
const VARSITY_PHOTO_PREVIEWS={front:'/assets/product/varsity-front-v1.png',back:'/assets/product/varsity-back-v1.png',left:'/assets/product/varsity-left-v1.png',right:'/assets/product/varsity-left-v1.png'} as const;
const TSHIRT_PHOTO_PREVIEWS={front:'/assets/product/tshirt-neutral-front-v1.png',back:'/assets/product/tshirt-neutral-back-v1.png',left:'/assets/product/tshirt-neutral-left-v1.png',right:'/assets/product/tshirt-neutral-right-v1.png'} as const;
const SWEATER_PHOTO_PREVIEWS={front:'/assets/product/sweater-neutral-front-v1.png',back:'/assets/product/sweater-neutral-back-v1.png',left:'/assets/product/sweater-neutral-left-v1.png',right:'/assets/product/sweater-neutral-right-v1.png'} as const;
const PRODUCTS:Record<Product,{code:string;name:string;shortName:string;production:string;source:string}>={
 hoodie:{code:'H2001',name:'Heavyweight Pullover Hoodie',shortName:'Pullover Hoodie',production:'4–6 weeks',source:'https://www.printful.com/custom/mens/hoodies'},
 varsity:{code:'R1043',name:'Faux Leather Letterman Jacket',shortName:'Varsity Jacket',production:'4–6 weeks',source:'https://www.reformclothing.com/us/products/custom-letterman-jackets/faux-leather-letterman-jacket'},
 tshirt:{code:'T1001',name:'Premium Custom Crewneck T-Shirt',shortName:'Custom T-Shirt',production:'4–6 weeks',source:'https://www.printful.com/custom/mens/t-shirts'},
 sweater:{code:'S2001',name:'Premium Crewneck Sweater',shortName:'Crewneck Sweater',production:'4–6 weeks',source:'https://www.printful.com/custom/mens/sweatshirts'}
};

type PreparedUpload={value:string;uploadAlternate?:string;backgroundRemoved?:boolean};
const prepareUploadCanvas=(canvas:HTMLCanvasElement,context:CanvasRenderingContext2D,preserveTransparency=false):PreparedUpload=>{
 const original=canvas.toDataURL(preserveTransparency?'image/png':'image/webp',.9);
 const pixels=context.getImageData(0,0,canvas.width,canvas.height);
 if(!clearArtworkBackground(pixels))return{value:original};
 context.putImageData(pixels,0,0);
 return{value:canvas.toDataURL('image/png'),uploadAlternate:original,backgroundRemoved:true};
};
const drawImageBlob=async(blob:Blob,preserveTransparency=false)=>{
 const bitmap=await createImageBitmap(blob);
 try{
  const ratio=Math.min(1,1200/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*ratio));
  canvas.height=Math.max(1,Math.round(bitmap.height*ratio));
  const context=canvas.getContext('2d',{willReadFrequently:true});
  if(!context)throw new Error('Could not prepare this image');
  context.drawImage(bitmap,0,0,canvas.width,canvas.height);
  return prepareUploadCanvas(canvas,context,preserveTransparency);
 }finally{bitmap.close()}
};
const prepareUpload=async(file:File)=>{
 if(file.size>MAX_UPLOAD_BYTES)throw new Error('Please choose a file under 15 MB');
 const extension=file.name.split('.').pop()?.toLowerCase()??'';const accepted=['jpg','jpeg','png','heic','heif','pdf'];if(!accepted.includes(extension))throw new Error('Use a JPG, PNG, HEIC, HEIF, or PDF file');
 if(extension==='pdf'||file.type==='application/pdf'){
  const pdfjs=await import('pdfjs-dist');
  const worker=await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc=worker.default;
  const loading=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer())});
  try{
   const pdf=await loading.promise;
   const page=await pdf.getPage(1);
   const original=page.getViewport({scale:1});
   const viewport=page.getViewport({scale:Math.min(2,1200/Math.max(original.width,original.height))});
   const canvas=document.createElement('canvas');
   canvas.width=Math.ceil(viewport.width);
   canvas.height=Math.ceil(viewport.height);
   const context=canvas.getContext('2d',{willReadFrequently:true});
   if(!context)throw new Error('Could not render this PDF');
   await page.render({canvas,canvasContext:context,viewport}).promise;
   return prepareUploadCanvas(canvas,context);
  }finally{await loading.destroy()}
 }
 if(['heic','heif'].includes(extension)||file.type==='image/heic'||file.type==='image/heif'){
  const heic2any=(await import('heic2any')).default;const converted=await heic2any({blob:file,toType:'image/png',quality:.92});return drawImageBlob(Array.isArray(converted)?converted[0]:converted,true);
 }
 return drawImageBlob(file,extension==='png');
};

const getQueryColor=(key:string,fallback:string)=>{const value=new URLSearchParams(location.search).get(key);return value&&/^#[0-9a-f]{6}$/i.test(value)?value:fallback};
const DEFAULT_VARSITY_COLORS:Record<VarsityZone,string>={
 body:'#171717',sleeves:'#98989A',ribOuter:'#98989A',ribInner:'#171717',
 buttons:'#F0F0ED',pockets:'#F0F0ED',lining:'#171717'
};
const defaultDesign=():Design=>{const defaults=DEFAULT_VARSITY_COLORS;const body=getQueryColor('primary',defaults.body);const trim=getQueryColor('trim','#F0F0ED');return{product:'hoodie',body,sleeves:getQueryColor('secondary',defaults.sleeves),hood:getQueryColor('hood',body),trim,ribOuter:getQueryColor('ribOuter',defaults.ribOuter),ribInner:getQueryColor('ribInner',defaults.ribInner),buttons:getQueryColor('buttons',defaults.buttons),pockets:getQueryColor('pockets',defaults.pockets),lining:getQueryColor('lining',defaults.lining),ribStyle:new URLSearchParams(location.search).get('ribStyle')==='plain'?'plain':'stripes',quantity:25,view:'front',quiltedLining:false,insidePocket:true,decorations:[]}};
const normalize=(item:Partial<Decoration>&{id:string;value:string}):Decoration=>{
 const legacy=item.placement===('back' as Placement)?'back-center':item.placement;
 const placement=(PLACEMENTS.some(p=>p.id===legacy)?legacy:'left-chest') as Placement; const base=PLACEMENTS.find(p=>p.id===placement)!;
 const kind=item.kind==='text'||item.kind==='upload'||item.kind==='name-number'||item.kind==='initials'?item.kind:'art';const value=kind==='art'?(LEGACY_ART_IDS[item.value]??item.value):item.value;const art=ARTWORKS.find(a=>a.id===value);
 return{id:item.id,kind,value,name:art?.name??item.name??(kind==='text'?'Custom text':kind==='upload'?'Uploaded artwork':kind==='name-number'?'Custom name & number':kind==='initials'?'Custom initials':'Artwork'),customText:item.customText??art?.defaultText,artCaption:item.artCaption,detailColor:item.detailColor,uploadAlternate:kind==='upload'?item.uploadAlternate:undefined,backgroundRemoved:kind==='upload'?item.backgroundRemoved:undefined,font:item.font??(kind==='initials'?'winner':'varsity'),outlineWidth:item.outlineWidth??(kind==='text'?0:2),placement,color:item.color??art?.palette?.primary??'#F4F1E8',secondaryColor:item.secondaryColor??art?.palette?.secondary??'#98989A',accentColor:item.accentColor??art?.palette?.accent??'#F0F0ED',x:item.x??base.x,y:item.y??base.y,scale:item.scale??1,rotation:item.rotation??0,flipX:item.flipX??false,flipY:item.flipY??false};
};
const initialDesign=():Design=>{try{const saved=localStorage.getItem('form-division-design');if(!saved)return defaultDesign();const parsed=JSON.parse(saved) as Partial<Design>&{ribCenter?:string};if(!parsed.body||!parsed.sleeves||!Array.isArray(parsed.decorations))return defaultDesign();const current={...parsed};delete current.ribCenter;return{...defaultDesign(),...current,quantity:Math.max(25,parsed.quantity??25),decorations:parsed.decorations.map(i=>normalize(i as Decoration))}}catch{return defaultDesign()}};

const Icon=({name}:{name:'back'|'undo'|'redo'|'drop'|'shirt'|'plus'|'save'|'cart'|'help'|'minus'})=>{
 const paths:Record<string,React.ReactNode>={back:<><path d="m15 18-6-6 6-6"/><path d="M9 12h10"/></>,undo:<><path d="M9 7 4 12l5 5"/><path d="M4 12h9a6 6 0 0 1 6 6"/></>,redo:<><path d="m15 7 5 5-5 5"/><path d="M20 12h-9a6 6 0 0 0-6 6"/></>,drop:<path d="M12 3s6 6.3 6 11a6 6 0 0 1-12 0c0-4.7 6-11 6-11Z"/>,shirt:<path d="m8 4-5 3 2 5 3-1v9h8v-9l3 1 2-5-5-3a5 5 0 0 1-8 0Z"/>,plus:<><circle cx="12" cy="12" r="8"/><path d="M12 8v8M8 12h8"/></>,save:<><path d="M5 4h12l2 2v14H5Z"/><path d="M8 4v6h8V4M8 20v-6h8v6"/></>,cart:<><path d="M3 4h2l2 11h10l2-7H6"/><circle cx="9" cy="19" r="1"/><circle cx="17" cy="19" r="1"/></>,help:<><circle cx="12" cy="12" r="9"/><path d="M9.8 9a2.3 2.3 0 1 1 3.4 2c-.8.5-1.2 1-1.2 2M12 17h.01"/></>,minus:<path d="M6 12h12"/>};
 return <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
};
const Logo=()=> <div className="brand"><span className="brand-mark"><i/><i/><i/></span><span><b>UniformConnect</b><small>CUSTOM UNIFORM STUDIO</small></span></div>;
const BASE_PRICE:Record<Product,number>={hoodie:120,varsity:175,tshirt:75,sweater:95};
const artworkSurchargeFor=(count:number)=>Math.max(0,Math.ceil(count/2)-1)*15;
const displayColor=(hex:string)=>COLORS.find(c=>c.hex.toLowerCase()===hex.toLowerCase())?.name??hex;

function ArtMark({id,label,caption,detail=GRADUATION_DETAIL_COLOR,primary='#242424',secondary='#8A8A8A',accent='#F2F0E8'}:{id:string;label?:string;caption?:string;detail?:string;primary?:string;secondary?:string;accent?:string}){
 const art=ARTWORKS.find(a=>a.id===id);
 if(art?.graduation)return <GraduationMark style={art.graduation} number={label} caption={caption} fill={primary} outline={secondary} lettering={accent} detail={detail}/>;
 const copy=(label||art?.defaultText||'').toUpperCase().slice(0,10);
 const shortYear=copy.slice(-2);const firstYear=copy.slice(0,Math.max(0,copy.length-2));
 const textStyle={fontFamily:'Arial Black, Arial, sans-serif',fontWeight:900} as const;
 const artStyle={color:primary,'--art-secondary':secondary,'--art-accent':accent} as React.CSSProperties;
 const svg=(content:React.ReactNode)=><svg className="art-mark" style={artStyle} viewBox="0 0 160 110" aria-hidden="true" focusable="false">{content}</svg>;
 switch(id){
  case'class-arch':return svg(<><path d="M25 37Q80 2 135 37" fill="none" stroke="var(--art-accent)" strokeWidth="4"/><text x="80" y="30" textAnchor="middle" fill="var(--art-secondary)" fontSize="18" letterSpacing="3" style={textStyle}>CLASS OF</text><text x="80" y="79" textAnchor="middle" fill="currentColor" stroke="var(--art-accent)" strokeWidth="1.5" paintOrder="stroke" fontSize="46" letterSpacing="-2" style={textStyle}>{copy}</text><path d="M28 91h104M43 100h74" stroke="var(--art-secondary)" strokeWidth="4"/><path d="m17 66 4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1Z" fill="var(--art-accent)"/></>);
  case'heritage-year':return svg(<><text x="80" y="85" textAnchor="middle" fill="currentColor" stroke="var(--art-accent)" strokeWidth="5" paintOrder="stroke" fontSize="83" letterSpacing="-8" style={textStyle}>{shortYear}</text><path d="M14 48 146 34l3 28L17 76Z" fill="var(--art-secondary)" stroke="var(--art-accent)" strokeWidth="2"/><text x="81" y="61" transform="rotate(-6 81 61)" textAnchor="middle" fill="var(--art-accent)" fontSize="13" letterSpacing="4" style={textStyle}>CLASS OF</text></>);
  case'twenty-x':return svg(<><text x="80" y="91" textAnchor="middle" fill="currentColor" stroke="var(--art-accent)" strokeWidth="5" paintOrder="stroke" fontSize="82" letterSpacing="-9" style={textStyle}>{`${shortYear[0]||'2'}X`}</text><path d="M23 22h51l8 13-8 13H23l10-13Z" fill="var(--art-secondary)" stroke="var(--art-accent)" strokeWidth="2"/><text x="51" y="39" textAnchor="middle" fill="var(--art-accent)" fontSize="10" style={textStyle}>TWENTY</text><path d="m120 22 8 8 12-2-6 11 6 11-12-2-8 9-1-13-12-5 12-5Z" fill="var(--art-secondary)"/></>);
  case'block-class':return svg(<><text x="80" y="36" textAnchor="middle" fill="var(--art-secondary)" fontSize="19" letterSpacing="2" style={textStyle}>CLASS OF</text><text x="80" y="96" textAnchor="middle" fill="currentColor" stroke="var(--art-accent)" strokeWidth="7" paintOrder="stroke" fontSize="77" letterSpacing="-9" style={textStyle}>{`${shortYear[0]||'2'}X`}</text><path d="m75 61 8 10 8-10v21H75Z" fill="var(--art-secondary)"/></>);
  case'script-stack':return svg(<><text x="53" y="58" textAnchor="middle" fill="currentColor" stroke="var(--art-accent)" strokeWidth="3" paintOrder="stroke" fontSize="58" style={textStyle}>{firstYear||'20'}</text><text x="107" y="101" textAnchor="middle" fill="currentColor" stroke="var(--art-accent)" strokeWidth="3" paintOrder="stroke" fontSize="58" style={textStyle}>{shortYear}</text><text x="80" y="72" transform="rotate(-12 80 72)" textAnchor="middle" fill="var(--art-secondary)" stroke="var(--art-accent)" strokeWidth="1" paintOrder="stroke" fontSize="29" style={{fontFamily:'Brush Script MT, cursive',fontWeight:700}}>Class of</text><path d="M23 78c36 12 74 9 117-7" fill="none" stroke="var(--art-secondary)" strokeWidth="4"/></>);
  case'cap-year':return svg(<><text x="80" y="89" textAnchor="middle" fill="currentColor" stroke="var(--art-accent)" strokeWidth="4" paintOrder="stroke" fontSize="67" letterSpacing="-6" style={textStyle}>{copy}</text><path d="m80 5 41 17-41 17-41-17Zm26 24v24M53 31v15c14 10 40 10 54 0V31" fill="var(--art-secondary)" stroke="var(--art-accent)" strokeWidth="2" strokeLinejoin="round"/><text x="80" y="107" textAnchor="middle" fill="var(--art-secondary)" fontSize="10" letterSpacing="5" style={textStyle}>CLASS OF</text></>);
  case'senior-sweep':return svg(<><text x="80" y="39" textAnchor="middle" fill="var(--art-secondary)" stroke="var(--art-accent)" strokeWidth="1" paintOrder="stroke" fontSize="34" style={{fontFamily:'Brush Script MT, cursive',fontWeight:700}}>Seniors</text><path d="M25 43c36 10 72 9 110-5" fill="none" stroke="var(--art-accent)" strokeWidth="5"/><text x="80" y="95" textAnchor="middle" fill="currentColor" stroke="var(--art-accent)" strokeWidth="5" paintOrder="stroke" fontSize="71" letterSpacing="-7" style={textStyle}>{shortYear}</text></>);
  case'senior-stack':return svg(<><text x="80" y="28" textAnchor="middle" fill="var(--art-secondary)" fontSize="18" letterSpacing="7" style={textStyle}>SENIOR</text><text x="80" y="76" textAnchor="middle" fill="currentColor" stroke="var(--art-accent)" strokeWidth="2" paintOrder="stroke" fontSize="52" letterSpacing="-3" style={textStyle}>{copy}</text><path d="M27 87h106" stroke="var(--art-secondary)" strokeWidth="7"/><path d="m18 18 4 8 8 1-6 6 2 8-8-4-8 4 2-8-6-6 8-1Z" fill="var(--art-accent)"/></>);
  case'graduate-seal':return svg(<><circle cx="80" cy="55" r="48" fill="none" stroke="var(--art-accent)" strokeWidth="5"/><circle cx="80" cy="55" r="38" fill="none" stroke="var(--art-secondary)" strokeWidth="2" strokeDasharray="3 5"/><text x="80" y="35" textAnchor="middle" fill="var(--art-secondary)" fontSize="11" letterSpacing="3" style={textStyle}>GRADUATING</text><text x="80" y="67" textAnchor="middle" fill="currentColor" fontSize="31" style={textStyle}>{copy}</text><text x="80" y="86" textAnchor="middle" fill="var(--art-secondary)" fontSize="10" letterSpacing="4" style={textStyle}>TOGETHER</text><path d="m17 54 7-5 7 5-7 5Zm112 0 7-5 7 5-7 5Z" fill="var(--art-accent)"/></>);
  case'alumni-laurel':return svg(<><path d="M42 89C16 75 17 41 38 19M118 89c26-14 25-48 4-70" fill="none" stroke="currentColor" strokeWidth="5"/><path d="m33 75-14 2m18-16-16-4m20-9-14-9m22-3-9-14m87 53 14 2m-18-16 16-4m-20-9 14-9m-22-3 9-14" stroke="currentColor" strokeWidth="6" strokeLinecap="round"/><text x="80" y="64" textAnchor="middle" fill="currentColor" fontSize="34" letterSpacing="-1" style={textStyle}>{copy}</text><text x="80" y="88" textAnchor="middle" fill="currentColor" fontSize="10" letterSpacing="4" style={textStyle}>ALUMNI</text></>);
  case'varsity-monogram':return svg(<><text x="80" y="82" textAnchor="middle" fill="currentColor" stroke="currentColor" strokeWidth="3" paintOrder="stroke" fontSize="76" letterSpacing="-8" style={{...textStyle,fontFamily:'Georgia, serif'}}>{copy}</text><path d="M27 95h106" stroke="currentColor" strokeWidth="5"/></>);
  case'athletic-wings':return svg(<><path d="m80 17-13 28 15-2-12 43 31-53-17 4Z" fill="currentColor"/><path d="M59 47 26 32 8 39l37 20M55 60 21 53 7 63l42 9m52-25 33-15 18 7-37 20m-10 1 34-7 14 10-42 9" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round"/><text x="80" y="103" textAnchor="middle" fill="currentColor" fontSize="11" letterSpacing="5" style={textStyle}>ATHLETIC</text></>);
  case'campus-shield':return svg(<><path d="M80 5 132 22l-8 52c-13 18-28 27-44 32-16-5-31-14-44-32l-8-52Z" fill="none" stroke="currentColor" strokeWidth="6"/><path d="M80 10v90M34 30h92" stroke="currentColor" strokeWidth="3"/><text x="80" y="76" textAnchor="middle" fill="currentColor" fontSize="39" letterSpacing="-3" style={textStyle}>{copy}</text></>);
  case'club-pennant':return svg(<><path d="M17 15v84M20 20h126l-38 35 38 35H20Z" fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round"/><text x="75" y="64" textAnchor="middle" fill="currentColor" fontSize="22" style={textStyle}>{copy}</text><circle cx="22" cy="20" r="8" fill="currentColor"/></>);
  case'champion-star':return svg(<><path d="m80 7 14 30 33-9-16 29 28 20-34 5-3 21-22-18-22 18-3-21-34-5 28-20-16-29 33 9Z" fill="currentColor"/><circle cx="80" cy="58" r="18" fill="none" stroke="white" strokeWidth="4" opacity=".7"/><path d="m80 45 4 9 10 1-8 7 3 10-9-5-9 5 3-10-8-7 10-1Z" fill="white" opacity=".75"/></>);
  case'ball-club':return svg(<><circle cx="80" cy="55" r="47" fill="none" stroke="currentColor" strokeWidth="6"/><path d="M34 45c29 8 63 9 92 0M35 68c29-9 61-10 90 0M70 10c-7 30-7 60 0 91m20-91c7 30 7 60 0 91" fill="none" stroke="currentColor" strokeWidth="4"/><text x="80" y="60" textAnchor="middle" fill="currentColor" fontSize="13" letterSpacing="3" style={textStyle}>CLUB</text></>);
  case'track-bolt':return svg(<><path d="m89 5-45 58 30-3-11 45 54-65-34 5Z" fill="currentColor"/><path d="M17 28h37M8 43h37M115 72h37m-46 15h37" stroke="currentColor" strokeWidth="7" strokeLinecap="round"/></>);
  case'number-block':return svg(<><text x="80" y="85" textAnchor="middle" fill="currentColor" stroke="currentColor" strokeWidth="3" paintOrder="stroke" fontSize="86" letterSpacing="-7" style={textStyle}>{copy}</text><path d="M23 96h114" stroke="currentColor" strokeWidth="5"/></>);
  case'sun-burst':return svg(<><circle cx="80" cy="55" r="23" fill="currentColor"/><circle cx="80" cy="55" r="35" fill="none" stroke="currentColor" strokeWidth="4"/><path d="M80 2v15m0 76v15M27 55H8m144 0h-19M42 17l11 14m54 48 11 14M118 17l-11 14M53 79 42 93" stroke="currentColor" strokeWidth="7" strokeLinecap="round"/></>);
  case'heart-flame':return svg(<><path d="M80 104S25 77 25 43c0-24 30-35 55-10 25-25 55-14 55 10 0 34-55 61-55 61Z" fill="currentColor"/><path d="M82 21c-10 15 7 17-5 32-6-10-17-5-17 8 0 12 10 21 20 25 13-5 23-15 23-28 0-17-17-21-16-36-2-2-3-2-5-1Z" fill="white" opacity=".72"/></>);
  case'lucky-clover':return svg(<><circle cx="59" cy="37" r="24" fill="currentColor"/><circle cx="101" cy="37" r="24" fill="currentColor"/><circle cx="59" cy="73" r="24" fill="currentColor"/><circle cx="101" cy="73" r="24" fill="currentColor"/><path d="M80 66c7 15 15 27 31 37" fill="none" stroke="currentColor" strokeWidth="8" strokeLinecap="round"/><circle cx="80" cy="55" r="16" fill="currentColor"/></>);
  case'mountain-mark':return svg(<><path d="m8 94 48-72 22 31 18-26 56 67Z" fill="none" stroke="currentColor" strokeWidth="7" strokeLinejoin="round"/><path d="m43 41 13 18 9-12 13 6m5 34c13-13 31-15 54-4" fill="none" stroke="currentColor" strokeWidth="5"/><circle cx="126" cy="22" r="12" fill="currentColor"/></>);
  case'vinyl-club':return svg(<><circle cx="80" cy="55" r="48" fill="currentColor"/><circle cx="80" cy="55" r="33" fill="none" stroke="white" strokeWidth="2" opacity=".6"/><circle cx="80" cy="55" r="18" fill="white" opacity=".75"/><circle cx="80" cy="55" r="5" fill="currentColor"/><path d="M100 15c21 12 33 31 33 54" fill="none" stroke="white" strokeWidth="4" opacity=".55"/></>);
  case'sound-wave':return svg(<><path d="M8 55h17l8-21 12 46 13-65 13 82 13-59 12 34 10-17h46" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/><path d="M19 97h122" stroke="currentColor" strokeWidth="4"/><text x="80" y="108" textAnchor="middle" fill="currentColor" fontSize="8" letterSpacing="5" style={textStyle}>AMPLIFY</text></>);
  default:return <span className="legacy-art">{id}</span>;
 }
}

function HoodieSvg({design}:{design:Design}){
 const side=design.view==='left'||design.view==='right';
 const mirrored=design.view==='right'?'translate(680 0) scale(-1 1)':'';
 return <svg className="jacket hoodie-svg" viewBox="0 0 680 760" role="img" aria-label={`Pullover hoodie, ${design.view} production view`}>
  <defs><linearGradient id="hoodieShade"><stop stopColor="#000" stopOpacity=".28"/><stop offset=".25" stopColor="#fff" stopOpacity=".13"/><stop offset=".65" stopColor="#fff" stopOpacity=".02"/><stop offset="1" stopColor="#000" stopOpacity=".25"/></linearGradient><filter id="hoodieShadow" x="-30%" y="-30%" width="160%" height="175%"><feDropShadow dy="18" stdDeviation="16" floodOpacity=".22"/></filter><pattern id="hoodieRib" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M1 0v7M5 0v7" stroke="#000" strokeOpacity=".18"/></pattern></defs>
  {design.view==='detail'?<g filter="url(#hoodieShadow)"><rect x="136" y="98" width="408" height="565" rx="24" fill={design.body}/><rect x="136" y="98" width="408" height="565" rx="24" fill="url(#hoodieShade)"/><path d="M223 121c26-68 208-68 234 0l-34 95c-45-27-121-27-166 0Z" fill={design.hood}/><path d="M251 520h178l36 96H215Z" fill={design.body} stroke="#111" strokeOpacity=".35" strokeWidth="5"/><path d="M149 628h382" stroke={design.trim} strokeWidth="42"/><path d="M149 628h382" stroke="url(#hoodieRib)" strokeWidth="42"/></g>:side?<g filter="url(#hoodieShadow)" transform={mirrored}><path d="M270 159c-80 9-124 63-154 149L72 488l75 18 71-166-10 261c75 35 198 34 280-3l-4-392-117-67Z" fill={design.sleeves}/><path d="M270 159c-80 9-124 63-154 149L72 488l75 18 71-166-10 261c75 35 198 34 280-3l-4-392-117-67Z" fill="url(#hoodieShade)"/><path d="M274 154c52 20 120 17 168-11l45 65-3 390c-76 37-196 38-276 3l17-324Z" fill={design.body}/><path d="M274 154c52 20 120 17 168-11l45 65-3 390c-76 37-196 38-276 3l17-324Z" fill="url(#hoodieShade)"/><path d="M265 164c3-84 142-117 191-23l-42 103-143-6Z" fill={design.hood} stroke="#111" strokeOpacity=".25" strokeWidth="4"/><path d="m276 451 132 23 23 84-176-7Z" fill={design.body} stroke="#111" strokeOpacity=".32" strokeWidth="4"/><path d="M207 578c81 35 204 33 279-2l1 48c-82 38-208 39-282 3Z" fill={design.trim}/><path d="M207 578c81 35 204 33 279-2l1 48c-82 38-208 39-282 3Z" fill="url(#hoodieRib)"/><path d="M81 472c22 15 45 23 69 25l-12 48c-26-3-49-11-72-28Z" fill={design.trim}/></g>:<g filter="url(#hoodieShadow)"><path d="M228 160 137 195 78 290 91 523 154 515 178 286 225 249ZM452 160l91 35 59 95-13 233-63-8-24-229-47-37Z" fill={design.sleeves}/><path d="M228 160 137 195 78 290 91 523 154 515 178 286 225 249ZM452 160l91 35 59 95-13 233-63-8-24-229-47-37Z" fill="url(#hoodieShade)"/><path d="M226 160c26 20 53 31 114 31s88-11 114-31l46 31 23 408c-70 42-296 42-366 0l23-408Z" fill={design.body}/><path d="M226 160c26 20 53 31 114 31s88-11 114-31l46 31 23 408c-70 42-296 42-366 0l23-408Z" fill="url(#hoodieShade)"/>{design.view==='front'?<><path d="M230 168c-5-100 225-100 220 0l-43 93c-38-21-96-21-134 0Z" fill={design.hood} stroke="#111" strokeOpacity=".28" strokeWidth="4"/><path d="M303 212v106M377 212v106" stroke={design.trim} strokeWidth="5"/><circle cx="303" cy="214" r="8" fill={design.trim}/><circle cx="377" cy="214" r="8" fill={design.trim}/><path d="M236 450h208l38 111H198Z" fill={design.body} stroke="#111" strokeOpacity=".34" strokeWidth="5"/><path d="M245 454 209 548M435 454l36 94" stroke="#fff" strokeOpacity=".15" strokeWidth="3"/></>:<><path d="M230 168c1-111 219-111 220 0l-31 112c-49-31-109-31-158 0Z" fill={design.hood} stroke="#111" strokeOpacity=".28" strokeWidth="4"/><path d="M340 83v155" stroke="#111" strokeOpacity=".25" strokeWidth="3"/><path d="M211 259c76 26 182 26 258 0" fill="none" stroke="#fff" strokeOpacity=".14" strokeWidth="4"/></>}<path d="M156 580c69 36 299 36 368 0l3 47c-76 40-298 40-374 0Z" fill={design.trim}/><path d="M156 580c69 36 299 36 368 0l3 47c-76 40-298 40-374 0Z" fill="url(#hoodieRib)"/><path d="m91 489 65-4-2 54-64 5ZM589 489l-65-4 2 54 64 5Z" fill={design.trim}/><path d="m91 489 65-4-2 54-64 5ZM589 489l-65-4 2 54 64 5Z" fill="url(#hoodieRib)"/></g>}
 </svg>;
}

function TShirtSvg({design}:{design:Design}){
 const side=design.view==='left'||design.view==='right';
 const mirrored=design.view==='right'?'translate(680 0) scale(-1 1)':'';
 return <svg className="jacket tshirt-svg" viewBox="0 0 680 760" role="img" aria-label={`Crewneck T-shirt, ${design.view} production view`}>
  <defs>
   <linearGradient id="tshirtBodyShade" x1="0" y1="0" x2="1" y2=".08"><stop stopColor="#000" stopOpacity=".34"/><stop offset=".16" stopColor="#fff" stopOpacity=".15"/><stop offset=".39" stopColor="#000" stopOpacity=".035"/><stop offset=".61" stopColor="#fff" stopOpacity=".08"/><stop offset=".82" stopColor="#000" stopOpacity=".08"/><stop offset="1" stopColor="#000" stopOpacity=".3"/></linearGradient>
   <radialGradient id="tshirtChestGlow" cx="50%" cy="28%" r="72%"><stop stopColor="#fff" stopOpacity=".13"/><stop offset=".46" stopColor="#fff" stopOpacity=".025"/><stop offset="1" stopColor="#000" stopOpacity=".12"/></radialGradient>
   <linearGradient id="tshirtSleeveShade" x1="0" y1="0" x2="1" y2=".15"><stop stopColor="#000" stopOpacity=".34"/><stop offset=".32" stopColor="#fff" stopOpacity=".18"/><stop offset=".66" stopColor="#fff" stopOpacity=".035"/><stop offset="1" stopColor="#000" stopOpacity=".29"/></linearGradient>
   <linearGradient id="tshirtCollarShade" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#fff" stopOpacity=".2"/><stop offset=".45" stopColor="#000" stopOpacity=".04"/><stop offset="1" stopColor="#000" stopOpacity=".28"/></linearGradient>
   <linearGradient id="tshirtSideShade" x1="0" y1="0" x2="1" y2="0"><stop stopColor="#000" stopOpacity=".31"/><stop offset=".34" stopColor="#fff" stopOpacity=".13"/><stop offset=".72" stopColor="#fff" stopOpacity=".03"/><stop offset="1" stopColor="#000" stopOpacity=".32"/></linearGradient>
   <pattern id="tshirtJersey" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M.5 0v5M3 0v5" stroke="#fff" strokeOpacity=".035" strokeWidth=".65"/><path d="M1.6 0v5M4.1 0v5" stroke="#000" strokeOpacity=".045" strokeWidth=".5"/></pattern>
   <pattern id="tshirtRib" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M.7 0v5M3.1 0v5" stroke="#000" strokeOpacity=".18" strokeWidth=".8"/><path d="M1.6 0v5M4 0v5" stroke="#fff" strokeOpacity=".12" strokeWidth=".6"/></pattern>
   <filter id="tshirtShadow" x="-35%" y="-35%" width="170%" height="190%"><feDropShadow dy="22" stdDeviation="18" floodColor="#19202a" floodOpacity=".22"/></filter>
   <filter id="tshirtFoldBlur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="7"/></filter>
  </defs>
  {design.view==='detail'?<g filter="url(#tshirtShadow)">
   <rect x="112" y="86" width="456" height="590" rx="28" fill={design.body}/><rect x="112" y="86" width="456" height="590" rx="28" fill="url(#tshirtBodyShade)"/><rect x="112" y="86" width="456" height="590" rx="28" fill="url(#tshirtJersey)"/>
   <path d="M186 178C226 80 454 80 494 178l-48 96c-52-37-160-37-212 0Z" fill={design.body}/><path d="M192 175c42-78 254-78 296 0l-27 46c-54-39-188-39-242 0Z" fill={design.trim}/><path d="M192 175c42-78 254-78 296 0l-27 46c-54-39-188-39-242 0Z" fill="url(#tshirtCollarShade)"/><path d="M220 221c54-39 188-39 242 0l-22 33c-50-29-150-29-200 0Z" fill={design.body}/><path d="M197 176c48-67 238-67 286 0" fill="none" stroke="#fff" strokeOpacity=".24" strokeWidth="3"/>
   <rect x="286" y="286" width="108" height="78" rx="7" fill="#f8f8f3" stroke="#111" strokeOpacity=".2"/><text x="340" y="319" textAnchor="middle" fontSize="15" fontWeight="900" fill="#242424">T1001</text><text x="340" y="341" textAnchor="middle" fontSize="9" fontWeight="800" letterSpacing="1.2" fill="#737373">PREMIUM JERSEY</text>
   <path d="M150 605c86 23 294 23 380 0" fill="none" stroke="#111" strokeOpacity=".25" strokeWidth="3"/><path d="M150 616c86 23 294 23 380 0" fill="none" stroke="#fff" strokeOpacity=".18" strokeWidth="2"/>
  </g>:side?<g filter="url(#tshirtShadow)" transform={mirrored}>
   <ellipse cx="342" cy="666" rx="223" ry="22" fill="#000" opacity=".1" filter="url(#tshirtFoldBlur)"/>
   <path d="M294 135c-70 6-129 41-167 101L62 361c-6 13 0 25 14 34 27 18 55 29 85 34l65-129-19 320c70 44 206 47 300 2l-4-407-126-87Z" fill={design.sleeves}/><path d="M294 135c-70 6-129 41-167 101L62 361c-6 13 0 25 14 34 27 18 55 29 85 34l65-129-19 320c70 44 206 47 300 2l-4-407-126-87Z" fill="url(#tshirtSleeveShade)"/>
   <path d="M284 137c55 26 121 23 167-10l55 82-3 413c-83 42-213 42-296-2l18-329Z" fill={design.body}/><path d="M284 137c55 26 121 23 167-10l55 82-3 413c-83 42-213 42-296-2l18-329Z" fill="url(#tshirtSideShade)"/><path d="M284 137c55 26 121 23 167-10l55 82-3 413c-83 42-213 42-296-2l18-329Z" fill="url(#tshirtJersey)"/>
   <path d="M287 136c34 47 126 46 160-8l-27-33h-102Z" fill={design.trim}/><path d="M287 136c34 47 126 46 160-8l-27-33h-102Z" fill="url(#tshirtCollarShade)"/><path d="M303 133c29 25 96 24 125-2l-18-21h-84Z" fill={design.body}/>
   <path d="M68 359c28 23 60 36 96 41l-15 40c-36-5-68-18-96-41Z" fill={design.sleeves}/><path d="M68 359c28 23 60 36 96 41" fill="none" stroke="#fff" strokeOpacity=".25" strokeWidth="2"/><path d="M207 605c87 39 215 40 297 0M218 617c82 32 200 33 284 0" fill="none" stroke="#111" strokeOpacity=".26" strokeWidth="3"/>
   <path d="M225 268c65 20 169 18 274-43M188 208c24 33 34 72 37 118M247 401c39 18 68 23 99 22" fill="none" stroke="#fff" strokeOpacity=".12" strokeWidth="3"/><path d="M223 348c20 35 26 73 18 111M475 280c-15 83-13 173 5 259" fill="none" stroke="#000" strokeOpacity=".12" strokeWidth="6" filter="url(#tshirtFoldBlur)"/>
  </g>:<g filter="url(#tshirtShadow)">
   <ellipse cx="340" cy="674" rx="238" ry="23" fill="#000" opacity=".1" filter="url(#tshirtFoldBlur)"/>
   <path d="M229 135c-42 9-76 22-104 42-31 24-58 57-85 99-6 11-3 22 9 32 29 25 62 42 99 53l42-89-17 73c17 13 40 20 68 22l24-204Z" fill={design.sleeves}/><path d="M451 135c42 9 76 22 104 42 31 24 58 57 85 99 6 11 3 22-9 32-29 25-62 42-99 53l-42-89 17 73c-17 13-40 20-68 22l-24-204Z" fill={design.sleeves}/><path d="M229 135c-42 9-76 22-104 42-31 24-58 57-85 99-6 11-3 22 9 32 29 25 62 42 99 53l42-89-17 73c17 13 40 20 68 22l24-204ZM451 135c42 9 76 22 104 42 31 24 58 57 85 99 6 11 3 22-9 32-29 25-62 42-99 53l-42-89 17 73c-17 13-40 20-68 22l-24-204Z" fill="url(#tshirtSleeveShade)"/>
   <path d="M227 134c31 29 70 44 113 44s82-15 113-44l58 35c-24 105-24 214-11 326l25 128c-81 47-289 47-370 0l25-128c13-112 13-221-11-326Z" fill={design.body}/><path d="M227 134c31 29 70 44 113 44s82-15 113-44l58 35c-24 105-24 214-11 326l25 128c-81 47-289 47-370 0l25-128c13-112 13-221-11-326Z" fill="url(#tshirtBodyShade)"/><path d="M227 134c31 29 70 44 113 44s82-15 113-44l58 35c-24 105-24 214-11 326l25 128c-81 47-289 47-370 0l25-128c13-112 13-221-11-326Z" fill="url(#tshirtJersey)"/>
   {design.view==='front'?<><path d="M271 128c13 74 125 74 138 0l-27-32h-84Z" fill={design.trim}/><path d="M271 128c13 74 125 74 138 0l-27-32h-84Z" fill="url(#tshirtCollarShade)"/><path d="M286 129c19 49 89 49 108 0l-20-20h-68Z" fill={design.body}/><path d="M277 138c18 54 108 54 126 0" fill="none" stroke="#fff" strokeOpacity=".26" strokeWidth="2.5"/></>:<><path d="M263 131c20 47 134 47 154 0l-33-35h-88Z" fill={design.trim}/><path d="M263 131c20 47 134 47 154 0l-33-35h-88Z" fill="url(#tshirtCollarShade)"/><path d="M282 132c24 27 92 27 116 0l-23-23h-70Z" fill={design.body}/><path d="M340 98v61M282 151c38 18 78 18 116 0" fill="none" stroke="#111" strokeOpacity=".2" strokeWidth="2.5"/></>}
   <path d="M153 608c83 41 291 41 374 0M156 620c82 38 286 38 368 0" fill="none" stroke="#111" strokeOpacity=".25" strokeWidth="3"/><path d="M48 288c29 26 64 42 104 49M632 288c-29 26-64 42-104 49" fill="none" stroke="#fff" strokeOpacity=".23" strokeWidth="2.5"/>
   <path d="M178 174c21 30 36 67 46 110M502 174c-21 30-36 67-46 110M206 392c21 30 28 62 21 98M474 392c-21 30-28 62-21 98" fill="none" stroke="#fff" strokeOpacity=".11" strokeWidth="4"/><path d="M238 213c15 77 12 169-9 262M442 213c-15 77-12 169 9 262M321 202c-10 112-7 244 6 365M359 202c10 112 7 244-6 365" fill="none" stroke="#000" strokeOpacity=".09" strokeWidth="7" filter="url(#tshirtFoldBlur)"/>
  </g>}
 </svg>;
}

function SweaterSvg({design}:{design:Design}){
 const sideGeometry=design.view==='right'?{
  farSleeve:'M252 157C205 166 169 190 145 229C120 271 101 354 95 446C93 472 103 491 123 500L170 508C181 418 192 326 203 267L239 230Z',
  nearSleeve:'M402 143C468 151 516 179 547 229C575 275 596 365 609 492C612 518 602 538 581 548C560 558 541 559 524 553C507 466 487 377 466 293C449 231 429 180 402 143Z',
  body:'M248 143C294 171 359 174 405 144C444 175 464 226 464 299C460 417 465 524 477 619C402 656 276 655 202 621C214 526 220 420 217 301C216 226 227 176 248 143Z',
  collar:'M249 143C282 187 371 188 405 144L378 108L282 109Z',innerCollar:'M271 143C301 170 357 171 385 144L369 125L290 126Z',
  waistband:'M202 592C277 626 402 627 477 592L479 642C401 680 274 679 200 643Z',
  farCuff:'M96 471C119 486 143 493 170 493L166 546C140 548 115 541 91 526Z',nearCuff:'M526 497C548 507 572 508 603 495L613 542C587 557 558 562 530 553Z',
  seams:'M202 267C217 349 222 435 214 522M466 293C484 372 503 462 524 553M248 143C296 171 359 174 405 144',
  folds:'M263 224C244 317 247 427 263 545M427 220C444 320 441 423 425 543M327 205C314 320 316 448 326 567'
 }:{
  farSleeve:'M428 157C475 166 511 190 535 229C560 271 579 354 585 446C587 472 577 491 557 500L510 508C499 418 488 326 477 267L441 230Z',
  nearSleeve:'M278 143C212 151 164 179 133 229C105 275 84 365 71 492C68 518 78 538 99 548C120 558 139 559 156 553C173 466 193 377 214 293C231 231 251 180 278 143Z',
  body:'M432 143C386 171 321 174 275 144C236 175 216 226 216 299C220 417 215 524 203 619C278 656 404 655 478 621C466 526 460 420 463 301C464 226 453 176 432 143Z',
  collar:'M431 143C398 187 309 188 275 144L302 108L398 109Z',innerCollar:'M409 143C379 170 323 171 295 144L311 125L390 126Z',
  waistband:'M478 592C403 626 278 627 203 592L201 642C279 680 406 679 480 643Z',
  farCuff:'M584 471C561 486 537 493 510 493L514 546C540 548 565 541 589 526Z',nearCuff:'M154 497C132 507 108 508 77 495L67 542C93 557 122 562 150 553Z',
  seams:'M478 267C463 349 458 435 466 522M214 293C196 372 177 462 156 553M432 143C384 171 321 174 275 144',
  folds:'M417 224C436 317 433 427 417 545M253 220C236 320 239 423 255 543M353 205C366 320 364 448 354 567'
 };
 const frontBack=design.view==='front'||design.view==='back';
 return <svg className="jacket sweater-svg" viewBox="0 0 680 760" role="img" aria-label={`Crewneck sweater, ${design.view} production view`}>
  <defs>
   <linearGradient id="sweaterBodyShade" x1="0" y1="0" x2="1" y2="0"><stop stopColor="#000" stopOpacity=".28"/><stop offset=".24" stopColor="#fff" stopOpacity=".15"/><stop offset=".61" stopColor="#fff" stopOpacity=".03"/><stop offset="1" stopColor="#000" stopOpacity=".27"/></linearGradient>
   <linearGradient id="sweaterSleeveShade" x1="0" y1="0" x2="1" y2="0"><stop stopColor="#000" stopOpacity=".34"/><stop offset=".48" stopColor="#fff" stopOpacity=".2"/><stop offset="1" stopColor="#000" stopOpacity=".24"/></linearGradient>
   <filter id="sweaterShadow" x="-30%" y="-30%" width="160%" height="175%"><feDropShadow dy="18" stdDeviation="16" floodColor="#18202b" floodOpacity=".24"/></filter>
   <filter id="sweaterFoldBlur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6"/></filter>
   <pattern id="sweaterRib" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M1 0v7M5 0v7" stroke="#000" strokeOpacity=".18"/><path d="M3 0v7" stroke="#fff" strokeOpacity=".1"/></pattern>
   <pattern id="sweaterFleece" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".7" fill="#fff" opacity=".07"/><circle cx="6" cy="5" r=".8" fill="#000" opacity=".06"/></pattern>
  </defs>
  {design.view==='detail'?<g filter="url(#sweaterShadow)">
   <rect x="118" y="92" width="444" height="576" rx="24" fill={design.body}/><rect x="118" y="92" width="444" height="576" rx="24" fill="url(#sweaterBodyShade)"/><rect x="118" y="92" width="444" height="576" rx="24" fill="url(#sweaterFleece)"/>
   <path d="M194 180C232 89 448 89 486 180L439 271C389 237 291 237 241 271Z" fill={design.body}/><path d="M198 178C241 104 439 104 482 178L457 218C407 182 273 182 223 218Z" fill={design.trim}/><path d="M198 178C241 104 439 104 482 178L457 218C407 182 273 182 223 218Z" fill="url(#sweaterRib)"/><path d="M223 218C273 182 407 182 457 218L437 249C388 222 292 222 243 249Z" fill={design.body}/>
   <rect x="160" y="424" width="360" height="74" rx="8" fill={design.trim}/><rect x="160" y="424" width="360" height="74" rx="8" fill="url(#sweaterRib)"/><path d="M182 544H294V622H182Z" fill={design.sleeves}/><path d="M182 570H294V622H182Z" fill={design.trim}/><path d="M182 570H294V622H182Z" fill="url(#sweaterRib)"/><text x="340" y="348" textAnchor="middle" fill="#fff" fillOpacity=".7" fontSize="16" fontWeight="800">PREMIUM BRUSHED FLEECE</text>
  </g>:frontBack?<g filter="url(#sweaterShadow)">
   <ellipse cx="340" cy="668" rx="239" ry="23" fill="#000" opacity=".11" filter="url(#sweaterFoldBlur)"/>
   <path d="M229 145C184 151 146 170 118 203C89 239 71 328 66 461C65 486 76 503 98 511L153 517C164 431 176 348 189 281L224 242Z" fill={design.sleeves}/><path d="M451 145C496 151 534 170 562 203C591 239 609 328 614 461C615 486 604 503 582 511L527 517C516 431 504 348 491 281L456 242Z" fill={design.sleeves}/>
   <path d="M229 145C184 151 146 170 118 203C89 239 71 328 66 461C65 486 76 503 98 511L153 517C164 431 176 348 189 281L224 242ZM451 145C496 151 534 170 562 203C591 239 609 328 614 461C615 486 604 503 582 511L527 517C516 431 504 348 491 281L456 242Z" fill="url(#sweaterSleeveShade)"/><path d="M229 145C184 151 146 170 118 203C89 239 71 328 66 461C65 486 76 503 98 511L153 517C164 431 176 348 189 281L224 242ZM451 145C496 151 534 170 562 203C591 239 609 328 614 461C615 486 604 503 582 511L527 517C516 431 504 348 491 281L456 242Z" fill="url(#sweaterFleece)"/>
   <path d="M227 143C259 171 298 184 340 184C382 184 421 171 453 143L503 174C493 287 495 401 508 509L525 601C450 642 230 642 155 601L172 509C185 401 187 287 177 174Z" fill={design.body}/><path d="M227 143C259 171 298 184 340 184C382 184 421 171 453 143L503 174C493 287 495 401 508 509L525 601C450 642 230 642 155 601L172 509C185 401 187 287 177 174Z" fill="url(#sweaterBodyShade)"/><path d="M227 143C259 171 298 184 340 184C382 184 421 171 453 143L503 174C493 287 495 401 508 509L525 601C450 642 230 642 155 601L172 509C185 401 187 287 177 174Z" fill="url(#sweaterFleece)"/>
   {design.view==='front'?<><path d="M272 137C286 205 394 205 408 137L381 108H299Z" fill={design.trim}/><path d="M272 137C286 205 394 205 408 137L381 108H299Z" fill="url(#sweaterRib)"/><path d="M288 138C307 178 373 178 392 138L373 121H307Z" fill={design.body}/></>:<><path d="M265 139C286 184 394 184 415 139L383 108H297Z" fill={design.trim}/><path d="M265 139C286 184 394 184 415 139L383 108H297Z" fill="url(#sweaterRib)"/><path d="M284 140C309 164 371 164 396 140L374 121H306Z" fill={design.body}/><path d="M340 111V163M284 157C321 175 359 175 396 157" fill="none" stroke="#111" strokeOpacity=".18" strokeWidth="2.5"/></>}
   <path d="M154 577C231 616 449 616 526 577L529 630C447 674 233 674 151 630Z" fill={design.trim}/><path d="M154 577C231 616 449 616 526 577L529 630C447 674 233 674 151 630Z" fill="url(#sweaterRib)"/><path d="M81 476C104 487 128 491 154 489L151 546C126 549 102 544 78 532ZM599 476C576 487 552 491 526 489L529 546C554 549 578 544 602 532Z" fill={design.trim}/><path d="M81 476C104 487 128 491 154 489L151 546C126 549 102 544 78 532ZM599 476C576 487 552 491 526 489L529 546C554 549 578 544 602 532Z" fill="url(#sweaterRib)"/>
   <path d="M177 174C192 279 183 391 169 505M503 174C488 279 497 391 511 505M109 236C133 278 151 327 160 379M571 236C547 278 529 327 520 379" fill="none" stroke="#fff" strokeOpacity=".17" strokeWidth="3"/><path d="M238 222C225 320 228 431 246 545M442 222C455 320 452 431 434 545M320 210C309 329 311 459 322 568M360 210C371 329 369 459 358 568" fill="none" stroke="#000" strokeOpacity=".1" strokeWidth="7" filter="url(#sweaterFoldBlur)"/>
  </g>:<g filter="url(#sweaterShadow)">
   <ellipse cx="340" cy="672" rx="226" ry="22" fill="#000" opacity=".1" filter="url(#sweaterFoldBlur)"/>
   <path d={sideGeometry.farSleeve} fill={design.sleeves}/><path d={sideGeometry.farSleeve} fill="url(#sweaterSleeveShade)"/><path d={sideGeometry.farSleeve} fill="url(#sweaterFleece)"/>
   <path d={sideGeometry.nearSleeve} fill={design.sleeves}/><path d={sideGeometry.nearSleeve} fill="url(#sweaterSleeveShade)"/><path d={sideGeometry.nearSleeve} fill="url(#sweaterFleece)"/>
   <path d={sideGeometry.body} fill={design.body}/><path d={sideGeometry.body} fill="url(#sweaterBodyShade)"/><path d={sideGeometry.body} fill="url(#sweaterFleece)"/>
   <path d={sideGeometry.collar} fill={design.trim}/><path d={sideGeometry.collar} fill="url(#sweaterRib)"/><path d={sideGeometry.innerCollar} fill={design.body}/>
   <path d={sideGeometry.waistband} fill={design.trim}/><path d={sideGeometry.waistband} fill="url(#sweaterRib)"/><path d={sideGeometry.farCuff} fill={design.trim}/><path d={sideGeometry.farCuff} fill="url(#sweaterRib)"/><path d={sideGeometry.nearCuff} fill={design.trim}/><path d={sideGeometry.nearCuff} fill="url(#sweaterRib)"/>
   <path d={sideGeometry.seams} fill="none" stroke="#fff" strokeOpacity=".17" strokeWidth="3"/><path d={sideGeometry.folds} fill="none" stroke="#000" strokeOpacity=".11" strokeWidth="7" filter="url(#sweaterFoldBlur)"/>
  </g>}
 </svg>;
}

function GarmentSvg({design}:{design:Design}){
 if(design.product==='hoodie')return <HoodieSvg design={design}/>;
 if(design.product==='tshirt')return <TShirtSvg design={design}/>;
 if(design.product==='sweater')return <SweaterSvg design={design}/>;
 const side=design.view==='left'||design.view==='right';
 const ribFill=design.ribStyle==='stripes'?'url(#varsityRibStripes)':design.ribOuter;
 return <svg className="jacket" viewBox="0 0 680 760" role="img" aria-label={`Letterman jacket, ${design.view} production view`}>
  <defs>
   <linearGradient id="bodyShade"><stop stopColor="#000" stopOpacity=".3"/><stop offset=".22" stopColor="#fff" stopOpacity=".16"/><stop offset=".58" stopColor="#fff" stopOpacity=".01"/><stop offset="1" stopColor="#000" stopOpacity=".34"/></linearGradient>
   <linearGradient id="sleeveShade"><stop stopColor="#000" stopOpacity=".36"/><stop offset=".48" stopColor="#fff" stopOpacity=".24"/><stop offset="1" stopColor="#000" stopOpacity=".22"/></linearGradient>
   <filter id="shadow" x="-30%" y="-30%" width="160%" height="175%"><feDropShadow dy="18" stdDeviation="16" floodOpacity=".22"/></filter>
   <pattern id="rib" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M1 0v7M5 0v7" stroke="#000" strokeOpacity=".17"/></pattern>
   <linearGradient id="varsityRibStripes" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={design.ribOuter}/><stop offset=".28" stopColor={design.ribOuter}/><stop offset=".28" stopColor={design.ribInner}/><stop offset=".42" stopColor={design.ribInner}/><stop offset=".42" stopColor={design.ribOuter}/><stop offset=".58" stopColor={design.ribOuter}/><stop offset=".58" stopColor={design.ribInner}/><stop offset=".72" stopColor={design.ribInner}/><stop offset=".72" stopColor={design.ribOuter}/><stop offset="1" stopColor={design.ribOuter}/></linearGradient>
  </defs>
  {design.view==='detail'?<g filter="url(#shadow)">
   <rect x="126" y="91" width="428" height="580" rx="22" fill={design.body}/><rect x="126" y="91" width="428" height="580" rx="22" fill="url(#bodyShade)"/>
   <path d="M146 121h177v507H146zM357 121h177v507H357z" fill={design.lining} opacity=".88"/><path d="M146 121h177v507H146zM357 121h177v507H357z" fill="url(#bodyShade)" opacity=".55"/>
   <path d="M340 91v580" stroke="#111" strokeOpacity=".35" strokeWidth="7"/><path d="M147 410 295 462l-19 44-145-55Z" fill={design.pockets} stroke="#111" strokeOpacity=".35" strokeWidth="4"/>
   <path d="m385 173 104 46-36 122-96-47Z" fill={design.sleeves} stroke="#111" strokeOpacity=".32" strokeWidth="4"/>
   <path d="M151 116h164v39H151zM365 116h164v39H365z" fill={ribFill}/><path d="M151 116h164v39H151zM365 116h164v39H365z" fill="url(#rib)"/>
   {[221,355,489].map(y=><circle key={y} cx="340" cy={y} r="13" fill={design.buttons} stroke="#111" strokeOpacity=".4" strokeWidth="3"/>)}<path d="M145 640h390" stroke={ribFill} strokeWidth="44"/><path d="M145 640h390" stroke="url(#rib)" strokeWidth="44"/>
  </g>:side?<g filter="url(#shadow)" transform={design.view==='right'?'translate(680 0) scale(-1 1)':''}>
   <path d="M272 123c-56 17-95 45-121 102L73 450l67 24 80-171-18 294c74 37 204 34 279-2l-12-405-106-74Z" fill={design.sleeves}/><path d="M272 123c-56 17-95 45-121 102L73 450l67 24 80-171-18 294c74 37 204 34 279-2l-12-405-106-74Z" fill="url(#sleeveShade)"/>
   <path d="M281 121c54 28 94 27 143 0l61 49-4 425c-76 36-198 38-279 2l19-372Z" fill={design.body}/><path d="M281 121c54 28 94 27 143 0l61 49-4 425c-76 36-198 38-279 2l19-372Z" fill="url(#bodyShade)"/>
   <path d="M281 119c26 29 116 30 143 0l-31-31h-76Z" fill={ribFill}/><path d="M203 571c80 33 205 32 278-1l1 48c-77 37-207 39-283 2Z" fill={ribFill}/><path d="M203 571c80 33 205 32 278-1l1 48c-77 37-207 39-283 2Z" fill="url(#rib)"/>
   <path d="M78 439c19 18 40 26 63 29l-16 48c-22-4-44-12-64-30Z" fill={ribFill}/><path d="M222 226c78 29 156 24 247-36M153 226c32 49 51 92 67 137" fill="none" stroke="#fff" strokeOpacity=".16" strokeWidth="3"/><path d="m267 431 112 37-18 28-105-36Z" fill={design.pockets} stroke="#111" strokeOpacity=".25" strokeWidth="3"/>
  </g>:<g filter="url(#shadow)">
   <path d="M222 125 141 161 72 333l52 24 52-105-24 337c58 41 318 41 376 0l-24-337 52 105 52-24-69-172-81-36-70-35h-96Z" fill={design.sleeves}/><path d="M222 125 141 161 72 333l52 24 52-105-24 337c58 41 318 41 376 0l-24-337 52 105 52-24-69-172-81-36-70-35h-96Z" fill="url(#sleeveShade)"/>
   <path d="M224 126c30 27 49 39 116 39s86-12 116-39l49 24 23 439c-62 37-314 37-376 0l23-439Z" fill={design.body}/><path d="M224 126c30 27 49 39 116 39s86-12 116-39l49 24 23 439c-62 37-314 37-376 0l23-439Z" fill="url(#bodyShade)"/>
   <path d="M276 112c8 45 120 45 128 0l-30-24h-68Z" fill={ribFill}/><path d="M156 579c61 30 307 30 368 0l4 42c-67 36-309 36-376 0Z" fill={ribFill}/><path d="M156 579c61 30 307 30 368 0l4 42c-67 36-309 36-376 0Z" fill="url(#rib)"/><path d="M102 332c18 15 36 23 57 24l-18 52c-19-3-40-12-56-27ZM578 332c-18 15-36 23-57 24l18 52c19-3 40-12 56-27Z" fill={ribFill}/>
   {design.view==='front'?<><path d="M340 164v426" stroke="#111" strokeOpacity=".3" strokeWidth="6"/>{[213,278,343,408,473,538].map(y=><circle key={y} cx="340" cy={y} r="9" fill={design.buttons} stroke="#111" strokeOpacity=".35" strokeWidth="2"/>)}<path d="m214 424 77 29-12 22-74-27Zm252 0-77 29 12 22 74-27Z" fill={design.pockets} stroke="#111" strokeOpacity=".28" strokeWidth="3"/><path d="M224 128c18 55 44 79 116 92M456 128c-18 55-44 79-116 92" fill="none" stroke="#fff" strokeOpacity=".15" strokeWidth="3"/></>:<><path d="M206 189c82 24 186 24 268 0M206 189l-26 78M474 189l26 78" fill="none" stroke="#fff" strokeOpacity=".17" strokeWidth="4"/><path d="M235 278c65 18 145 18 210 0" fill="none" stroke="#000" strokeOpacity=".16" strokeWidth="3"/></>}
   <path d="M174 159c-7 147-13 292-22 430M506 159c7 147 13 292 22 430M135 190c-24 62-43 123-63 143M545 190c24 62 43 123 63 143" fill="none" stroke="#fff" strokeOpacity=".15" strokeWidth="3"/>
  </g>}
 </svg>;
}

const insidePolygon=(x:number,y:number,points:[number,number][])=>{let inside=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const [xi,yi]=points[i],[xj,yj]=points[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)inside=!inside}return inside};
type HoodiePhotoView='front'|'back'|'left'|'right';
const HOODIE_HOOD_MASKS:Record<'front'|'back',[number,number][]>= {
 front:[[.34,0],[.66,0],[.675,.075],[.68,.155],[.65,.19],[.57,.215],[.5,.235],[.43,.215],[.35,.19],[.32,.155],[.325,.075]],
 back:[[.34,0],[.66,0],[.67,.07],[.69,.15],[.66,.195],[.57,.235],[.5,.27],[.43,.235],[.34,.195],[.31,.15],[.33,.07]]
};
// Traced in the 1312 × 1199 source photos. Below the armholes, the paths
// follow the torso into the gap between sleeve and body so the alpha edge can
// finish the silhouette without leaving sleeve-colored strips on the fleece.
const HOODIE_BODY_MASKS={
 front:'M 185 -10 H 1127 V 315 C 1097 322 1072 339 1053 354 C 1026 376 1007 397 980 417 C 969 425 958 435 952 448 C 947 541 945 631 945 723 C 945 768 940 808 948 835 C 951 853 965 910 969 950 C 973 1001 964 1041 952 1061 L 950 1199 H 361 L 361 1061 C 347 1048 338 1009 338 958 C 339 922 346 888 352 864 C 360 835 370 801 369 771 C 367 672 365 550 358 443 C 350 428 338 419 325 410 C 301 394 275 369 254 355 C 227 336 205 326 185 320 Z',
 back:'M 185 -10 H 1127 V 313 C 1097 323 1071 340 1055 351 C 1036 366 1014 389 991 408 C 972 423 959 431 950 445 C 947 509 946 593 945 670 C 944 725 943 775 947 817 C 949 842 962 895 968 948 C 974 994 964 1039 946 1062 L 946 1199 H 358 V 1063 C 340 1040 334 1003 337 969 C 339 929 346 892 351 864 C 355 842 362 817 363 796 C 364 733 364 674 364 611 C 363 536 361 480 358 435 C 349 424 339 416 325 406 C 298 387 274 364 255 351 C 226 331 204 320 185 313 Z'
};
// Front photo coordinates. Each cord follows its own curve out of the eyelet.
const HOODIE_DRAWSTRING_MASK=[
 'M 577 201 C 578 195 584 195 588 199 C 593 209 595 227 596 247 C 598 279 597 314 597 347 L 597 441 C 597 448 595 451 595 455 L 595 486 C 595 490 585 490 585 486 L 585 453 C 583 451 583 446 583 441 L 584 337 C 585 301 585 269 584 244 C 583 224 581 209 577 201 Z',
 'M 718 201 C 721 196 727 196 731 201 C 729 210 726 227 725 245 C 723 276 723 309 723 343 L 723 445 C 723 451 721 453 721 457 L 721 489 C 721 493 711 493 711 489 L 711 456 C 709 453 709 450 709 445 L 710 342 C 711 302 711 270 713 241 C 714 222 716 209 718 201 Z'
].join(' ');
const HOODIE_SIDE_MASKS={
 left:'/assets/product/hoodie-left-mask-v1.svg',
 right:'/assets/product/hoodie-right-mask-v1.svg'
};
const hoodiePhotoZone=(x:number,y:number,view:'front'|'back',inBody:boolean):HoodieZone=>{
 const waistband=y>.885&&x>.27&&x<.73;const cuffs=y>.89&&(x<.22||x>.78);if(waistband||cuffs)return'trim';
 if(insidePolygon(x,y,HOODIE_HOOD_MASKS[view]))return'hood';
 return inBody?'body':'sleeves';
};
const rgb=(hex:string)=>[Number.parseInt(hex.slice(1,3),16),Number.parseInt(hex.slice(3,5),16),Number.parseInt(hex.slice(5,7),16)];

function TintedHoodiePhoto({view,design}:{view:HoodiePhotoView;design:Design}){
 const canvas=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  let cancelled=false;
  const image=new Image();
  const sideView=view==='left'||view==='right';
  const zoneMask=sideView?new Image():null;
  const bodyPath=sideView?null:new Path2D(HOODIE_BODY_MASKS[view]);
  let imageReady=false,maskReady=!zoneMask;
  image.decoding='async';
  if(zoneMask)zoneMask.decoding='async';
  const render=()=>{
   if(cancelled||!canvas.current||!imageReady||!maskReady)return;
   const context=canvas.current.getContext('2d',{willReadFrequently:true});
   if(!context)return;
   canvas.current.width=image.naturalWidth;canvas.current.height=image.naturalHeight;
   context.clearRect(0,0,image.naturalWidth,image.naturalHeight);
   if(view==='right'){context.save();context.translate(image.naturalWidth,0);context.scale(-1,1);context.drawImage(image,0,0);context.restore()}else context.drawImage(image,0,0);
   const pixels=context.getImageData(0,0,image.naturalWidth,image.naturalHeight);
   let zonePixels:ImageData|null=null;
   if(zoneMask?.naturalWidth||bodyPath){
    const zoneCanvas=document.createElement('canvas');zoneCanvas.width=image.naturalWidth;zoneCanvas.height=image.naturalHeight;
    const zoneContext=zoneCanvas.getContext('2d',{willReadFrequently:true});
    if(zoneContext){
     if(zoneMask)zoneContext.drawImage(zoneMask,0,0,image.naturalWidth,image.naturalHeight);
     if(bodyPath){
      zoneContext.scale(image.naturalWidth/1312,image.naturalHeight/1199);
      zoneContext.fill(bodyPath);
      if(view==='front'){
       zoneContext.fillStyle='#f00';
       zoneContext.fill(new Path2D(HOODIE_DRAWSTRING_MASK));
      }
     }
     zonePixels=zoneContext.getImageData(0,0,image.naturalWidth,image.naturalHeight);
    }
   }
   if(sideView&&!zonePixels)return;
   const palette:Record<HoodieZone,number[]>={body:rgb(design.body),sleeves:rgb(design.sleeves),hood:rgb(design.hood),trim:rgb(design.trim)};
   for(let i=0;i<pixels.data.length;i+=4){
    if(pixels.data[i+3]===0)continue;
    const pixel=i/4;const x=(pixel%image.naturalWidth)/image.naturalWidth;const y=Math.floor(pixel/image.naturalWidth)/image.naturalHeight;
    let zone:HoodieZone;
    if(sideView&&zonePixels){
     if(zonePixels.data[i+3]>0){const r=zonePixels.data[i],g=zonePixels.data[i+1],b=zonePixels.data[i+2];zone=r>g&&r>b?'body':g>r&&g>b?'hood':'trim'}
     else zone='sleeves';
    }else if(view==='front'&&(zonePixels?.data[i]??0)>127)zone='trim';
    else if(!sideView)zone=hoodiePhotoZone(x,y,view,(zonePixels?.data[i+3]??0)>127);
    else zone='sleeves';
    const target=palette[zone];const targetLight=(target[0]+target[1]+target[2])/3;const contrast=targetLight<55?.3:targetLight>205?.72:.52;
    const light=(pixels.data[i]+pixels.data[i+1]+pixels.data[i+2])/3;
    const reference=view==='left'||view==='right'?({body:35,sleeves:31,hood:29,trim:25} as Record<HoodieZone,number>)[zone]:162;
    const detail=(light-reference)*contrast;
    pixels.data[i]=Math.max(0,Math.min(255,target[0]+detail));
    pixels.data[i+1]=Math.max(0,Math.min(255,target[1]+detail));
    pixels.data[i+2]=Math.max(0,Math.min(255,target[2]+detail));
   }
   context.putImageData(pixels,0,0);
  };
  image.onload=()=>{imageReady=true;render()};
  if(zoneMask&&sideView){
   zoneMask.onload=zoneMask.onerror=()=>{maskReady=true;render()};
   zoneMask.src=HOODIE_SIDE_MASKS[view];
  }
  image.src=HOODIE_TINTABLE_PREVIEWS[view];
  return()=>{cancelled=true};
 },[view,design.body,design.sleeves,design.hood,design.trim]);
 return <canvas ref={canvas} className={`jacket-photo tinted-photo hoodie-tinted-photo photo-${view}`} role="img" aria-label={`Photorealistic multi-color hoodie, ${view} view`}/>;
}

type TShirtPhotoView='front'|'back'|'left'|'right';
type TShirtPhotoMask={sleeves:[string,string]};
const TSHIRT_MASK_REVISION='sleeve-seams-v8';
// Native 1199 × 1312 coordinates, traced independently from each source photograph.
// Sleeve shapes intersect the source PNG alpha, so their effective outer boundary is
// the original pixel silhouette while these shared Bézier edges define the armholes.
const TSHIRT_PHOTO_MASKS:Record<TShirtPhotoView,TShirtPhotoMask>={
 front:{
  sleeves:[
   'M -18 266 H 158 C 178 286 217 309 247 337 C 259 394 269 454 272 520 C 275 577 273 629 266 655 C 261 673 255 696 246 704 L -18 724 Z',
   'M 1217 264 H 1042 C 1017 292 967 321 924 363 C 914 403 904 457 902 506 C 900 557 900 613 907 645 C 912 667 919 690 931 706 L 1217 724 Z'
  ]
 },
 back:{
  sleeves:[
   'M -18 251 H 159 C 185 271 226 304 252 332 C 258 378 266 429 269 473 C 273 531 273 598 267 645 C 263 668 256 695 245 704 L -18 724 Z',
   'M 1217 250 H 1041 C 1016 277 961 314 919 359 C 911 410 900 464 898 510 C 896 559 897 614 901 646 C 908 671 919 693 931 706 L 1217 724 Z'
  ]
 },
 left:{
  sleeves:[
   'M -18 279 H 221 C 230 271 250 268 264 264 C 284 264 309 275 330 285 C 370 301 409 345 423 384 C 435 424 415 477 394 521 C 375 563 364 602 349 640 C 343 656 338 667 329 676 C 320 689 295 689 275 683 L -18 717 Z',
   'M 1217 305 H 945 C 930 338 918 365 898 389 C 893 439 887 484 882 533 C 875 577 877 631 886 673 L 1217 694 Z'
  ]
 },
 right:{
  sleeves:[
   'M -18 314 H 240 C 247 328 255 338 261 354 C 264 397 276 438 285 478 C 291 516 296 546 298 574 C 296 610 288 650 283 676 L -18 701 Z',
   'M 1217 267 H 966 C 951 255 934 244 917 243 C 882 249 852 258 825 279 C 789 307 762 346 752 390 C 744 426 747 464 756 499 C 766 542 790 587 805 625 C 812 645 815 665 827 672 C 844 679 866 674 886 668 L 1217 688 Z'
  ]
 }
};

const makeTShirtSleeveMask=(view:TShirtPhotoView,width:number,height:number)=>{
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 const context=canvas.getContext('2d',{willReadFrequently:true});if(!context)return null;
 const paths=TSHIRT_PHOTO_MASKS[view].sleeves.map(path=>new Path2D(path));
 context.fillStyle='#fff';paths.forEach(path=>context.fill(path));
 return {coverage:context.getImageData(0,0,width,height).data,paths};
};

function TintedTShirtPhoto({view,design}:{view:TShirtPhotoView;design:Design}){
 const canvas=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  let cancelled=false;const image=new Image();image.decoding='async';
  image.onload=()=>{
   if(cancelled||!canvas.current)return;const context=canvas.current.getContext('2d',{willReadFrequently:true});if(!context)return;
   canvas.current.width=image.naturalWidth;canvas.current.height=image.naturalHeight;context.clearRect(0,0,image.naturalWidth,image.naturalHeight);context.drawImage(image,0,0);
   const pixels=context.getImageData(0,0,image.naturalWidth,image.naturalHeight);
   const sleeveMask=makeTShirtSleeveMask(view,image.naturalWidth,image.naturalHeight);if(!sleeveMask)return;
   const body=rgb(design.body),sleeves=rgb(design.sleeves),reference=158;
   for(let i=0;i<pixels.data.length;i+=4){
    if(pixels.data[i+3]===0)continue;
    const sleeveCoverage=sleeveMask.coverage[i+3]/255,target=[body[0]+(sleeves[0]-body[0])*sleeveCoverage,body[1]+(sleeves[1]-body[1])*sleeveCoverage,body[2]+(sleeves[2]-body[2])*sleeveCoverage];
    const targetLight=(target[0]+target[1]+target[2])/3;
    const light=(pixels.data[i]+pixels.data[i+1]+pixels.data[i+2])/3,contrast=targetLight<55?.34:targetLight>205?.72:.55,detail=(light-reference)*contrast;
    pixels.data[i]=Math.max(0,Math.min(255,target[0]+detail));pixels.data[i+1]=Math.max(0,Math.min(255,target[1]+detail));pixels.data[i+2]=Math.max(0,Math.min(255,target[2]+detail));
   }
   context.putImageData(pixels,0,0);
  };
  image.src=TSHIRT_PHOTO_PREVIEWS[view];return()=>{cancelled=true};
 },[view,design.body,design.sleeves,design.trim]);
 return <canvas ref={canvas} className={`jacket-photo tinted-photo tshirt-tinted-photo photo-${view}`} role="img" aria-label={`Photorealistic multi-color T-shirt, ${view} view`}/>;
}

type SweaterPhotoView='front'|'back'|'left'|'right';
type SweaterPhotoMask={sleeves:[string,string];trim:string[]};
// Independent 1254 × 1254 masks for the generated studio renders. The sleeve
// paths intentionally run beyond the garment silhouette: source alpha supplies
// the outer edge while these curves define the physical shoulder/armhole seam.
const SWEATER_PHOTO_MASKS:Record<SweaterPhotoView,SweaterPhotoMask>={
 front:{
  sleeves:[
   // Start where the dropped-shoulder stitching meets the outer silhouette.
   'M -10 292 H 164 C 190 308 215 326 241 346 C 263 362 286 378 299 394 C 298 464 296 576 289 648 C 281 746 263 880 263 972 C 262 992 260 1004 256 1017 C 250 1052 239 1092 226 1118 C 172 1170 70 1230 -10 1264 Z',
   'M 1264 285 H 1090 C 1066 300 1036 319 1009 338 C 985 354 964 372 950 383 C 952 472 954 588 959 676 C 963 786 978 910 978 973 C 980 996 985 1008 990 1020 C 995 1052 1001 1093 1010 1118 C 1064 1170 1166 1230 1264 1264 Z'
  ],
  trim:[
   'M 520 18 C 555 4 600 1 627 8 C 654 1 699 4 734 18 C 756 30 777 47 786 68 C 780 101 765 130 744 143 C 709 163 671 174 627 174 C 583 174 545 163 510 143 C 489 130 474 101 468 68 C 477 47 498 30 520 18 Z M 520 50 C 548 32 584 28 627 29 C 670 28 706 32 734 50 C 728 80 712 104 687 118 C 651 132 603 132 567 118 C 542 104 526 80 520 50 Z',
   'M 278 1095 C 441 1134 813 1134 976 1095 L 974 1218 C 791 1248 463 1248 280 1218 Z',
   'M 35 1115 C 96 1136 177 1138 247 1110 L 252 1258 H 37 Z',
   'M 1219 1115 C 1158 1136 1077 1138 1007 1110 L 1002 1258 H 1217 Z'
  ]
 },
 back:{
  sleeves:[
   'M -10 292 H 163 C 190 309 217 327 243 345 C 263 360 286 378 298 393 C 298 469 290 579 283 649 C 275 759 264 885 263 975 C 262 992 258 1006 255 1021 C 252 1058 245 1097 238 1118 C 187 1172 86 1230 -10 1264 Z',
   'M 1264 287 H 1090 C 1061 305 1036 321 1010 339 C 984 358 962 374 950 386 C 951 472 954 589 960 678 C 965 779 974 880 976 968 C 979 997 985 1010 990 1023 C 996 1059 1003 1098 1010 1118 C 1067 1172 1168 1230 1264 1264 Z'
  ],
  trim:[
   'M 481 13 C 528 1 726 1 773 13 L 780 86 C 721 108 533 108 474 86 Z M 514 43 C 559 33 695 33 740 43 L 741 68 C 696 82 558 82 513 68 Z',
   'M 278 1096 C 442 1135 812 1135 976 1096 L 975 1218 C 791 1247 463 1247 279 1218 Z',
   'M 35 1115 C 96 1136 176 1138 247 1110 L 252 1258 H 37 Z',
   'M 1219 1115 C 1158 1136 1078 1138 1007 1110 L 1002 1258 H 1217 Z'
  ]
 },
 left:{
  sleeves:[
   // Near arm: dropped shoulder, then the folds along the overlapping sleeve edge.
   'M 192 327 C 208 293 230 244 263 242 C 296 227 354 255 401 278 C 440 298 469 322 478 349 C 488 384 467 441 453 484 C 440 523 430 544 435 569 C 459 643 439 709 407 770 C 423 798 431 830 423 869 C 417 898 407 924 407 947 C 405 968 432 992 430 1029 C 431 1059 415 1085 401 1103 C 395 1111 404 1115 401 1123 C 392 1151 389 1180 394 1207 L 405 1264 H -10 V 330 Z',
   // Far arm: the torso hides the upper armhole below the short visible stitch.
   'M 970 319 C 960 349 946 387 917 403 C 921 462 918 526 915 572 C 914 622 918 674 923 721 C 927 772 934 824 937 877 C 943 936 938 978 926 1012 L 936 1102 H 1264 V 307 Z'
  ],
  trim:[
   'M 499 34 C 514 22 521 6 529 -4 H 804 L 804 102 C 797 95 792 91 786 86 C 793 106 794 126 784 142 C 772 166 739 171 710 166 C 634 156 566 100 499 34 Z M 573 46 C 594 56 621 58 650 62 C 692 67 731 70 760 89 C 758 107 742 122 722 126 C 693 131 658 118 628 101 C 605 87 588 65 573 46 Z',
   'M 401 1101 C 429 1093 448 1107 476 1103 C 507 1098 526 1094 553 1099 C 586 1106 604 1092 633 1093 C 655 1094 676 1084 699 1086 C 726 1089 735 1078 756 1081 C 791 1084 808 1074 825 1074 C 847 1074 856 1064 875 1065 C 886 1066 898 1064 913 1056 L 920 1215 L 391 1220 C 392 1175 391 1148 401 1123 C 404 1115 395 1111 401 1101 Z',
   'M 211 1160 C 223 1148 242 1138 265 1133 C 292 1126 308 1118 331 1116 C 352 1111 380 1115 400 1122 C 392 1150 389 1181 394 1210 L 401 1264 H 212 Z',
   'M 938 1008 C 956 1002 971 994 994 991 C 1013 988 1031 989 1043 985 C 1051 983 1060 985 1067 990 L 1076 1090 H 947 Z'
  ]
 },
 right:{
  sleeves:[
   // Far arm: stop at the curved torso edge all the way to the underarm gap.
   'M 261 320 C 273 351 282 377 302 389 C 298 449 302 517 301 577 C 301 636 304 710 304 766 C 308 804 311 843 302 885 C 294 929 289 963 289 1004 C 289 1029 291 1049 297 1060 L 278 1171 H -10 V 320 Z',
   // Near arm: includes the distinct bends where the sleeve folds over the torso.
   'M 1041 331 C 1030 309 1014 291 993 284 C 969 271 960 281 936 290 C 904 303 864 328 835 352 C 814 370 798 398 795 423 C 790 453 806 493 813 525 C 826 574 819 613 807 648 C 797 675 797 699 807 724 C 814 749 832 773 846 790 C 834 814 818 840 807 868 C 793 904 793 936 807 963 C 824 988 819 1006 804 1032 C 790 1057 784 1082 794 1107 C 800 1125 809 1138 811 1148 C 821 1170 813 1200 805 1225 L 801 1264 H 1264 V 330 Z'
  ],
  trim:[
   'M 465 89 L 475 69 L 515 -5 H 742 C 747 12 758 25 770 38 C 731 72 706 100 668 123 C 622 152 578 167 535 168 C 508 169 484 156 477 137 C 469 120 470 101 480 82 Z M 507 83 C 526 72 550 66 579 62 C 622 57 665 50 690 43 C 676 64 649 84 622 100 C 597 116 562 127 537 126 C 514 126 501 113 501 99 C 501 92 503 87 507 83 Z',
   'M 299 1085 C 311 1090 326 1087 335 1093 C 349 1101 371 1094 388 1099 C 408 1105 431 1101 450 1104 C 471 1109 492 1110 514 1107 C 539 1103 558 1114 583 1113 C 605 1112 622 1108 642 1113 C 663 1118 684 1119 704 1115 C 723 1111 740 1118 759 1116 C 775 1113 781 1109 794 1109 C 800 1125 809 1138 811 1148 C 821 1170 813 1200 805 1225 L 301 1233 Z',
   'M 808 1147 C 816 1125 835 1123 855 1124 C 893 1125 931 1143 964 1162 L 965 1264 H 790 C 797 1245 802 1226 806 1210 C 814 1179 819 1165 808 1147 Z',
   'M 152 1053 C 176 1037 205 1041 230 1045 C 252 1048 273 1054 287 1063 L 279 1170 H 147 Z'
  ]
 }
};

const makeSweaterMask=(view:SweaterPhotoView,width:number,height:number)=>{
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const context=canvas.getContext('2d',{willReadFrequently:true});if(!context)return null;
 const scaleX=width/1254,scaleY=height/1254;context.save();context.scale(scaleX,scaleY);context.fillStyle='#fff';SWEATER_PHOTO_MASKS[view].sleeves.forEach(path=>context.fill(new Path2D(path)));context.restore();const sleeves=context.getImageData(0,0,width,height).data;
 context.clearRect(0,0,width,height);context.save();context.scale(scaleX,scaleY);context.fillStyle='#fff';SWEATER_PHOTO_MASKS[view].trim.forEach(path=>context.fill(new Path2D(path),'evenodd'));context.restore();const trim=context.getImageData(0,0,width,height).data;
 return{sleeves,trim};
};

function TintedSweaterPhoto({view,design}:{view:SweaterPhotoView;design:Design}){
 const canvas=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  let cancelled=false;const image=new Image();image.decoding='async';image.onload=()=>{
   if(cancelled||!canvas.current)return;const context=canvas.current.getContext('2d',{willReadFrequently:true});if(!context)return;
   canvas.current.width=image.naturalWidth;canvas.current.height=image.naturalHeight;context.clearRect(0,0,image.naturalWidth,image.naturalHeight);context.drawImage(image,0,0);
   const pixels=context.getImageData(0,0,image.naturalWidth,image.naturalHeight),mask=makeSweaterMask(view,image.naturalWidth,image.naturalHeight);if(!mask)return;
   const palette={body:rgb(design.body),sleeves:rgb(design.sleeves),trim:rgb(design.trim)};const reference=151;
   for(let i=0;i<pixels.data.length;i+=4){
    if(pixels.data[i+3]===0)continue;const zone=mask.trim[i+3]>8?'trim':mask.sleeves[i+3]>8?'sleeves':'body';const target=palette[zone];const targetLight=(target[0]+target[1]+target[2])/3;
    const light=(pixels.data[i]+pixels.data[i+1]+pixels.data[i+2])/3,contrast=targetLight<55?.34:targetLight>205?.72:.55,detail=(light-reference)*contrast;
    pixels.data[i]=Math.max(0,Math.min(255,target[0]+detail));pixels.data[i+1]=Math.max(0,Math.min(255,target[1]+detail));pixels.data[i+2]=Math.max(0,Math.min(255,target[2]+detail));
   }
   context.putImageData(pixels,0,0);
  };image.src=SWEATER_PHOTO_PREVIEWS[view];return()=>{cancelled=true};
 },[view,design.body,design.sleeves,design.trim]);
 return <canvas ref={canvas} className={`jacket-photo tinted-photo sweater-tinted-photo photo-${view}`} role="img" aria-label={`Photorealistic multi-color crewneck sweater, ${view} view`}/>;
}

type VarsityPhotoView='front'|'back'|'left'|'right';
const VARSITY_REFERENCE_LIGHT:Record<VarsityZone,number>={body:53,sleeves:141,ribOuter:193,ribInner:36,buttons:190,pockets:147,lining:38};

function TintedVarsityPhoto({view,design}:{view:VarsityPhotoView;design:Design}){
 const canvas=useRef<HTMLCanvasElement>(null);
 const maskView=view==='left'||view==='right'?'side':view;
 const useOriginalSidePhoto=maskView==='side'&&design.ribStyle==='stripes'&&
  (Object.keys(DEFAULT_VARSITY_COLORS) as VarsityZone[]).every(zone=>design[zone].toUpperCase()===DEFAULT_VARSITY_COLORS[zone]);
 useEffect(()=>{
  let cancelled=false;
  const image=new Image();
  image.decoding='async';
  image.onload=()=>{
   if(cancelled||!canvas.current)return;
   const context=canvas.current.getContext('2d',{willReadFrequently:true});
   if(!context)return;
   const {naturalWidth:width,naturalHeight:height}=image;
   canvas.current.width=width;
   canvas.current.height=height;
   context.drawImage(image,0,0);
   // The source side photo already has the default materials and clean seam edges.
   if(useOriginalSidePhoto)return;
   const mask=getVarsityPhotoMask(maskView,width,height);
   if(!mask)return;
   const pixels=context.getImageData(0,0,width,height);
   const palette:Record<VarsityZone,number[]>={body:rgb(design.body),sleeves:rgb(design.sleeves),ribOuter:rgb(design.ribOuter),ribInner:rgb(design.ribInner),buttons:rgb(design.buttons),pockets:rgb(design.pockets),lining:rgb(design.lining)};
   for(let i=0;i<pixels.data.length;i+=4){
    if(pixels.data[i+3]===0)continue;
    const light=(pixels.data[i]+pixels.data[i+1]+pixels.data[i+2])/3;
    const material=VARSITY_PHOTO_ZONES[mask[i/4]];
    const zone=material==='rib'?'ribOuter':material;
    // Detect the knitted stripes only inside the rib mask. Shell highlights
    // stay in their own material, even when brighter than the pocket trim.
    const ribMix=material==='rib'?Math.max(0,Math.min(1,(light-82)/52)):1;
    const reference=material==='rib'
     ?VARSITY_REFERENCE_LIGHT.ribInner+ribMix*(VARSITY_REFERENCE_LIGHT.ribOuter-VARSITY_REFERENCE_LIGHT.ribInner)
     :VARSITY_REFERENCE_LIGHT[zone];
    const outerWeight=design.ribStyle==='stripes'?ribMix:1;
    const isShell=zone==='body'||zone==='sleeves';
    const contrast=zone==='buttons'?.62:isShell&&light>reference?.25:.48;
    const offset=(light-reference)*contrast;
    const detail=offset/(1+Math.abs(offset)/28);
    for(let channel=0;channel<3;channel++){
     const target=palette[zone][channel]*outerWeight+palette.ribInner[channel]*(1-outerWeight);
     pixels.data[i+channel]=target+detail;
    }
   }
   context.putImageData(pixels,0,0);
  };
  image.src=VARSITY_PHOTO_PREVIEWS[view];
  return()=>{cancelled=true};
 },[view,maskView,useOriginalSidePhoto,design.body,design.sleeves,design.ribOuter,design.ribInner,design.buttons,design.pockets,design.lining,design.ribStyle]);
 return <canvas ref={canvas} className={`jacket-photo tinted-photo photo-${view}`} role="img" aria-label={`Photorealistic multi-color varsity jacket, ${view} view`}/>;
}

function NameNumberMark({item}:{item:Decoration}){
 const outline=item.outlineWidth??2;
 return <span className="name-number-mark" style={{fontFamily:nameNumberFontFamily(item.font)}}><span className="uniform-name" style={{color:item.accentColor??'#F0F0ED'}}>{item.value||'NAME'}</span><span className="uniform-number" style={{color:item.color,WebkitTextStroke:outline?`${outline}px ${item.secondaryColor??'#F0F0ED'}`:'0 transparent',paintOrder:'stroke fill'}}>{item.customText||'00'}</span></span>;
}

function InitialsGraphic({value,font,fill,inner,outer}:{value:string;font?:NameNumberFont;fill:string;inner:string;outer:string}){
 const letters=(value||'ABC').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,4).split('');
 const startX=letters.length===1?110:letters.length===2?70:letters.length===3?44:32;
 const step=letters.length===2?80:letters.length===3?62:50;
 const startY=letters.length===1?120:letters.length===2?82:letters.length===3?64:52;
 const yStep=letters.length===2?48:letters.length===3?40:34;
 // Keep letter sizing in the SVG so html-to-image exports retain it without descendant CSS.
 return <svg className="initials-mark" viewBox="0 0 220 190" role="img" aria-label={`${letters.join('')} initials`} style={{fontFamily:nameNumberFontFamily(font??'winner')}}>{letters.map((letter,index)=>{const x=startX+index*step,y=startY+index*yStep;return <g key={`${letter}-${index}`} fontSize={84} fontWeight={900}><text x={x} y={y} textAnchor="middle" fill={fill} stroke={outer} strokeWidth="19" strokeLinejoin="round" paintOrder="stroke fill">{letter}</text><text x={x} y={y} textAnchor="middle" fill={fill} stroke={inner} strokeWidth="10" strokeLinejoin="round" paintOrder="stroke fill">{letter}</text><text x={x} y={y} textAnchor="middle" fill={fill}>{letter}</text></g>})}</svg>;
}

function InitialsMark({item}:{item:Decoration}){return <InitialsGraphic value={item.value} font={item.font??'winner'} fill={item.color} inner={item.secondaryColor??'#171717'} outer={item.accentColor??'#98989A'}/>}

function Jacket({design,previewMode,selectedDecoration,onSelectDecoration,onMoveDecoration}:{design:Design;previewMode:PreviewMode;selectedDecoration:string|null;onSelectDecoration:(id:string)=>void;onMoveDecoration:(id:string,x:number,y:number)=>void}){
 const wrap=useRef<HTMLDivElement>(null);
 const [drag,setDrag]=useState<{id:string;x:number;y:number;startX:number;startY:number;clientX:number;clientY:number;width:number;height:number}|null>(null);
 const visible=design.decorations.flatMap(item=>{
  const placement=PLACEMENTS.find(p=>p.id===item.placement);
  if(!placement)return [];
  const projection=artProjection(design.product,design.view,item.placement);
  return placement.view===design.view||projection?[{item,placement,projection}]:[];
 });
 const startDrag=(e:ReactPointerEvent<HTMLButtonElement>,item:Decoration,projection:ArtProjection|null)=>{
  if(!wrap.current||e.button!==0)return;
  const {width,height}=wrap.current.getBoundingClientRect();
  const dragWidth=projection?Math.min(width,height*projection.aspect)*projection.zoom*projection.offsetX:width;
  const dragHeight=projection?Math.min(height,width/projection.aspect)*projection.zoom*projection.offsetY:height;
  e.currentTarget.setPointerCapture(e.pointerId);
  onSelectDecoration(item.id);
  setDrag({id:item.id,x:item.x,y:item.y,startX:item.x,startY:item.y,clientX:e.clientX,clientY:e.clientY,width:dragWidth,height:dragHeight});
 };
 const move=(e:ReactPointerEvent<HTMLButtonElement>)=>{
  if(!drag||drag.id!==e.currentTarget.dataset.id)return;
  const x=Math.max(16,Math.min(84,drag.startX+(e.clientX-drag.clientX)/drag.width*100));
  const y=Math.max(15,Math.min(82,drag.startY+(e.clientY-drag.clientY)/drag.height*100));
  setDrag({...drag,x,y});
 };
 const product=PRODUCTS[design.product];const vectorProduct=(design.product==='sweater'||design.product==='tshirt')&&design.view==='detail';const tshirtTintable=design.product==='tshirt'&&design.view!=='detail';const sweaterTintable=design.product==='sweater'&&design.view!=='detail';const hoodieTintable=design.product==='hoodie'&&design.view!=='detail';const hoodieStudioOnly=design.product==='hoodie'&&!hoodieTintable;const varsityTintable=design.product==='varsity'&&design.view!=='detail';const photoMode=tshirtTintable||sweaterTintable||(!vectorProduct&&(previewMode==='studio'||hoodieTintable||hoodieStudioOnly||varsityTintable));
 return <div className={`jacket-wrap product-${design.product} view-${design.view} ${photoMode?'photo-mode':''}`} ref={wrap}>{vectorProduct?<GarmentSvg design={design}/>:tshirtTintable?<TintedTShirtPhoto key={`${design.view}-${TSHIRT_MASK_REVISION}`} view={design.view as TShirtPhotoView} design={design}/>:sweaterTintable?<TintedSweaterPhoto view={design.view as SweaterPhotoView} design={design}/>:hoodieTintable?<TintedHoodiePhoto view={design.view as HoodiePhotoView} design={design}/>:varsityTintable?<TintedVarsityPhoto view={design.view as VarsityPhotoView} design={design}/>:hoodieStudioOnly||previewMode==='studio'?<img className={`jacket-photo photo-${design.view}`} src={PHOTO_PREVIEWS[design.product][design.view]} alt={`Photorealistic ${product.name}, ${design.view} view`}/>:<GarmentSvg design={design}/>}
 {visible.map(({item:d,placement,projection})=>{
  const pos=drag?.id===d.id?drag:d;
  const x=projection?photoPosition(projection.x+(pos.x-placement.x)*projection.offsetX,projection,'x'):`${pos.x}%`;
  const y=projection?photoPosition(projection.y+(pos.y-placement.y)*projection.offsetY,projection,'y'):`${pos.y}%`;
  const scaleX=d.scale*(projection?.scaleX??1)*(d.flipX?-1:1);
  const scaleY=d.scale*(projection?.scaleY??1)*(d.flipY?-1:1);
  return <button key={d.id} data-id={d.id} className={`decoration decoration-${d.kind} ${selectedDecoration===d.id?'selected':''}`}
   style={{left:x,top:y,color:d.color,fontFamily:d.kind==='initials'?nameNumberFontFamily(d.font??'winner'):undefined,transform:`translate(-50%,-50%) rotate(${d.rotation}deg) scale(${scaleX}, ${scaleY})`}}
   onClick={()=>onSelectDecoration(d.id)} onPointerDown={e=>startDrag(e,d,projection)} onPointerMove={move}
   onPointerCancel={()=>setDrag(null)} onPointerUp={e=>{
    if(!drag||drag.id!==d.id)return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    if(drag.x!==drag.startX||drag.y!==drag.startY)onMoveDecoration(d.id,drag.x,drag.y);
    setDrag(null);
   }}
   aria-label={`Move ${d.name}. Drag to reposition`} title="Drag to reposition">
   {d.kind==='art'?<ArtMark id={d.value} label={d.customText} caption={d.artCaption} detail={d.detailColor} primary={d.color} secondary={d.secondaryColor} accent={d.accentColor}/>:d.kind==='upload'?<img className="upload-art" src={d.value} alt=""/>:d.kind==='name-number'?<NameNumberMark item={d}/>:d.kind==='initials'?<InitialsMark item={d}/>:<span className="text-glyph" style={{fontFamily:nameNumberFontFamily(d.font??'varsity'),WebkitTextStroke:d.outlineWidth?`${d.outlineWidth}px ${d.secondaryColor??'#171717'}`:'0 transparent',paintOrder:'stroke fill'}}>{d.value}</span>}
   {selectedDecoration===d.id&&<i className="selection-corner"/>}
  </button>;
 })}
 </div>;
}

function Toggle({checked,onChange,label,detail}:{checked:boolean;onChange:()=>void;label:string;detail:string}){return <button className="toggle-row" onClick={onChange} role="switch" aria-checked={checked}><span><b>{label}</b><small>{detail}</small></span><i className={checked?'on':''}><em/></i></button>}
function ColorSwatches({label,value,onChange}:{label:string;value:string;onChange:(color:string)=>void}){return <div className="layer-colors"><span>{label}</span><div>{COLORS.map(c=><button key={c.hex} aria-label={`Set ${label.toLowerCase()} ${c.name}`} className={value===c.hex?'active':''} style={{background:c.hex}} onClick={()=>onChange(c.hex)}/>)}</div></div>}
function GraduationEditor({item,style,onUpdate}:{item:Decoration;style:GraduationStyle;onUpdate:(update:Partial<Decoration>)=>void}){
 return <>
  <div className="personalization-fields">
   <label><span>Caption</span><input value={item.artCaption??style.caption} maxLength={GRADUATION_CAPTION_LIMIT} onChange={e=>onUpdate({artCaption:e.target.value})}/></label>
   <label><span>Year or number</span><input value={item.customText??style.number} maxLength={GRADUATION_NUMBER_LIMIT} onChange={e=>onUpdate({customText:e.target.value.toUpperCase().replace(/[^0-9X]/g,'')})}/></label>
  </div>
  <ColorSwatches label="Number fill" value={item.color} onChange={color=>onUpdate({color})}/>
  <ColorSwatches label="Number outline" value={item.secondaryColor??'#F0F0ED'} onChange={secondaryColor=>onUpdate({secondaryColor})}/>
  <ColorSwatches label="Caption color" value={item.accentColor??'#F0F0ED'} onChange={accentColor=>onUpdate({accentColor})}/>
  <ColorSwatches label={style.detailLabel} value={item.detailColor??GRADUATION_DETAIL_COLOR} onChange={detailColor=>onUpdate({detailColor})}/>
 </>;
}
function FontChoices({value,onChange}:{value:NameNumberFont;onChange:(font:NameNumberFont)=>void}){return <div className="font-choices">{NAME_NUMBER_FONTS.map(option=><button key={option.id} className={value===option.id?'active':''} style={{fontFamily:option.family}} onClick={()=>onChange(option.id)}><span>Aa</span><b>{option.label}</b></button>)}</div>}
function UploadPanel({inputRef,busy,onFile}:{inputRef:React.RefObject<HTMLInputElement|null>;busy:boolean;onFile:(file:File)=>void}){return <div className="upload-panel"><div className="upload-drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(busy)return;const file=e.dataTransfer.files[0];if(file)onFile(file)}}><span className="upload-icon">⇧</span><b>{busy?'PREPARING ARTWORK…':'DROP ARTWORK HERE'}</b><p>or choose a file from your device</p><input ref={inputRef} type="file" accept={UPLOAD_ACCEPT} disabled={busy} onChange={e=>{const file=e.target.files?.[0];if(file)onFile(file)}}/><button disabled={busy} onClick={()=>inputRef.current?.click()}>{busy?'PROCESSING…':'CHOOSE FILE'}</button></div><div className="upload-types"><span><b>JPG / PNG</b> Raster artwork</span><span><b>HEIC / HEIF</b> Converted locally</span><span><b>PDF</b> First page preview</span></div><p className="upload-privacy">Files up to 15 MB. Solid backgrounds are removed automatically when detected. Processing stays in your browser.</p></div>}
function NameNumberBuilder({uniformName,setUniformName,uniformNumber,setUniformNumber,font,setFont,nameColor,setNameColor,numberColor,setNumberColor,outlineColor,setOutlineColor,outlineWidth,setOutlineWidth,onAdd}:{uniformName:string;setUniformName:(value:string)=>void;uniformNumber:string;setUniformNumber:(value:string)=>void;font:NameNumberFont;setFont:(value:NameNumberFont)=>void;nameColor:string;setNameColor:(value:string)=>void;numberColor:string;setNumberColor:(value:string)=>void;outlineColor:string;setOutlineColor:(value:string)=>void;outlineWidth:OutlineWidth;setOutlineWidth:(value:OutlineWidth)=>void;onAdd:()=>void}){return <div className="design-mode-panel name-number-builder"><div className="mode-heading"><span>PLAYER PERSONALIZATION</span><b>Add a custom name & number</b></div><div className="personalization-fields"><label><span>NAME</span><input value={uniformName} maxLength={18} placeholder="e.g. AHMED" onChange={e=>setUniformName(e.target.value)}/></label><label><span>NUMBER</span><input inputMode="numeric" value={uniformNumber} maxLength={3} placeholder="27" onChange={e=>setUniformNumber(e.target.value.replace(/\D/g,'').slice(0,3))}/></label></div><p className="section-label">CHOOSE FONT</p><FontChoices value={font} onChange={setFont}/><div className="personalization-preview" style={{fontFamily:nameNumberFontFamily(font)}}><span style={{color:nameColor}}>{uniformName||'NAME'}</span><b style={{color:numberColor,WebkitTextStroke:outlineWidth?`${outlineWidth}px ${outlineColor}`:'0 transparent',paintOrder:'stroke fill'}}>{uniformNumber||'00'}</b></div><ColorSwatches label="Name color" value={nameColor} onChange={setNameColor}/><ColorSwatches label="Number fill" value={numberColor} onChange={setNumberColor}/><ColorSwatches label="Number outline" value={outlineColor} onChange={setOutlineColor}/><div className="outline-width"><span>OUTLINE STYLE</span><div>{([0,2,4] as OutlineWidth[]).map(width=><button key={width} className={outlineWidth===width?'active':''} onClick={()=>setOutlineWidth(width)}>{width===0?'NONE':width===2?'THIN':'BOLD'}</button>)}</div></div><button className="add-personalization" disabled={!uniformName.trim()&&!uniformNumber.trim()} onClick={onAdd}>ADD NAME & NUMBER</button></div>}
function NameNumberEditor({item,onUpdate}:{item:Decoration;onUpdate:(update:Partial<Decoration>)=>void}){return <div className="name-number-editor"><div className="personalization-fields"><label><span>NAME</span><input value={item.value} maxLength={18} onChange={e=>onUpdate({value:e.target.value})}/></label><label><span>NUMBER</span><input inputMode="numeric" value={item.customText??''} maxLength={3} onChange={e=>onUpdate({customText:e.target.value.replace(/\D/g,'').slice(0,3)})}/></label></div><p className="inspector-label">FONT</p><FontChoices value={item.font??'varsity'} onChange={font=>onUpdate({font})}/><ColorSwatches label="Name color" value={item.accentColor??'#F0F0ED'} onChange={accentColor=>onUpdate({accentColor})}/><ColorSwatches label="Number fill" value={item.color} onChange={color=>onUpdate({color})}/><ColorSwatches label="Number outline" value={item.secondaryColor??'#F0F0ED'} onChange={secondaryColor=>onUpdate({secondaryColor})}/><div className="outline-width compact"><span>OUTLINE STYLE</span><div>{([0,2,4] as OutlineWidth[]).map(width=><button key={width} className={(item.outlineWidth??2)===width?'active':''} onClick={()=>onUpdate({outlineWidth:width})}>{width===0?'NONE':width===2?'THIN':'BOLD'}</button>)}</div></div></div>}

function InitialsBuilder({value,setValue,font,setFont,fill,setFill,inner,setInner,outer,setOuter,onAdd}:{value:string;setValue:(value:string)=>void;font:NameNumberFont;setFont:(value:NameNumberFont)=>void;fill:string;setFill:(value:string)=>void;inner:string;setInner:(value:string)=>void;outer:string;setOuter:(value:string)=>void;onAdd:()=>void}){return <div className="design-mode-panel initials-builder"><div className="mode-heading"><span>STACKED MONOGRAM</span><b>Add custom initials</b></div><label className="initials-field"><span>INITIALS · UP TO 4 CHARACTERS</span><input value={value} maxLength={4} placeholder="ABC" onChange={e=>setValue(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,4))}/></label><p className="section-label">CHOOSE FONT</p><FontChoices value={font} onChange={setFont}/><div className="initials-preview"><InitialsGraphic value={value||'ABC'} font={font} fill={fill} inner={inner} outer={outer}/></div><ColorSwatches label="Text color" value={fill} onChange={setFill}/><ColorSwatches label="First outline" value={inner} onChange={setInner}/><ColorSwatches label="Second outline" value={outer} onChange={setOuter}/><button className="add-personalization" disabled={!value.trim()} onClick={onAdd}>ADD INITIALS</button></div>}
function InitialsEditor({item,onUpdate}:{item:Decoration;onUpdate:(update:Partial<Decoration>)=>void}){return <div className="initials-editor"><label className="initials-field"><span>INITIALS</span><input value={item.value} maxLength={4} onChange={e=>onUpdate({value:e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,4)})}/></label><p className="inspector-label">FONT</p><FontChoices value={item.font??'winner'} onChange={font=>onUpdate({font})}/><div className="inspector-initials-preview"><InitialsGraphic value={item.value} font={item.font??'winner'} fill={item.color} inner={item.secondaryColor??'#171717'} outer={item.accentColor??'#98989A'}/></div><ColorSwatches label="Text color" value={item.color} onChange={color=>onUpdate({color})}/><ColorSwatches label="First outline" value={item.secondaryColor??'#171717'} onChange={secondaryColor=>onUpdate({secondaryColor})}/><ColorSwatches label="Second outline" value={item.accentColor??'#98989A'} onChange={accentColor=>onUpdate({accentColor})}/></div>}

export default function DesignLabApp(){
 const navigate=useNavigate();
 const [design,setDesign]=useState<Design>(initialDesign); const [panel,setPanel]=useState<Panel>('color'); const [zone,setZone]=useState<Zone>('body');
 const [previewMode,setPreviewMode]=useState<PreviewMode>('studio');
 const [history,setHistory]=useState<Design[]>([]);const [future,setFuture]=useState<Design[]>([]);const [textDraft,setTextDraft]=useState('FORM');const [placement,setPlacement]=useState<Placement>('left-chest');
 const [designMode,setDesignMode]=useState<'library'|'upload'|'name-number'|'initials'>('library');const [uploading,setUploading]=useState(false);const uploadInput=useRef<HTMLInputElement>(null);
 const [uniformName,setUniformName]=useState('NAME');const [uniformNumber,setUniformNumber]=useState('27');const [uniformFont,setUniformFont]=useState<NameNumberFont>('varsity');const [uniformNameColor,setUniformNameColor]=useState('#F0F0ED');const [uniformNumberColor,setUniformNumberColor]=useState('#98989A');const [uniformOutlineColor,setUniformOutlineColor]=useState('#F0F0ED');const [uniformOutlineWidth,setUniformOutlineWidth]=useState<OutlineWidth>(2);
 const [initialsText,setInitialsText]=useState('ABC');const [initialsFont,setInitialsFont]=useState<NameNumberFont>('winner');const [initialsFill,setInitialsFill]=useState('#F0F0ED');const [initialsInner,setInitialsInner]=useState('#171717');const [initialsOuter,setInitialsOuter]=useState('#98989A');
 const [artCategory,setArtCategory]=useState<(typeof ART_CATEGORIES)[number]>('All');const [artSearch,setArtSearch]=useState('');const [selectedId,setSelectedId]=useState<string|null>(null);const [toast,setToast]=useState<string|null>(null);const [orderOpen,setOrderOpen]=useState(false);const timer=useRef<number|undefined>(undefined);const originalUploads=useRef(new Map<string,File>());
 const commit=(fn:(d:Design)=>Design)=>setDesign(current=>{setHistory(h=>[...h.slice(-24),current]);setFuture([]);return fn(current)});
 const notify=(m:string)=>{setToast(m);clearTimeout(timer.current);timer.current=window.setTimeout(()=>setToast(null),2200)};
 useEffect(()=>()=>clearTimeout(timer.current),[]);useEffect(()=>setPlacement('left-chest'),[design.product]);useEffect(()=>{const q=new URLSearchParams(location.search);q.set('primary',design.body);q.set('secondary',design.sleeves);q.set('hood',design.hood);q.set('trim',design.trim);q.set('ribOuter',design.ribOuter);q.set('ribInner',design.ribInner);q.delete('ribCenter');q.set('buttons',design.buttons);q.set('pockets',design.pockets);q.set('lining',design.lining);q.set('ribStyle',design.ribStyle);window.history.replaceState(null,'',`${location.pathname}?${q}`)},[design.body,design.sleeves,design.hood,design.trim,design.ribOuter,design.ribInner,design.buttons,design.pockets,design.lining,design.ribStyle]);
 const undo=()=>{if(!history.length)return;const prev=history[history.length-1];setHistory(h=>h.slice(0,-1));setFuture(f=>[design,...f]);setDesign(prev)};const redo=()=>{if(!future.length)return;const next=future[0];setHistory(h=>[...h,design]);setFuture(f=>f.slice(1));setDesign(next)};
 const changeView=(view:View)=>{setDesign(d=>({...d,view}));setPlacement(current=>PLACEMENTS.find(p=>p.id===current)?.view===view?current:DEFAULT_PLACEMENT_BY_VIEW[view])};const selected=design.decorations.find(d=>d.id===selectedId);const selectedArt=selected?.kind==='art'?ARTWORKS.find(a=>a.id===selected.value):undefined;const activeZones=design.product==='hoodie'?HOODIE_ZONES:design.product==='tshirt'?TSHIRT_ZONES:design.product==='sweater'?SWEATER_ZONES:VARSITY_ZONES;const activeZoneColor=design[zone];
 const filteredArt=useMemo(()=>ARTWORKS.filter(a=>(artCategory==='All'||a.category===artCategory)&&`${a.name} ${a.category}`.toLowerCase().includes(artSearch.toLowerCase())),[artCategory,artSearch]);
 const activePlacements=design.product==='tshirt'||design.product==='sweater'?PLACEMENTS.map(item=>item.id==='inside-lining'?{...item,label:'Inside neck',extra:undefined}:item):PLACEMENTS;
 const choosePlacement=(id:Placement)=>{setPlacement(id);setDesign(d=>({...d,view:PLACEMENTS.find(p=>p.id===id)!.view}))};
 const addDecoration=(kind:'text'|'art'|'upload',value:string,name:string,customText?:string,upload?:Omit<PreparedUpload,'value'>)=>{const intended=PLACEMENTS.find(p=>p.id===placement)!;const effectivePlacement=intended.view===design.view?placement:DEFAULT_PLACEMENT_BY_VIEW[design.view];const base=PLACEMENTS.find(p=>p.id===effectivePlacement)!;const art=kind==='art'?ARTWORKS.find(a=>a.id===value):undefined;const item:Decoration={id:`${kind}-${Date.now()}`,kind,value,name,customText,uploadAlternate:upload?.uploadAlternate,backgroundRemoved:upload?.backgroundRemoved,placement:effectivePlacement,color:kind==='text'?'#F0F0ED':art?.palette?.primary??'#D09B28',secondaryColor:art?.palette?.secondary??'#98989A',accentColor:art?.palette?.accent??'#F0F0ED',x:base.x,y:base.y,scale:kind==='art'?1.12:kind==='upload'?1.25:1,rotation:0,flipX:false,flipY:false};setPlacement(effectivePlacement);commit(d=>({...d,view:base.view,decorations:[...d.decorations,item]}));setSelectedId(item.id);setPanel(null);notify(`${name} added to ${base.label.toLowerCase()} — drag to reposition`);return item.id};
 const addNameNumber=()=>{const intended=PLACEMENTS.find(p=>p.id===placement)!;const effectivePlacement=intended.view===design.view?placement:DEFAULT_PLACEMENT_BY_VIEW[design.view];const base=PLACEMENTS.find(p=>p.id===effectivePlacement)!;const item:Decoration={id:`name-number-${Date.now()}`,kind:'name-number',value:uniformName.trim()||'NAME',name:'Custom name & number',customText:uniformNumber.trim()||'00',font:uniformFont,outlineWidth:uniformOutlineWidth,placement:effectivePlacement,color:uniformNumberColor,secondaryColor:uniformOutlineColor,accentColor:uniformNameColor,x:base.x,y:base.y,scale:base.view==='back'?1.25:.82,rotation:0,flipX:false,flipY:false};setPlacement(effectivePlacement);commit(d=>({...d,view:base.view,decorations:[...d.decorations,item]}));setSelectedId(item.id);setPanel(null);notify(`Name & number added to ${base.label.toLowerCase()} — drag to reposition`)};
 const addInitials=()=>{const intended=PLACEMENTS.find(p=>p.id===placement)!;const effectivePlacement=intended.view===design.view?placement:DEFAULT_PLACEMENT_BY_VIEW[design.view];const base=PLACEMENTS.find(p=>p.id===effectivePlacement)!;const item:Decoration={id:`initials-${Date.now()}`,kind:'initials',value:initialsText.trim()||'ABC',name:'Custom initials',font:initialsFont,placement:effectivePlacement,color:initialsFill,secondaryColor:initialsInner,accentColor:initialsOuter,x:base.x,y:base.y,scale:base.view==='back'?1.12:.78,rotation:0,flipX:false,flipY:false};setPlacement(effectivePlacement);commit(d=>({...d,view:base.view,decorations:[...d.decorations,item]}));setSelectedId(item.id);setPanel(null);notify(`Initials added to ${base.label.toLowerCase()} — drag to reposition`)};
 const handleUpload=async(file:File)=>{if(uploading)return;setUploading(true);try{const image=await prepareUpload(file);originalUploads.current.set(addDecoration('upload',image.value,file.name,undefined,image),file);if(image.backgroundRemoved)notify('Background removed — use Edit Design to restore it')}catch(error){notify(error instanceof Error?error.message:'Could not prepare this artwork')}finally{setUploading(false);if(uploadInput.current)uploadInput.current.value=''}};
 const updateDecoration=(id:string,u:Partial<Decoration>)=>commit(d=>({...d,decorations:d.decorations.map(x=>x.id===id?{...x,...u}:x)}));const removeDecoration=(id:string)=>{commit(d=>({...d,decorations:d.decorations.filter(x=>x.id!==id)}));setSelectedId(null);notify('Design element removed')};
 const save=()=>{try{localStorage.setItem('form-division-design',JSON.stringify(design));notify('Design saved to this browser')}catch{notify('This design is too large for browser storage — remove an upload and try again')}};const reset=()=>{commit(()=>defaultDesign());setPreviewMode('studio');setSelectedId(null);notify('Design reset')};
 const colorPanelTitle=design.product==='hoodie'?'Build your hoodie palette':design.product==='tshirt'?'Build your T-shirt palette':design.product==='sweater'?'Build your sweater palette':'Build your varsity palette';
 const colorPanelCopy=design.product==='hoodie'?'Choose a section first, then apply its color. The photographic preview keeps fabric texture and folds while each hoodie panel changes independently.':design.product==='tshirt'?'Choose the body or short sleeves. The crewneck collar follows the body color automatically while the photographic preview preserves real cotton texture, seams, folds, and lighting.':design.product==='sweater'?'Choose the fleece body, long sleeves, or rib trim and recolor the crewneck sweater instantly across every view.':'Choose a jacket group, then apply its color. Rib outer controls both the base rib and center stripe across the collar, cuffs, and waistband.';
 const recolorNote=design.product==='hoodie'?<div className="recolor-note"><b>4 INDEPENDENT HOODIE SECTIONS</b><span>Body, sleeves, hood, and rib/drawstring trim update separately on front and back.</span></div>:design.product==='tshirt'?<div className="recolor-note"><b>LIVE T-SHIRT PHOTO</b><span>Body with matching collar, plus short sleeves, recolor across the front, left, back, and right studio renders.</span></div>:design.product==='sweater'?<div className="recolor-note"><b>LIVE SWEATER PHOTO</b><span>Body, long sleeves, collar, cuffs, and waistband recolor across four independent studio views.</span></div>:<div className="recolor-note"><b>SIMPLIFIED VARSITY RIBS</b><span>Rib outer colors the base and center stripe together; rib inner controls the two supporting stripes.</span></div>;
 const panelContent=panel==='color'?<><div className="drawer-heading"><span>01</span><div><p>COLOR</p><h2>{colorPanelTitle}</h2></div></div><p className="drawer-copy">{colorPanelCopy}</p>{design.product==='varsity'&&<div className="rib-style-control"><span>RIB STYLE</span><div><button className={design.ribStyle==='plain'?'active':''} onClick={()=>{setPreviewMode('editable');commit(d=>({...d,ribStyle:'plain'}))}}>PLAIN</button><button className={design.ribStyle==='stripes'?'active':''} onClick={()=>{setPreviewMode('editable');commit(d=>({...d,ribStyle:'stripes'}))}}>STRIPES</button></div></div>}<div className={`zone-list ${design.product==='varsity'?'varsity-zone-list':''}`}>{activeZones.map(z=><button key={z.id} className={zone===z.id?'active':''} onClick={()=>setZone(z.id)}><i style={{background:design[z.id]}}/><span><b>{z.label}</b><small>{z.hint} · {displayColor(design[z.id])}</small></span><em>{zone===z.id?'✓':''}</em></button>)}</div><p className="section-label">SELECT {zone.replace(/([A-Z])/g,' $1').toUpperCase()} COLOR</p><div className="swatches">{COLORS.map(c=><button key={c.hex} className={activeZoneColor===c.hex?'active':''} onClick={()=>{setPreviewMode('editable');commit(d=>({...d,[zone]:c.hex}))}}><i style={{background:c.hex}}/><span>{c.name}</span></button>)}</div>{recolorNote}</>:
 panel==='designs'?<><div className="drawer-heading"><span>02</span><div><p>DESIGNS</p><h2>Artwork studio</h2></div></div><p className="drawer-copy">Choose a position, then add original art, upload a file, build a personalized player name and number, or create outlined initials.</p><div className="active-placement"><b>ACTIVE DESTINATION</b><span>{design.view} · {activePlacements.find(p=>p.id===placement)?.label}</span></div><p className="section-label">1 · CHOOSE POSITION</p><div className="position-grid">{activePlacements.map(p=><button key={p.id} className={placement===p.id?'active':''} onClick={()=>choosePlacement(p.id)}><span>{p.label}</span>{p.extra&&<small>{p.extra}</small>}</button>)}</div><p className="section-label">2 · CHOOSE DESIGN TYPE</p><div className="design-source-grid"><button className={designMode==='library'?'active':''} onClick={()=>setDesignMode('library')}><span>✎</span><b>TEXT & ORIGINAL ART</b><small>Build it in the studio</small></button><button className={designMode==='upload'?'active':''} onClick={()=>setDesignMode('upload')}><span>⇧</span><b>UPLOAD YOUR OWN</b><small>JPG, PNG, HEIC or PDF</small></button><button className={designMode==='name-number'?'active':''} onClick={()=>setDesignMode('name-number')}><span>27</span><b>CUSTOM NAME & NUMBER</b><small>Player personalization</small></button><button className={designMode==='initials'?'active':''} onClick={()=>setDesignMode('initials')}><span>ABC</span><b>CUSTOM INITIALS</b><small>Two editable outlines</small></button></div>{designMode==='library'?<div className="design-mode-panel"><div className="mode-heading"><span>STUDIO LIBRARY</span><b>Text & original designs</b></div><p className="section-label">CUSTOM TEXT</p><div className="text-add"><input aria-label="Custom text" value={textDraft} maxLength={14} onChange={e=>setTextDraft(e.target.value.toUpperCase())}/><button disabled={!textDraft.trim()} onClick={()=>addDecoration('text',textDraft.trim(),'Custom text')}>ADD</button></div><div className="library-head"><p className="section-label">ORIGINAL ART <span>{filteredArt.length} ITEMS</span></p><input type="search" placeholder="Search art" value={artSearch} onChange={e=>setArtSearch(e.target.value)}/></div><div className="category-strip">{ART_CATEGORIES.map(c=><button key={c} className={artCategory===c?'active':''} onClick={()=>setArtCategory(c)}>{c}</button>)}</div><div className="art-grid">{filteredArt.map(a=><button key={a.id} onClick={()=>addDecoration('art',a.id,a.name,a.defaultText)} title={`Add ${a.name}`}><ArtMark id={a.id} label={a.defaultText} primary={a.palette?.primary} secondary={a.palette?.secondary} accent={a.palette?.accent}/><small>{a.name}</small></button>)}</div>{!filteredArt.length&&<div className="empty-art">No artwork matches “{artSearch}”.</div>}</div>:designMode==='upload'?<div className="design-mode-panel"><div className="mode-heading"><span>CUSTOM FILE</span><b>Upload your own artwork</b></div><UploadPanel inputRef={uploadInput} busy={uploading} onFile={handleUpload}/></div>:designMode==='name-number'?<NameNumberBuilder uniformName={uniformName} setUniformName={setUniformName} uniformNumber={uniformNumber} setUniformNumber={setUniformNumber} font={uniformFont} setFont={setUniformFont} nameColor={uniformNameColor} setNameColor={setUniformNameColor} numberColor={uniformNumberColor} setNumberColor={setUniformNumberColor} outlineColor={uniformOutlineColor} setOutlineColor={setUniformOutlineColor} outlineWidth={uniformOutlineWidth} setOutlineWidth={setUniformOutlineWidth} onAdd={addNameNumber}/>:<InitialsBuilder value={initialsText} setValue={setInitialsText} font={initialsFont} setFont={setInitialsFont} fill={initialsFill} setFill={setInitialsFill} inner={initialsInner} setInner={setInitialsInner} outer={initialsOuter} setOuter={setInitialsOuter} onAdd={addInitials}/>}</>:
 <><div className="drawer-heading"><span>03</span><div><p>ADDITIONAL FEATURES</p><h2>Finish the build</h2></div></div><p className="drawer-copy">Optional construction details are included in your live unit estimate.</p><Toggle checked={design.quiltedLining} onChange={()=>commit(d=>({...d,quiltedLining:!d.quiltedLining}))} label="Quilted lining" detail="Extra warmth · included"/><Toggle checked={design.insidePocket} onChange={()=>commit(d=>({...d,insidePocket:!d.insidePocket}))} label="Inside pocket" detail="Secure phone pocket · included"/><div className="material-note"><span>♻</span><div><b>Lower-impact materials</b><p>The shell uses 65% recycled polyurethane. Rib contains recycled cotton.</p></div></div></>;
 const product=PRODUCTS[design.product],basePrice=BASE_PRICE[design.product],billableArtworkCount=design.decorations.filter(d=>d.kind==='art'||d.kind==='upload'||d.kind==='name-number'||d.kind==='initials').length,artworkSurcharge=artworkSurchargeFor(billableArtworkCount),liningUpcharge=design.product!=='tshirt'&&design.product!=='sweater'&&design.decorations.some(d=>d.placement==='inside-lining')?15:0,effectivePrice=basePrice+artworkSurcharge+liningUpcharge,total=effectivePrice*design.quantity;
 return <div className="app-shell"><header className="topbar"><button className="outline-btn exit" aria-label="Exit to the UniformConnect homepage" onClick={()=>navigate('/')}><Icon name="back"/> EXIT</button><div className="history-controls"><button onClick={undo} disabled={!history.length}><Icon name="undo"/></button><button onClick={redo} disabled={!future.length}><Icon name="redo"/></button></div><Logo/><div className="header-actions"><button className="outline-btn" onClick={save}><Icon name="save"/> SAVE DESIGN</button><button className="solid-btn" onClick={()=>setOrderOpen(true)}><Icon name="cart"/> START AN ORDER</button><button className="solid-btn contact" onClick={()=>{setSelectedId(null);setPanel('features')}}><Icon name="help"/> CONTACT US</button></div></header>
 <main className={`workspace ${panel?'drawer-open':''} ${selected?'object-editing':''}`}><nav className="tool-rail" aria-label="Design tool categories"><button className={panel==='color'?'active':''} onClick={()=>{setSelectedId(null);setPanel(panel==='color'?null:'color')}}><Icon name="drop"/><span>COLOR</span><b>›</b></button><button className={panel==='designs'?'active':''} onClick={()=>{setSelectedId(null);setPanel(panel==='designs'?null:'designs')}}><Icon name="shirt"/><span>DESIGNS</span><b>›</b></button><button className={panel==='features'?'active':''} onClick={()=>{setSelectedId(null);setPanel(panel==='features'?null:'features')}}><Icon name="plus"/><span>ADDITIONAL<br/>FEATURES</span><b>›</b></button><button className="reset" onClick={reset}>RESET</button></nav>
 {panel&&<aside className="config-drawer"><button className="drawer-close" onClick={()=>setPanel(null)}>×</button>{panelContent}</aside>}
 <section className="stage" aria-label="Product preview"><div className="stage-kicker">DESIGN LAB <span>/</span> {product.code} <b>FREE STUDIO PACK</b></div>{(design.product==='hoodie'||design.product==='tshirt'||design.product==='sweater')&&design.view==='detail'?<div className="live-photo-badge"><i/> STUDIO DETAIL</div>:(design.product==='hoodie'||design.product==='tshirt'||design.product==='sweater'||design.view!=='detail')?<div className="live-photo-badge"><i/> LIVE PHOTO COLOR</div>:<div className="preview-switch" aria-label="Preview quality"><button className={previewMode==='studio'?'active':''} onClick={()=>setPreviewMode('studio')}>STUDIO PHOTO</button><button className={previewMode==='editable'?'active':''} onClick={()=>setPreviewMode('editable')}>LIVE COLOR</button></div>}<Jacket design={design} previewMode={previewMode} selectedDecoration={selectedId} onSelectDecoration={id=>{setSelectedId(id);setPanel(null)}} onMoveDecoration={(id,x,y)=>updateDecoration(id,{x,y})}/>
 {selected&&<aside className="object-inspector"><div className="object-title"><span><small>EDIT DESIGN</small><b>{selected.name}</b></span><button onClick={()=>setSelectedId(null)}>×</button></div>{selected.kind==='text'&&<input className="object-text" aria-label="Edit selected text" value={selected.value} maxLength={14} onChange={e=>updateDecoration(selected.id,{value:e.target.value.toUpperCase()})}/>}
 {selected.kind==='text'&&<div className="name-number-editor">
   <p className="inspector-label">FONT</p>
   <FontChoices value={selected.font??'varsity'} onChange={font=>updateDecoration(selected.id,{font})}/>
   <div className="outline-width compact"><span>OUTLINE STYLE</span><div>
     {([0,2,4] as const).map(width=><button key={width} aria-pressed={(selected.outlineWidth??0)===width}
       className={(selected.outlineWidth??0)===width?'active':''} onClick={()=>updateDecoration(selected.id,{outlineWidth:width})}>
       {width===0?'NONE':width===2?'THIN':'BOLD'}</button>)}
   </div></div>
   {!!selected.outlineWidth&&<ColorSwatches label="Outline color" value={selected.secondaryColor??'#171717'} onChange={secondaryColor=>updateDecoration(selected.id,{secondaryColor})}/>}
 </div>}
 {selectedArt?.graduation&&<GraduationEditor item={selected} style={selectedArt.graduation} onUpdate={update=>updateDecoration(selected.id,update)}/>} {selected.kind==='art'&&selectedArt?.editableLabel&&<label className="object-custom"><span>{selectedArt.editableLabel}</span><input aria-label={`Edit ${selectedArt.editableLabel}`} value={selected.customText??''} maxLength={10} onChange={e=>updateDecoration(selected.id,{customText:e.target.value.toUpperCase()})}/></label>}{selected.kind==='name-number'&&<NameNumberEditor item={selected} onUpdate={update=>updateDecoration(selected.id,update)}/>} {selected.kind==='initials'&&<InitialsEditor item={selected} onUpdate={update=>updateDecoration(selected.id,update)}/>} {!selectedArt?.graduation&&selected.kind!=='upload'&&selected.kind!=='name-number'&&selected.kind!=='initials'&&<ColorSwatches label={selected.kind==='art'?'Primary':'Color'} value={selected.color} onChange={color=>updateDecoration(selected.id,{color})}/>} {selected.kind==='art'&&selectedArt?.layers&&<ColorSwatches label="Secondary" value={selected.secondaryColor??'#98989A'} onChange={secondaryColor=>updateDecoration(selected.id,{secondaryColor})}/>} {selected.kind==='art'&&selectedArt?.layers===3&&<ColorSwatches label="Outline / accent" value={selected.accentColor??'#F0F0ED'} onChange={accentColor=>updateDecoration(selected.id,{accentColor})}/>}{selected.kind==='upload'&&selected.uploadAlternate&&<Toggle label="Remove background" detail="Switch between the cutout and original" checked={!!selected.backgroundRemoved} onChange={()=>updateDecoration(selected.id,{value:selected.uploadAlternate,uploadAlternate:selected.value,backgroundRemoved:!selected.backgroundRemoved})}/>}<div className="object-actions"><button onClick={()=>updateDecoration(selected.id,{scale:Math.max(.55,selected.scale-.15)})}>− SIZE</button><button onClick={()=>updateDecoration(selected.id,{scale:Math.min(2.1,selected.scale+.15)})}>+ SIZE</button><button onClick={()=>updateDecoration(selected.id,{rotation:selected.rotation-15})}>↶ 15°</button><button onClick={()=>updateDecoration(selected.id,{rotation:selected.rotation+15})}>↷ 15°</button><button onClick={()=>updateDecoration(selected.id,{flipX:!selected.flipX})}>⇆ FLIP</button><button className="delete-object" onClick={()=>removeDecoration(selected.id)}>DELETE</button></div><p>Drag the selected object directly on the garment.</p></aside>}
 <div className="view-controls"><button className="arrow" onClick={()=>{const i=VIEWS.findIndex(v=>v.id===design.view);changeView(VIEWS[(i+4)%5].id)}}>‹</button><div>{VIEWS.map(v=><button key={v.id} className={design.view===v.id?'active':''} onClick={()=>changeView(v.id)}><i><span className={`mini-jacket mini-${v.id}`}/></i><small>{v.label}</small></button>)}</div><button className="arrow" onClick={()=>{const i=VIEWS.findIndex(v=>v.id===design.view);changeView(VIEWS[(i+1)%5].id)}}>›</button></div></section>
 <aside className="quote-panel">
  <div className="quote-head"><span><small>{product.code}</small><h1>{product.name}</h1></span><button>⌃</button></div>
  <div className="product-picker" aria-label="Choose a garment"><button className={design.product==='hoodie'?'active':''} onClick={()=>{commit(d=>({...d,product:'hoodie',view:'front'}));setZone('body');setPreviewMode('studio');setSelectedId(null)}}><b>H2001</b><span>Pullover Hoodie</span></button><button className={design.product==='varsity'?'active':''} onClick={()=>{commit(d=>({...d,product:'varsity',view:'front'}));setZone('body');setPreviewMode('studio');setSelectedId(null)}}><b>R1043</b><span>Varsity Jacket</span></button><button className={design.product==='tshirt'?'active':''} onClick={()=>{commit(d=>({...d,product:'tshirt',view:'front'}));setZone('body');setPreviewMode('editable');setSelectedId(null)}}><b>T1001</b><span>Custom T-Shirt</span></button><button className={design.product==='sweater'?'active':''} onClick={()=>{commit(d=>({...d,product:'sweater',view:'front'}));setZone('body');setPreviewMode('editable');setSelectedId(null)}}><b>S2001</b><span>Crewneck Sweater</span></button></div>
  <div className="production-badge"><span>◎</span><p><b>Production preview</b><small>Distinct front, side, back & detail renders</small></p></div>
  <a className="product-link" href={product.source} target="_blank" rel="noreferrer">VIEW SOURCE PRODUCT <span>↗</span></a>
  <div className="eco-row"><span>♻</span><b>{design.product==='tshirt'?'PREMIUM COTTON JERSEY':design.product==='sweater'?'PREMIUM BRUSHED FLEECE':'CONTAINS RECYCLED FABRICS'}</b><em>›</em></div>
  <div className="price-block"><div><strong>AED&nbsp;&nbsp;{effectivePrice}</strong><span> EACH</span></div><p>Base AED {basePrice} · {billableArtworkCount} artwork item{billableArtworkCount===1?'':'s'}{artworkSurcharge?` · +AED ${artworkSurcharge}`:' · included'}{liningUpcharge?' · Lining +AED 15':''}</p><button onClick={()=>notify('The first 2 artwork, upload, name & number, or initials items are included. Each additional pair adds AED 15. Inside lining adds AED 15 per hoodie or jacket.')}>PRICING RULES <span>＋</span></button></div>
  <div className="quantity-block"><label>ESTIMATED QUANTITY</label><div className="stepper"><button onClick={()=>commit(d=>({...d,quantity:Math.max(25,d.quantity-5)}))}><Icon name="minus"/></button><input type="number" min="25" value={design.quantity} onChange={e=>commit(d=>({...d,quantity:Math.max(25,Number(e.target.value)||25)}))}/><button onClick={()=>commit(d=>({...d,quantity:d.quantity+5}))}><Icon name="plus"/></button></div><p>Minimum order: <b>25 units</b>.</p></div>
  <dl className="facts"><div><dt>Production time <span>ⓘ</span></dt><dd>{product.production}</dd></div><div><dt>Minimum units <span>ⓘ</span></dt><dd>25 pieces</dd></div><div><dt>Ships to <span>ⓘ</span></dt><dd>UAE (Coming soon to the GCC)</dd></div></dl>
  <div className="help-card"><span>Need help or design advice?</span><button onClick={()=>notify('A design specialist will reply within one business day')}>HELP & SUPPORT <b>↗</b></button></div>
  <div className="total"><span><small>TOTAL ESTIMATE</small><b>{design.quantity} units · AED {effectivePrice} each</b></span><strong>AED&nbsp;&nbsp;{total.toLocaleString()}</strong></div>
 </aside></main>
 {toast&&<div className="toast" role="status">✓ {toast}</div>}{orderOpen&&<OrderCheckout design={design} productCode={product.code} productName={product.name} unitPrice={effectivePrice} total={total} originals={originalUploads.current} onClose={()=>setOrderOpen(false)} renderView={view=><Jacket design={{...design,view}} previewMode="editable" selectedDecoration={null} onSelectDecoration={()=>{}} onMoveDecoration={()=>{}}/>}/>}</div>;
}
