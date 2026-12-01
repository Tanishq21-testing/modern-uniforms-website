import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { useNavigate } from 'react-router-dom';
// Ported from the standalone UniformConnect Design Lab (React 19). Styles live in
// designlab.css (imported by the page) and are scoped to the .uc-designlab wrapper.

type Panel='color'|'designs'|'features'|null;
type View='front'|'left'|'back'|'right'|'detail';
type PreviewMode='studio'|'editable';
type Product='hoodie'|'varsity';
type HoodieZone='body'|'sleeves'|'hood'|'trim';
type VarsityZone='body'|'sleeves'|'ribOuter'|'ribInner'|'ribCenter'|'buttons'|'pockets'|'lining';
type Zone=HoodieZone|VarsityZone;
type Placement='right-chest'|'left-chest'|'left-sleeve'|'back-center'|'right-sleeve'|'inside-lining';
type NameNumberFont='varsity'|'oswald'|'brando'|'lobster'|'impact';
type OutlineWidth=0|2|4;
type Decoration={id:string;kind:'text'|'art'|'upload'|'name-number';value:string;name:string;customText?:string;font?:NameNumberFont;outlineWidth?:OutlineWidth;placement:Placement;color:string;secondaryColor?:string;accentColor?:string;x:number;y:number;scale:number;rotation:number;flipX:boolean;flipY:boolean};
type Design={product:Product;body:string;sleeves:string;hood:string;trim:string;ribOuter:string;ribInner:string;ribCenter:string;buttons:string;pockets:string;lining:string;ribStyle:'plain'|'stripes';quantity:number;view:View;quiltedLining:boolean;insidePocket:boolean;decorations:Decoration[]};
type ArtCategory='Graduation'|'Varsity'|'Sports'|'Symbols'|'Music';
type ArtDefinition={id:string;name:string;category:ArtCategory;defaultText?:string;editableLabel?:string;layers?:2|3;palette?:{primary:string;secondary:string;accent:string}};

const VIEWS:{id:View;label:string}[]=[{id:'front',label:'Front'},{id:'left',label:'Left'},{id:'back',label:'Back'},{id:'right',label:'Right'},{id:'detail',label:'Details'}];
const COLORS=[{name:'Jet black',hex:'#171717'},{name:'Warm white',hex:'#F0F0ED'},{name:'Stone grey',hex:'#98989A'},{name:'Forest',hex:'#214B3B'},{name:'Cobalt',hex:'#214B9B'},{name:'Oxblood',hex:'#7F1D2D'},{name:'Burnt orange',hex:'#C65F2A'},{name:'Mustard',hex:'#D09B28'}];
const HOODIE_ZONES:{id:HoodieZone;label:string;hint:string}[]=[{id:'body',label:'Hoodie body',hint:'Main fleece panel'},{id:'sleeves',label:'Sleeves',hint:'Left & right sleeves'},{id:'hood',label:'Hood',hint:'Outer hood panel'},{id:'trim',label:'Rib & drawstrings',hint:'Cuffs, waistband & cords'}];
const VARSITY_ZONES:{id:VarsityZone;label:string;hint:string}[]=[{id:'body',label:'Jacket body',hint:'Faux leather shell'},{id:'sleeves',label:'Sleeves',hint:'Left & right sleeves'},{id:'ribOuter',label:'Rib outer',hint:'Collar, cuffs & waistband'},{id:'ribInner',label:'Rib inner stripe',hint:'Two supporting stripes'},{id:'ribCenter',label:'Rib center stripe',hint:'Middle accent stripe'},{id:'buttons',label:'Buttons',hint:'Front snap buttons'},{id:'pockets',label:'Pocket trim',hint:'Front pocket openings'},{id:'lining',label:'Inside lining',hint:'Interior color'}];
const PLACEMENTS:{id:Placement;label:string;view:View;x:number;y:number;extra?:string}[]=[
 {id:'right-chest',label:'Chest right',view:'front',x:39,y:39},{id:'left-chest',label:'Chest left',view:'front',x:61,y:39},
 {id:'back-center',label:'Back center',view:'back',x:50,y:43},
 {id:'left-sleeve',label:'Sleeve left',view:'left',x:49,y:44},{id:'right-sleeve',label:'Sleeve right',view:'right',x:51,y:44},
 {id:'inside-lining',label:'Inside lining',view:'detail',x:56,y:49,extra:'+AED 20'}];
const DEFAULT_PLACEMENT_BY_VIEW:Record<View,Placement>={front:'left-chest',left:'left-sleeve',back:'back-center',right:'right-sleeve',detail:'inside-lining'};
const MAX_UPLOAD_BYTES=15*1024*1024;
const UPLOAD_ACCEPT='.jpg,.jpeg,.png,.heic,.heif,.pdf,image/jpeg,image/png,image/heic,image/heif,application/pdf';
const CLASS_PALETTE={primary:'#171717',secondary:'#98989A',accent:'#F0F0ED'};
const NAME_NUMBER_FONTS:{id:NameNumberFont;label:string;family:string}[]=[
 {id:'varsity',label:'Varsity',family:"'Graduate','Arial Black',sans-serif"},
 {id:'oswald',label:'Oswald Bold',family:"'Oswald','Arial Narrow',sans-serif"},
 {id:'brando',label:'Brando',family:"'Bree Serif',Georgia,serif"},
 {id:'lobster',label:'Lobster',family:"'Lobster',cursive"},
 {id:'impact',label:'Impact',family:"Impact,'Anton','Arial Black',sans-serif"},
];
const nameNumberFontFamily=(font?:NameNumberFont)=>NAME_NUMBER_FONTS.find(option=>option.id===(font??'varsity'))?.family??NAME_NUMBER_FONTS[0].family;
const ARTWORKS:ArtDefinition[]=[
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
 varsity:{front:'/assets/product/varsity-front-v1.png',back:'/assets/product/varsity-back-v1.png',left:'/assets/product/varsity-left-v1.png',right:'/assets/product/varsity-left-v1.png',detail:'/assets/product/varsity-front-v1.png'}
};
const HOODIE_TINTABLE_PREVIEWS={front:'/assets/product/hoodie-neutral-front-v1.png',back:'/assets/product/hoodie-neutral-back-v1.png',left:'/assets/product/hoodie-left-v1.png',right:'/assets/product/hoodie-left-v1.png'} as const;
const VARSITY_PHOTO_PREVIEWS={front:'/assets/product/varsity-front-v1.png',back:'/assets/product/varsity-back-v1.png',left:'/assets/product/varsity-left-v1.png',right:'/assets/product/varsity-left-v1.png'} as const;
const PRODUCTS:Record<Product,{code:string;name:string;shortName:string;production:string;source:string}>={
 hoodie:{code:'H2001',name:'Heavyweight Pullover Hoodie',shortName:'Pullover Hoodie',production:'4–6 weeks',source:'https://www.printful.com/custom/mens/hoodies'},
 varsity:{code:'R1043',name:'Faux Leather Letterman Jacket',shortName:'Varsity Jacket',production:'4–6 weeks',source:'https://www.reformclothing.com/us/products/custom-letterman-jackets/faux-leather-letterman-jacket'}
};

const drawImageBlob=async(blob:Blob,preserveTransparency=false)=>{
 const bitmap=await createImageBitmap(blob);const limit=1200;const ratio=Math.min(1,limit/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio));const context=canvas.getContext('2d');if(!context)throw new Error('Could not prepare this image');context.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();return canvas.toDataURL(preserveTransparency?'image/png':'image/webp',.9);
};
const prepareUpload=async(file:File)=>{
 if(file.size>MAX_UPLOAD_BYTES)throw new Error('Please choose a file under 15 MB');
 const extension=file.name.split('.').pop()?.toLowerCase()??'';const accepted=['jpg','jpeg','png','heic','heif','pdf'];if(!accepted.includes(extension))throw new Error('Use a JPG, PNG, HEIC, HEIF, or PDF file');
 if(extension==='pdf'||file.type==='application/pdf'){
  const pdfjs=await import('pdfjs-dist');const worker=await import('pdfjs-dist/build/pdf.worker.min.mjs?url');pdfjs.GlobalWorkerOptions.workerSrc=worker.default;const pdf=await pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;const page=await pdf.getPage(1);const original=page.getViewport({scale:1});const viewport=page.getViewport({scale:Math.min(2,1200/Math.max(original.width,original.height))});const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);const context=canvas.getContext('2d');if(!context)throw new Error('Could not render this PDF');await page.render({canvas,canvasContext:context,viewport}).promise;const result=canvas.toDataURL('image/webp',.9);await pdf.cleanup();return result;
 }
 if(['heic','heif'].includes(extension)||file.type==='image/heic'||file.type==='image/heif'){
  const heic2any=(await import('heic2any')).default;const converted=await heic2any({blob:file,toType:'image/png',quality:.92});return drawImageBlob(Array.isArray(converted)?converted[0]:converted,true);
 }
 return drawImageBlob(file,extension==='png');
};

const getQueryColor=(key:string,fallback:string)=>{const value=new URLSearchParams(location.search).get(key);return value&&/^#[0-9a-f]{6}$/i.test(value)?value:fallback};
const defaultDesign=():Design=>{const body=getQueryColor('primary','#171717');const trim=getQueryColor('trim','#F0F0ED');return{product:'hoodie',body,sleeves:getQueryColor('secondary','#98989A'),hood:getQueryColor('hood',body),trim,ribOuter:getQueryColor('ribOuter','#98989A'),ribInner:getQueryColor('ribInner','#171717'),ribCenter:getQueryColor('ribCenter','#F0F0ED'),buttons:getQueryColor('buttons','#F0F0ED'),pockets:getQueryColor('pockets','#F0F0ED'),lining:getQueryColor('lining','#171717'),ribStyle:new URLSearchParams(location.search).get('ribStyle')==='plain'?'plain':'stripes',quantity:25,view:'front',quiltedLining:false,insidePocket:true,decorations:[]}};
const normalize=(item:Partial<Decoration>&{id:string;value:string}):Decoration=>{
 const legacy=item.placement===('back' as Placement)?'back-center':item.placement;
 const placement=(PLACEMENTS.some(p=>p.id===legacy)?legacy:'left-chest') as Placement; const base=PLACEMENTS.find(p=>p.id===placement)!;
 const kind=item.kind==='text'||item.kind==='upload'||item.kind==='name-number'?item.kind:'art';const value=kind==='art'?(LEGACY_ART_IDS[item.value]??item.value):item.value;const art=ARTWORKS.find(a=>a.id===value);
 return{id:item.id,kind,value,name:art?.name??item.name??(kind==='text'?'Custom text':kind==='upload'?'Uploaded artwork':kind==='name-number'?'Custom name & number':'Artwork'),customText:item.customText??art?.defaultText,font:item.font??'varsity',outlineWidth:item.outlineWidth??2,placement,color:item.color??art?.palette?.primary??'#F4F1E8',secondaryColor:item.secondaryColor??art?.palette?.secondary??'#98989A',accentColor:item.accentColor??art?.palette?.accent??'#F0F0ED',x:item.x??base.x,y:item.y??base.y,scale:item.scale??1,rotation:item.rotation??0,flipX:item.flipX??false,flipY:item.flipY??false};
};
const initialDesign=():Design=>{try{const saved=localStorage.getItem('form-division-design');if(!saved)return defaultDesign();const parsed=JSON.parse(saved) as Partial<Design>;if(!parsed.body||!parsed.sleeves||!Array.isArray(parsed.decorations))return defaultDesign();return{...defaultDesign(),...parsed,quantity:Math.max(25,parsed.quantity??25),decorations:parsed.decorations.map(i=>normalize(i as Decoration))}}catch{return defaultDesign()}};

const Icon=({name}:{name:'back'|'undo'|'redo'|'drop'|'shirt'|'plus'|'save'|'cart'|'help'|'minus'})=>{
 const paths:Record<string,React.ReactNode>={back:<><path d="m15 18-6-6 6-6"/><path d="M9 12h10"/></>,undo:<><path d="M9 7 4 12l5 5"/><path d="M4 12h9a6 6 0 0 1 6 6"/></>,redo:<><path d="m15 7 5 5-5 5"/><path d="M20 12h-9a6 6 0 0 0-6 6"/></>,drop:<path d="M12 3s6 6.3 6 11a6 6 0 0 1-12 0c0-4.7 6-11 6-11Z"/>,shirt:<path d="m8 4-5 3 2 5 3-1v9h8v-9l3 1 2-5-5-3a5 5 0 0 1-8 0Z"/>,plus:<><circle cx="12" cy="12" r="8"/><path d="M12 8v8M8 12h8"/></>,save:<><path d="M5 4h12l2 2v14H5Z"/><path d="M8 4v6h8V4M8 20v-6h8v6"/></>,cart:<><path d="M3 4h2l2 11h10l2-7H6"/><circle cx="9" cy="19" r="1"/><circle cx="17" cy="19" r="1"/></>,help:<><circle cx="12" cy="12" r="9"/><path d="M9.8 9a2.3 2.3 0 1 1 3.4 2c-.8.5-1.2 1-1.2 2M12 17h.01"/></>,minus:<path d="M6 12h12"/>};
 return <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
};
const Logo=()=> <div className="brand"><span className="brand-mark"><i/><i/><i/></span><span><b>UniformConnect</b><small>CUSTOM UNIFORM STUDIO</small></span></div>;
const BASE_PRICE:Record<Product,number>={hoodie:120,varsity:175};
const artworkSurchargeFor=(count:number)=>Math.max(0,Math.ceil(count/2)-1)*15;
const displayColor=(hex:string)=>COLORS.find(c=>c.hex.toLowerCase()===hex.toLowerCase())?.name??hex;

function ArtMark({id,label,primary='#242424',secondary='#8A8A8A',accent='#F2F0E8'}:{id:string;label?:string;primary?:string;secondary?:string;accent?:string}){
 const copy=(label||ARTWORKS.find(a=>a.id===id)?.defaultText||'').toUpperCase().slice(0,10);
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

function GarmentSvg({design}:{design:Design}){
 if(design.product==='hoodie')return <HoodieSvg design={design}/>;
 const side=design.view==='left'||design.view==='right';
 const ribFill=design.ribStyle==='stripes'?'url(#varsityRibStripes)':design.ribOuter;
 return <svg className="jacket" viewBox="0 0 680 760" role="img" aria-label={`Letterman jacket, ${design.view} production view`}>
  <defs>
   <linearGradient id="bodyShade"><stop stopColor="#000" stopOpacity=".3"/><stop offset=".22" stopColor="#fff" stopOpacity=".16"/><stop offset=".58" stopColor="#fff" stopOpacity=".01"/><stop offset="1" stopColor="#000" stopOpacity=".34"/></linearGradient>
   <linearGradient id="sleeveShade"><stop stopColor="#000" stopOpacity=".36"/><stop offset=".48" stopColor="#fff" stopOpacity=".24"/><stop offset="1" stopColor="#000" stopOpacity=".22"/></linearGradient>
   <filter id="shadow" x="-30%" y="-30%" width="160%" height="175%"><feDropShadow dy="18" stdDeviation="16" floodOpacity=".22"/></filter>
   <pattern id="rib" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M1 0v7M5 0v7" stroke="#000" strokeOpacity=".17"/></pattern>
   <linearGradient id="varsityRibStripes" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={design.ribOuter}/><stop offset=".28" stopColor={design.ribOuter}/><stop offset=".28" stopColor={design.ribInner}/><stop offset=".42" stopColor={design.ribInner}/><stop offset=".42" stopColor={design.ribCenter}/><stop offset=".58" stopColor={design.ribCenter}/><stop offset=".58" stopColor={design.ribInner}/><stop offset=".72" stopColor={design.ribInner}/><stop offset=".72" stopColor={design.ribOuter}/><stop offset="1" stopColor={design.ribOuter}/></linearGradient>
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
const HOODIE_BODY_MASKS:Record<'front'|'back',[number,number][]>= {
 front:[[.27,.145],[.73,.145],[.84,.29],[.72,.37],[.72,.8],[.725,.885],[.275,.885],[.28,.8],[.28,.37],[.16,.29]],
 back:[[.27,.15],[.73,.15],[.84,.29],[.72,.37],[.72,.8],[.725,.885],[.275,.885],[.28,.8],[.28,.37],[.16,.29]]
};
type HoodieSideView='left'|'right';
type HoodieSideMasks={hood:[number,number][];body:[number,number][];trim:[number,number][][]};
const HOODIE_SIDE_MASKS:Record<HoodieSideView,HoodieSideMasks>={
 left:{
  hood:[[.35,.01],[.58,.01],[.7,.05],[.75,.1],[.76,.19],[.7,.23],[.64,.25],[.55,.23],[.48,.17],[.37,.22],[.32,.17]],
  body:[[.36,.17],[.64,.17],[.68,.205],[.715,.27],[.71,.4],[.7,.55],[.705,.7],[.69,.81],[.67,.855],[.36,.87],[.335,.82],[.345,.69],[.36,.53],[.37,.36],[.3,.27],[.32,.21]],
  trim:[[[.31,.845],[.69,.845],[.71,.9],[.69,.955],[.31,.95],[.295,.885]],[[.13,.84],[.28,.84],[.285,.9],[.26,.965],[.145,.96],[.115,.89]],[[.795,.84],[.905,.84],[.92,.885],[.9,.935],[.82,.945],[.795,.89]]]
 },
 right:{
  hood:[[.65,.01],[.42,.01],[.3,.05],[.25,.1],[.24,.19],[.3,.23],[.36,.25],[.45,.23],[.52,.17],[.63,.22],[.68,.17]],
  body:[[.64,.17],[.36,.17],[.32,.205],[.285,.27],[.29,.4],[.3,.55],[.295,.7],[.31,.81],[.33,.855],[.64,.87],[.665,.82],[.655,.69],[.64,.53],[.63,.36],[.7,.27],[.68,.21]],
  trim:[[[.31,.845],[.69,.845],[.705,.885],[.68,.95],[.31,.955],[.29,.9]],[[.72,.84],[.87,.84],[.885,.89],[.855,.96],[.74,.965],[.715,.9]],[[.095,.84],[.205,.84],[.205,.89],[.18,.945],[.1,.935],[.08,.885]]]
 }
};
const RIGHT_HOODIE_MASK_SRC='/assets/product/hoodie-right-mask-v1.svg';
const hoodiePhotoZone=(x:number,y:number,view:HoodiePhotoView):HoodieZone=>{
 if(view==='left'||view==='right'){
  const masks=HOODIE_SIDE_MASKS[view];
  if(masks.trim.some(mask=>insidePolygon(x,y,mask)))return'trim';
  if(insidePolygon(x,y,masks.hood))return'hood';
  return insidePolygon(x,y,masks.body)?'body':'sleeves';
 }
 const waistband=y>.885&&x>.27&&x<.73;const cuffs=y>.89&&(x<.22||x>.78);if(waistband||cuffs)return'trim';
 if(view==='front'&&y>.15&&y<.44&&(Math.abs(x-.465)<.0045||Math.abs(x-.535)<.0045))return'trim';
 if(insidePolygon(x,y,HOODIE_HOOD_MASKS[view]))return'hood';
 return insidePolygon(x,y,HOODIE_BODY_MASKS[view])?'body':'sleeves';
};
const rgb=(hex:string)=>[Number.parseInt(hex.slice(1,3),16),Number.parseInt(hex.slice(3,5),16),Number.parseInt(hex.slice(5,7),16)];

function TintedHoodiePhoto({view,design}:{view:HoodiePhotoView;design:Design}){
 const canvas=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  let cancelled=false;
  const image=new Image();
  const zoneMask=view==='right'?new Image():null;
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
   if(zoneMask){
    const zoneCanvas=document.createElement('canvas');zoneCanvas.width=image.naturalWidth;zoneCanvas.height=image.naturalHeight;
    const zoneContext=zoneCanvas.getContext('2d',{willReadFrequently:true});
    if(zoneContext){zoneContext.drawImage(zoneMask,0,0,image.naturalWidth,image.naturalHeight);zonePixels=zoneContext.getImageData(0,0,image.naturalWidth,image.naturalHeight)}
   }
   const palette:Record<HoodieZone,number[]>={body:rgb(design.body),sleeves:rgb(design.sleeves),hood:rgb(design.hood),trim:rgb(design.trim)};
   for(let i=0;i<pixels.data.length;i+=4){
    if(pixels.data[i+3]===0)continue;
    const pixel=i/4;const x=(pixel%image.naturalWidth)/image.naturalWidth;const y=Math.floor(pixel/image.naturalWidth)/image.naturalHeight;
    let zone:HoodieZone;
    if(zonePixels&&zonePixels.data[i+3]>0){const r=zonePixels.data[i],g=zonePixels.data[i+1],b=zonePixels.data[i+2];zone=r>g&&r>b?'body':g>r&&g>b?'hood':'trim'}else zone=view==='right'&&insidePolygon(x,y,HOODIE_SIDE_MASKS.right.hood)?'hood':'sleeves';
    if(!zonePixels)zone=hoodiePhotoZone(x,y,view);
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
  if(zoneMask){zoneMask.onload=()=>{maskReady=true;render()};zoneMask.src=RIGHT_HOODIE_MASK_SRC}
  image.src=HOODIE_TINTABLE_PREVIEWS[view];
  return()=>{cancelled=true};
 },[view,design.body,design.sleeves,design.hood,design.trim]);
 return <canvas ref={canvas} className={`jacket-photo tinted-photo hoodie-tinted-photo photo-${view}`} role="img" aria-label={`Photorealistic multi-color hoodie, ${view} view`}/>;
}

type VarsityPhotoView='front'|'back'|'left'|'right';
const varsityRibArea=(x:number,y:number,light:number,view:VarsityPhotoView)=>view==='front'
 ? (light>105&&y<.2&&x>.34&&x<.66)||(y>.855&&x>.27&&x<.73&&(x<.465||x>.535))||(y>.86&&(x<.31||x>.69))
 : view==='back'
  ? (y<.11&&x>.37&&x<.63)||(light>105&&y<.13&&x>.37&&x<.63)||(y>.865&&x>.28&&x<.72)||(y>.875&&(x<.3||x>.7))
  : (light>105&&y<.2&&x>.4&&x<.72)||(y>.86&&x>.32&&x<.72&&(x<.59||x>.66))||(y>.83&&(x<.39||x>.7));
const varsityCenterStripe=(x:number,y:number,view:VarsityPhotoView)=>view==='front'
 ? ((x>.37&&x<.5&&Math.abs(y-(x-.31))<.012)||(x>.5&&x<.63&&Math.abs(y-(.69-x))<.012))
   ||(y>.895&&y<.912&&x>.27&&x<.73&&(x<.465||x>.535))
   ||(y>.925&&y<.945&&(x<.31||x>.69))
 : view==='back'
  ? (y<.13&&y>.055&&y<.078&&x>.39&&x<.61)||(y>.925&&y<.95)
  : (y<.2&&y>.09&&y<.135&&x>.43&&x<.69)||(y>.91&&y<.945);
const varsityPhotoZone=(x:number,y:number,light:number,view:VarsityPhotoView,ribStyle:Design['ribStyle']):VarsityZone=>{
 if(view==='front'&&x>.465&&x<.535&&y>.14&&y<.98&&light>145)return'buttons';
 if(view!=='back'&&view!=='front'&&x>.57&&x<.66&&y>.13&&y<.98&&light>145)return'buttons';
 if(varsityRibArea(x,y,light,view)){
  if(ribStyle==='plain')return'ribOuter';
  if(light<105)return'ribInner';
  return varsityCenterStripe(x,y,view)?'ribCenter':'ribOuter';
 }
 if(view==='front'&&y>.5&&y<.8&&((x>.28&&x<.4)||(x>.6&&x<.72))&&light>105)return'pockets';
 if(view!=='front'&&view!=='back'&&y>.52&&y<.79&&x>.42&&x<.52&&light>145)return'pockets';
 if(view==='front'&&y<.12&&x>.44&&x<.56&&light<100)return'lining';
 if(view!=='front'&&view!=='back'&&y<.16&&x>.52&&x<.65&&light<100)return'lining';
 if(view==='left'||view==='right'){if(x<.28||x>.64)return'sleeves';if(x>.43&&x<.64)return'body';return light>135?'sleeves':'body'}
 return x<.3||x>.7?'sleeves':'body';
};
const VARSITY_REFERENCE_LIGHT:Record<VarsityZone,number>={body:62,sleeves:158,ribOuter:218,ribInner:42,ribCenter:218,buttons:205,pockets:158,lining:42};

function TintedVarsityPhoto({view,design}:{view:VarsityPhotoView;design:Design}){
 const canvas=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  let cancelled=false;const image=new Image();image.decoding='async';
  image.onload=()=>{
   if(cancelled||!canvas.current)return;const context=canvas.current.getContext('2d',{willReadFrequently:true});if(!context)return;
   canvas.current.width=image.naturalWidth;canvas.current.height=image.naturalHeight;context.clearRect(0,0,image.naturalWidth,image.naturalHeight);context.drawImage(image,0,0);
   const pixels=context.getImageData(0,0,image.naturalWidth,image.naturalHeight);
   const palette:Record<VarsityZone,number[]>={body:rgb(design.body),sleeves:rgb(design.sleeves),ribOuter:rgb(design.ribOuter),ribInner:rgb(design.ribInner),ribCenter:rgb(design.ribCenter),buttons:rgb(design.buttons),pockets:rgb(design.pockets),lining:rgb(design.lining)};
   for(let i=0;i<pixels.data.length;i+=4){if(pixels.data[i+3]===0)continue;const pixel=i/4,x=(pixel%image.naturalWidth)/image.naturalWidth,y=Math.floor(pixel/image.naturalWidth)/image.naturalHeight;const light=(pixels.data[i]+pixels.data[i+1]+pixels.data[i+2])/3;const zone=varsityPhotoZone(x,y,light,view,design.ribStyle);const target=palette[zone],targetLight=(target[0]+target[1]+target[2])/3,contrast=targetLight<55?.34:targetLight>205?.7:.52,detail=(light-VARSITY_REFERENCE_LIGHT[zone])*contrast;pixels.data[i]=Math.max(0,Math.min(255,target[0]+detail));pixels.data[i+1]=Math.max(0,Math.min(255,target[1]+detail));pixels.data[i+2]=Math.max(0,Math.min(255,target[2]+detail))}
   context.putImageData(pixels,0,0);
  };
  image.src=VARSITY_PHOTO_PREVIEWS[view];return()=>{cancelled=true};
 },[view,design.body,design.sleeves,design.ribOuter,design.ribInner,design.ribCenter,design.buttons,design.pockets,design.lining,design.ribStyle]);
 return <canvas ref={canvas} className={`jacket-photo tinted-photo photo-${view}`} role="img" aria-label={`Photorealistic multi-color varsity jacket, ${view} view`}/>;
}

function NameNumberMark({item}:{item:Decoration}){
 const outline=item.outlineWidth??2;
 return <span className="name-number-mark" style={{fontFamily:nameNumberFontFamily(item.font)}}><span className="uniform-name" style={{color:item.accentColor??'#F0F0ED'}}>{item.value||'NAME'}</span><span className="uniform-number" style={{color:item.color,WebkitTextStroke:outline?`${outline}px ${item.secondaryColor??'#F0F0ED'}`:'0 transparent',paintOrder:'stroke fill'}}>{item.customText||'00'}</span></span>;
}

function Jacket({design,previewMode,selectedDecoration,onSelectDecoration,onMoveDecoration}:{design:Design;previewMode:PreviewMode;selectedDecoration:string|null;onSelectDecoration:(id:string)=>void;onMoveDecoration:(id:string,x:number,y:number)=>void}){
 const wrap=useRef<HTMLDivElement>(null); const [drag,setDrag]=useState<{id:string;x:number;y:number}|null>(null);
 const visible=design.decorations.filter(d=>PLACEMENTS.find(p=>p.id===d.placement)?.view===design.view);
 const move=(e:ReactPointerEvent<HTMLButtonElement>)=>{if(!drag||drag.id!==e.currentTarget.dataset.id||!wrap.current)return;const r=wrap.current.getBoundingClientRect();setDrag({...drag,x:Math.max(16,Math.min(84,(e.clientX-r.left)/r.width*100)),y:Math.max(15,Math.min(82,(e.clientY-r.top)/r.height*100))})};
 const product=PRODUCTS[design.product];const hoodieTintable=design.product==='hoodie'&&design.view!=='detail';const hoodieStudioOnly=design.product==='hoodie'&&!hoodieTintable;const varsityTintable=design.product==='varsity'&&design.view!=='detail';const photoMode=previewMode==='studio'||hoodieTintable||hoodieStudioOnly||varsityTintable;
 return <div className={`jacket-wrap product-${design.product} view-${design.view} ${photoMode?'photo-mode':''}`} ref={wrap}>{hoodieTintable?<TintedHoodiePhoto view={design.view as HoodiePhotoView} design={design}/>:varsityTintable?<TintedVarsityPhoto view={design.view as VarsityPhotoView} design={design}/>:hoodieStudioOnly||previewMode==='studio'?<img className={`jacket-photo photo-${design.view}`} src={PHOTO_PREVIEWS[design.product][design.view]} alt={`Photorealistic ${product.name}, ${design.view} view`}/>:<GarmentSvg design={design}/>} {visible.map(d=>{const pos=drag?.id===d.id?drag:d;return <button key={d.id} data-id={d.id} className={`decoration decoration-${d.kind} ${selectedDecoration===d.id?'selected':''}`} style={{left:`${pos.x}%`,top:`${pos.y}%`,color:d.color,transform:`translate(-50%,-50%) rotate(${d.rotation}deg) scale(${d.scale}) scaleX(${d.flipX?-1:1}) scaleY(${d.flipY?-1:1})`}} onClick={()=>onSelectDecoration(d.id)} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);onSelectDecoration(d.id);setDrag({id:d.id,x:d.x,y:d.y})}} onPointerMove={move} onPointerUp={e=>{if(!drag||drag.id!==d.id)return;e.currentTarget.releasePointerCapture(e.pointerId);onMoveDecoration(d.id,drag.x,drag.y);setDrag(null)}} aria-label={`Move ${d.name}. Drag to reposition`} title="Drag to reposition">{d.kind==='art'?<ArtMark id={d.value} label={d.customText} primary={d.color} secondary={d.secondaryColor} accent={d.accentColor}/>:d.kind==='upload'?<img className="upload-art" src={d.value} alt=""/>:d.kind==='name-number'?<NameNumberMark item={d}/>:<span className="text-glyph">{d.value}</span>}{selectedDecoration===d.id&&<i className="selection-corner"/>}</button>})}</div>;
}

function Toggle({checked,onChange,label,detail}:{checked:boolean;onChange:()=>void;label:string;detail:string}){return <button className="toggle-row" onClick={onChange} role="switch" aria-checked={checked}><span><b>{label}</b><small>{detail}</small></span><i className={checked?'on':''}><em/></i></button>}
function ColorSwatches({label,value,onChange}:{label:string;value:string;onChange:(color:string)=>void}){return <div className="layer-colors"><span>{label}</span><div>{COLORS.map(c=><button key={c.hex} aria-label={`Set ${label.toLowerCase()} ${c.name}`} className={value===c.hex?'active':''} style={{background:c.hex}} onClick={()=>onChange(c.hex)}/>)}</div></div>}
function FontChoices({value,onChange}:{value:NameNumberFont;onChange:(font:NameNumberFont)=>void}){return <div className="font-choices">{NAME_NUMBER_FONTS.map(option=><button key={option.id} className={value===option.id?'active':''} style={{fontFamily:option.family}} onClick={()=>onChange(option.id)}><span>Aa</span><b>{option.label}</b></button>)}</div>}
function UploadPanel({inputRef,busy,onFile}:{inputRef:React.RefObject<HTMLInputElement|null>;busy:boolean;onFile:(file:File)=>void}){return <div className="upload-panel"><div className="upload-drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const file=e.dataTransfer.files[0];if(file)onFile(file)}}><span className="upload-icon">⇧</span><b>{busy?'PREPARING ARTWORK…':'DROP ARTWORK HERE'}</b><p>or choose a file from your device</p><input ref={inputRef} type="file" accept={UPLOAD_ACCEPT} disabled={busy} onChange={e=>{const file=e.target.files?.[0];if(file)onFile(file)}}/><button disabled={busy} onClick={()=>inputRef.current?.click()}>{busy?'PROCESSING…':'CHOOSE FILE'}</button></div><div className="upload-types"><span><b>JPG / PNG</b> Raster artwork</span><span><b>HEIC / HEIF</b> Converted locally</span><span><b>PDF</b> First page preview</span></div><p className="upload-privacy">Files up to 15 MB. Processing happens in this browser; your artwork is not sent to a server.</p></div>}
function NameNumberBuilder({uniformName,setUniformName,uniformNumber,setUniformNumber,font,setFont,nameColor,setNameColor,numberColor,setNumberColor,outlineColor,setOutlineColor,outlineWidth,setOutlineWidth,onAdd}:{uniformName:string;setUniformName:(value:string)=>void;uniformNumber:string;setUniformNumber:(value:string)=>void;font:NameNumberFont;setFont:(value:NameNumberFont)=>void;nameColor:string;setNameColor:(value:string)=>void;numberColor:string;setNumberColor:(value:string)=>void;outlineColor:string;setOutlineColor:(value:string)=>void;outlineWidth:OutlineWidth;setOutlineWidth:(value:OutlineWidth)=>void;onAdd:()=>void}){return <div className="design-mode-panel name-number-builder"><div className="mode-heading"><span>PLAYER PERSONALIZATION</span><b>Add a custom name & number</b></div><div className="personalization-fields"><label><span>NAME</span><input value={uniformName} maxLength={18} placeholder="e.g. AHMED" onChange={e=>setUniformName(e.target.value)}/></label><label><span>NUMBER</span><input inputMode="numeric" value={uniformNumber} maxLength={3} placeholder="27" onChange={e=>setUniformNumber(e.target.value.replace(/\D/g,'').slice(0,3))}/></label></div><p className="section-label">CHOOSE FONT</p><FontChoices value={font} onChange={setFont}/><div className="personalization-preview" style={{fontFamily:nameNumberFontFamily(font)}}><span style={{color:nameColor}}>{uniformName||'NAME'}</span><b style={{color:numberColor,WebkitTextStroke:outlineWidth?`${outlineWidth}px ${outlineColor}`:'0 transparent',paintOrder:'stroke fill'}}>{uniformNumber||'00'}</b></div><ColorSwatches label="Name color" value={nameColor} onChange={setNameColor}/><ColorSwatches label="Number fill" value={numberColor} onChange={setNumberColor}/><ColorSwatches label="Number outline" value={outlineColor} onChange={setOutlineColor}/><div className="outline-width"><span>OUTLINE STYLE</span><div>{([0,2,4] as OutlineWidth[]).map(width=><button key={width} className={outlineWidth===width?'active':''} onClick={()=>setOutlineWidth(width)}>{width===0?'NONE':width===2?'THIN':'BOLD'}</button>)}</div></div><button className="add-personalization" disabled={!uniformName.trim()&&!uniformNumber.trim()} onClick={onAdd}>ADD NAME & NUMBER</button></div>}
function NameNumberEditor({item,onUpdate}:{item:Decoration;onUpdate:(update:Partial<Decoration>)=>void}){return <div className="name-number-editor"><div className="personalization-fields"><label><span>NAME</span><input value={item.value} maxLength={18} onChange={e=>onUpdate({value:e.target.value})}/></label><label><span>NUMBER</span><input inputMode="numeric" value={item.customText??''} maxLength={3} onChange={e=>onUpdate({customText:e.target.value.replace(/\D/g,'').slice(0,3)})}/></label></div><p className="inspector-label">FONT</p><FontChoices value={item.font??'varsity'} onChange={font=>onUpdate({font})}/><ColorSwatches label="Name color" value={item.accentColor??'#F0F0ED'} onChange={accentColor=>onUpdate({accentColor})}/><ColorSwatches label="Number fill" value={item.color} onChange={color=>onUpdate({color})}/><ColorSwatches label="Number outline" value={item.secondaryColor??'#F0F0ED'} onChange={secondaryColor=>onUpdate({secondaryColor})}/><div className="outline-width compact"><span>OUTLINE STYLE</span><div>{([0,2,4] as OutlineWidth[]).map(width=><button key={width} className={(item.outlineWidth??2)===width?'active':''} onClick={()=>onUpdate({outlineWidth:width})}>{width===0?'NONE':width===2?'THIN':'BOLD'}</button>)}</div></div></div>}

export default function DesignLabApp(){
 const navigate=useNavigate();
 const [design,setDesign]=useState<Design>(initialDesign); const [panel,setPanel]=useState<Panel>('color'); const [zone,setZone]=useState<Zone>('body');
 const [previewMode,setPreviewMode]=useState<PreviewMode>('studio');
 const [history,setHistory]=useState<Design[]>([]);const [future,setFuture]=useState<Design[]>([]);const [textDraft,setTextDraft]=useState('FORM');const [placement,setPlacement]=useState<Placement>('left-chest');
 const [designMode,setDesignMode]=useState<'library'|'upload'|'name-number'>('library');const [uploading,setUploading]=useState(false);const uploadInput=useRef<HTMLInputElement>(null);
 const [uniformName,setUniformName]=useState('NAME');const [uniformNumber,setUniformNumber]=useState('27');const [uniformFont,setUniformFont]=useState<NameNumberFont>('varsity');const [uniformNameColor,setUniformNameColor]=useState('#F0F0ED');const [uniformNumberColor,setUniformNumberColor]=useState('#98989A');const [uniformOutlineColor,setUniformOutlineColor]=useState('#F0F0ED');const [uniformOutlineWidth,setUniformOutlineWidth]=useState<OutlineWidth>(2);
 const [artCategory,setArtCategory]=useState<(typeof ART_CATEGORIES)[number]>('All');const [artSearch,setArtSearch]=useState('');const [selectedId,setSelectedId]=useState<string|null>(null);const [toast,setToast]=useState<string|null>(null);const [orderOpen,setOrderOpen]=useState(false);const timer=useRef<number|undefined>(undefined);
 const commit=(fn:(d:Design)=>Design)=>setDesign(current=>{setHistory(h=>[...h.slice(-24),current]);setFuture([]);return fn(current)});
 const notify=(m:string)=>{setToast(m);clearTimeout(timer.current);timer.current=window.setTimeout(()=>setToast(null),2200)};
 useEffect(()=>()=>clearTimeout(timer.current),[]);useEffect(()=>setPlacement('left-chest'),[design.product]);useEffect(()=>{const q=new URLSearchParams(location.search);q.set('primary',design.body);q.set('secondary',design.sleeves);q.set('hood',design.hood);q.set('trim',design.trim);q.set('ribOuter',design.ribOuter);q.set('ribInner',design.ribInner);q.set('ribCenter',design.ribCenter);q.set('buttons',design.buttons);q.set('pockets',design.pockets);q.set('lining',design.lining);q.set('ribStyle',design.ribStyle);window.history.replaceState(null,'',`${location.pathname}?${q}`)},[design.body,design.sleeves,design.hood,design.trim,design.ribOuter,design.ribInner,design.ribCenter,design.buttons,design.pockets,design.lining,design.ribStyle]);
 const undo=()=>{if(!history.length)return;const prev=history[history.length-1];setHistory(h=>h.slice(0,-1));setFuture(f=>[design,...f]);setDesign(prev)};const redo=()=>{if(!future.length)return;const next=future[0];setHistory(h=>[...h,design]);setFuture(f=>f.slice(1));setDesign(next)};
 const changeView=(view:View)=>{setDesign(d=>({...d,view}));setPlacement(current=>PLACEMENTS.find(p=>p.id===current)?.view===view?current:DEFAULT_PLACEMENT_BY_VIEW[view])};const selected=design.decorations.find(d=>d.id===selectedId);const selectedArt=selected?.kind==='art'?ARTWORKS.find(a=>a.id===selected.value):undefined;const activeZones=design.product==='hoodie'?HOODIE_ZONES:VARSITY_ZONES;const activeZoneColor=design[zone];
 const filteredArt=useMemo(()=>ARTWORKS.filter(a=>(artCategory==='All'||a.category===artCategory)&&`${a.name} ${a.category}`.toLowerCase().includes(artSearch.toLowerCase())),[artCategory,artSearch]);
 const choosePlacement=(id:Placement)=>{setPlacement(id);setDesign(d=>({...d,view:PLACEMENTS.find(p=>p.id===id)!.view}))};
 const addDecoration=(kind:'text'|'art'|'upload',value:string,name:string,customText?:string)=>{const intended=PLACEMENTS.find(p=>p.id===placement)!;const effectivePlacement=intended.view===design.view?placement:DEFAULT_PLACEMENT_BY_VIEW[design.view];const base=PLACEMENTS.find(p=>p.id===effectivePlacement)!;const art=kind==='art'?ARTWORKS.find(a=>a.id===value):undefined;const item:Decoration={id:`${kind}-${Date.now()}`,kind,value,name,customText,placement:effectivePlacement,color:kind==='text'?'#F0F0ED':art?.palette?.primary??'#D09B28',secondaryColor:art?.palette?.secondary??'#98989A',accentColor:art?.palette?.accent??'#F0F0ED',x:base.x,y:base.y,scale:kind==='art'?1.12:kind==='upload'?1.25:1,rotation:0,flipX:false,flipY:false};setPlacement(effectivePlacement);commit(d=>({...d,view:base.view,decorations:[...d.decorations,item]}));setSelectedId(item.id);notify(`${name} added to ${base.label.toLowerCase()} — drag to reposition`)};
 const addNameNumber=()=>{const intended=PLACEMENTS.find(p=>p.id===placement)!;const effectivePlacement=intended.view===design.view?placement:DEFAULT_PLACEMENT_BY_VIEW[design.view];const base=PLACEMENTS.find(p=>p.id===effectivePlacement)!;const item:Decoration={id:`name-number-${Date.now()}`,kind:'name-number',value:uniformName.trim()||'NAME',name:'Custom name & number',customText:uniformNumber.trim()||'00',font:uniformFont,outlineWidth:uniformOutlineWidth,placement:effectivePlacement,color:uniformNumberColor,secondaryColor:uniformOutlineColor,accentColor:uniformNameColor,x:base.x,y:base.y,scale:base.view==='back'?1.25:.82,rotation:0,flipX:false,flipY:false};setPlacement(effectivePlacement);commit(d=>({...d,view:base.view,decorations:[...d.decorations,item]}));setSelectedId(item.id);notify(`Name & number added to ${base.label.toLowerCase()} — drag to reposition`)};
 const handleUpload=async(file:File)=>{setUploading(true);try{const image=await prepareUpload(file);addDecoration('upload',image,file.name);notify(`${file.name} is ready on the garment`)}catch(error){notify(error instanceof Error?error.message:'Could not prepare this artwork')}finally{setUploading(false);if(uploadInput.current)uploadInput.current.value=''}};
 const updateDecoration=(id:string,u:Partial<Decoration>)=>commit(d=>({...d,decorations:d.decorations.map(x=>x.id===id?{...x,...u}:x)}));const removeDecoration=(id:string)=>{commit(d=>({...d,decorations:d.decorations.filter(x=>x.id!==id)}));setSelectedId(null);notify('Design element removed')};
 const save=()=>{try{localStorage.setItem('form-division-design',JSON.stringify(design));notify('Design saved to this browser')}catch{notify('This design is too large for browser storage — remove an upload and try again')}};const reset=()=>{commit(()=>defaultDesign());setPreviewMode('studio');setSelectedId(null);notify('Design reset')};
 const panelContent=panel==='color'?<><div className="drawer-heading"><span>01</span><div><p>COLOR</p><h2>{design.product==='hoodie'?'Build your hoodie palette':'Build your varsity palette'}</h2></div></div><p className="drawer-copy">{design.product==='hoodie'?'Choose a section first, then apply its color. The photographic preview keeps fabric texture and folds while each hoodie panel changes independently.':'Choose a jacket group, then apply its color. Switch between plain and three-color striped ribbing for the collar, cuffs, and waistband.'}</p>{design.product==='varsity'&&<div className="rib-style-control"><span>RIB STYLE</span><div><button className={design.ribStyle==='plain'?'active':''} onClick={()=>{setPreviewMode('editable');commit(d=>({...d,ribStyle:'plain'}))}}>PLAIN</button><button className={design.ribStyle==='stripes'?'active':''} onClick={()=>{setPreviewMode('editable');commit(d=>({...d,ribStyle:'stripes'}))}}>STRIPES</button></div></div>}<div className={`zone-list ${design.product==='varsity'?'varsity-zone-list':''}`}>{activeZones.map(z=><button key={z.id} className={zone===z.id?'active':''} onClick={()=>setZone(z.id)}><i style={{background:design[z.id]}}/><span><b>{z.label}</b><small>{z.hint} · {displayColor(design[z.id])}</small></span><em>{zone===z.id?'✓':''}</em></button>)}</div><p className="section-label">SELECT {zone.replace(/([A-Z])/g,' $1').toUpperCase()} COLOR</p><div className="swatches">{COLORS.map(c=><button key={c.hex} className={activeZoneColor===c.hex?'active':''} onClick={()=>{setPreviewMode('editable');commit(d=>({...d,[zone]:c.hex}))}}><i style={{background:c.hex}}/><span>{c.name}</span></button>)}</div>{design.product==='hoodie'?<div className="recolor-note"><b>4 INDEPENDENT HOODIE SECTIONS</b><span>Body, sleeves, hood, and rib/drawstring trim update separately on front and back.</span></div>:<div className="recolor-note"><b>REFORM-STYLE VARSITY GROUPS</b><span>Body, sleeves, three rib layers, buttons, pockets, and inside lining update independently across every live-color view.</span></div>}</>:
 panel==='designs'?<><div className="drawer-heading"><span>02</span><div><p>DESIGNS</p><h2>Artwork studio</h2></div></div><p className="drawer-copy">Choose a position, then add original art, upload a file, or build a personalized player name and number.</p><div className="active-placement"><b>ACTIVE DESTINATION</b><span>{design.view} · {PLACEMENTS.find(p=>p.id===placement)?.label}</span></div><p className="section-label">1 · CHOOSE POSITION</p><div className="position-grid">{PLACEMENTS.map(p=><button key={p.id} className={placement===p.id?'active':''} onClick={()=>choosePlacement(p.id)}><span>{p.label}</span>{p.extra&&<small>{p.extra}</small>}</button>)}</div><p className="section-label">2 · CHOOSE DESIGN TYPE</p><div className="design-source-grid"><button className={designMode==='library'?'active':''} onClick={()=>setDesignMode('library')}><span>✎</span><b>TEXT & ORIGINAL ART</b><small>Build it in the studio</small></button><button className={designMode==='upload'?'active':''} onClick={()=>setDesignMode('upload')}><span>⇧</span><b>UPLOAD YOUR OWN</b><small>JPG, PNG, HEIC or PDF</small></button><button className={designMode==='name-number'?'active':''} onClick={()=>setDesignMode('name-number')}><span>27</span><b>CUSTOM NAME & NUMBER</b><small>Player personalization</small></button></div>{designMode==='library'?<div className="design-mode-panel"><div className="mode-heading"><span>STUDIO LIBRARY</span><b>Text & original designs</b></div><p className="section-label">CUSTOM TEXT</p><div className="text-add"><input aria-label="Custom text" value={textDraft} maxLength={14} onChange={e=>setTextDraft(e.target.value.toUpperCase())}/><button disabled={!textDraft.trim()} onClick={()=>addDecoration('text',textDraft.trim(),'Custom text')}>ADD</button></div><div className="library-head"><p className="section-label">ORIGINAL ART <span>{filteredArt.length} ITEMS</span></p><input type="search" placeholder="Search art" value={artSearch} onChange={e=>setArtSearch(e.target.value)}/></div><div className="category-strip">{ART_CATEGORIES.map(c=><button key={c} className={artCategory===c?'active':''} onClick={()=>setArtCategory(c)}>{c}</button>)}</div><div className="art-grid">{filteredArt.map(a=><button key={a.id} onClick={()=>addDecoration('art',a.id,a.name,a.defaultText)} title={`Add ${a.name}`}><ArtMark id={a.id} label={a.defaultText} primary={a.palette?.primary} secondary={a.palette?.secondary} accent={a.palette?.accent}/><small>{a.name}</small></button>)}</div>{!filteredArt.length&&<div className="empty-art">No artwork matches “{artSearch}”.</div>}</div>:designMode==='upload'?<div className="design-mode-panel"><div className="mode-heading"><span>CUSTOM FILE</span><b>Upload your own artwork</b></div><UploadPanel inputRef={uploadInput} busy={uploading} onFile={handleUpload}/></div>:<NameNumberBuilder uniformName={uniformName} setUniformName={setUniformName} uniformNumber={uniformNumber} setUniformNumber={setUniformNumber} font={uniformFont} setFont={setUniformFont} nameColor={uniformNameColor} setNameColor={setUniformNameColor} numberColor={uniformNumberColor} setNumberColor={setUniformNumberColor} outlineColor={uniformOutlineColor} setOutlineColor={setUniformOutlineColor} outlineWidth={uniformOutlineWidth} setOutlineWidth={setUniformOutlineWidth} onAdd={addNameNumber}/>}</>:
 <><div className="drawer-heading"><span>03</span><div><p>ADDITIONAL FEATURES</p><h2>Finish the build</h2></div></div><p className="drawer-copy">Optional construction details are included in your live unit estimate.</p><Toggle checked={design.quiltedLining} onChange={()=>commit(d=>({...d,quiltedLining:!d.quiltedLining}))} label="Quilted lining" detail="Extra warmth · included"/><Toggle checked={design.insidePocket} onChange={()=>commit(d=>({...d,insidePocket:!d.insidePocket}))} label="Inside pocket" detail="Secure phone pocket · included"/><div className="material-note"><span>♻</span><div><b>Lower-impact materials</b><p>The shell uses 65% recycled polyurethane. Rib contains recycled cotton.</p></div></div></>;
 const product=PRODUCTS[design.product],basePrice=BASE_PRICE[design.product],billableArtworkCount=design.decorations.filter(d=>d.kind==='art'||d.kind==='upload'||d.kind==='name-number').length,artworkSurcharge=artworkSurchargeFor(billableArtworkCount),liningUpcharge=design.decorations.some(d=>d.placement==='inside-lining')?20:0,effectivePrice=basePrice+artworkSurcharge+liningUpcharge,total=effectivePrice*design.quantity;
 return <div className="app-shell"><header className="topbar"><button className="outline-btn exit" aria-label="Exit to the UniformConnect homepage" onClick={()=>navigate('/')}><Icon name="back"/> EXIT</button><div className="history-controls"><button onClick={undo} disabled={!history.length}><Icon name="undo"/></button><button onClick={redo} disabled={!future.length}><Icon name="redo"/></button></div><Logo/><div className="header-actions"><button className="outline-btn" onClick={save}><Icon name="save"/> SAVE DESIGN</button><button className="solid-btn" onClick={()=>setOrderOpen(true)}><Icon name="cart"/> START AN ORDER</button><button className="solid-btn contact" onClick={()=>setPanel('features')}><Icon name="help"/> CONTACT US</button></div></header>
 <main className="workspace"><nav className="tool-rail" aria-label="Design tool categories"><button className={panel==='color'?'active':''} onClick={()=>setPanel(panel==='color'?null:'color')}><Icon name="drop"/><span>COLOR</span><b>›</b></button><button className={panel==='designs'?'active':''} onClick={()=>setPanel(panel==='designs'?null:'designs')}><Icon name="shirt"/><span>DESIGNS</span><b>›</b></button><button className={panel==='features'?'active':''} onClick={()=>setPanel(panel==='features'?null:'features')}><Icon name="plus"/><span>ADDITIONAL<br/>FEATURES</span><b>›</b></button><button className="reset" onClick={reset}>RESET</button></nav>
 {panel&&<aside className="config-drawer"><button className="drawer-close" onClick={()=>setPanel(null)}>×</button>{panelContent}</aside>}
 <section className="stage" aria-label="Product preview"><div className="stage-kicker">DESIGN LAB <span>/</span> {product.code} <b>FREE STUDIO PACK</b></div>{design.product==='hoodie'&&design.view==='detail'?<div className="live-photo-badge"><i/> STUDIO PHOTO</div>:(design.product==='hoodie'||design.view!=='detail')?<div className="live-photo-badge"><i/> LIVE PHOTO COLOR</div>:<div className="preview-switch" aria-label="Preview quality"><button className={previewMode==='studio'?'active':''} onClick={()=>setPreviewMode('studio')}>STUDIO PHOTO</button><button className={previewMode==='editable'?'active':''} onClick={()=>setPreviewMode('editable')}>LIVE COLOR</button></div>}<Jacket design={design} previewMode={previewMode} selectedDecoration={selectedId} onSelectDecoration={setSelectedId} onMoveDecoration={(id,x,y)=>updateDecoration(id,{x,y})}/>
 {selected&&<aside className="object-inspector"><div className="object-title"><span><small>SELECTED OBJECT</small><b>{selected.name}</b></span><button onClick={()=>setSelectedId(null)}>×</button></div>{selected.kind==='text'&&<input className="object-text" aria-label="Edit selected text" value={selected.value} maxLength={14} onChange={e=>updateDecoration(selected.id,{value:e.target.value.toUpperCase()})}/>} {selected.kind==='art'&&selectedArt?.editableLabel&&<label className="object-custom"><span>{selectedArt.editableLabel}</span><input aria-label={`Edit ${selectedArt.editableLabel}`} value={selected.customText??''} maxLength={10} onChange={e=>updateDecoration(selected.id,{customText:e.target.value.toUpperCase()})}/></label>}{selected.kind==='name-number'&&<NameNumberEditor item={selected} onUpdate={update=>updateDecoration(selected.id,update)}/>} {selected.kind!=='upload'&&selected.kind!=='name-number'&&<ColorSwatches label={selected.kind==='art'?'Primary':'Color'} value={selected.color} onChange={color=>updateDecoration(selected.id,{color})}/>} {selected.kind==='art'&&selectedArt?.layers&&<ColorSwatches label="Secondary" value={selected.secondaryColor??'#98989A'} onChange={secondaryColor=>updateDecoration(selected.id,{secondaryColor})}/>} {selected.kind==='art'&&selectedArt?.layers===3&&<ColorSwatches label="Outline / accent" value={selected.accentColor??'#F0F0ED'} onChange={accentColor=>updateDecoration(selected.id,{accentColor})}/>}<div className="object-actions"><button onClick={()=>updateDecoration(selected.id,{scale:Math.max(.55,selected.scale-.15)})}>− SIZE</button><button onClick={()=>updateDecoration(selected.id,{scale:Math.min(2.1,selected.scale+.15)})}>+ SIZE</button><button onClick={()=>updateDecoration(selected.id,{rotation:selected.rotation-15})}>↶ 15°</button><button onClick={()=>updateDecoration(selected.id,{rotation:selected.rotation+15})}>↷ 15°</button><button onClick={()=>updateDecoration(selected.id,{flipX:!selected.flipX})}>⇆ FLIP</button><button className="delete-object" onClick={()=>removeDecoration(selected.id)}>DELETE</button></div><p>Drag the selected object directly on the garment.</p></aside>}
 <div className="view-controls"><button className="arrow" onClick={()=>{const i=VIEWS.findIndex(v=>v.id===design.view);changeView(VIEWS[(i+4)%5].id)}}>‹</button><div>{VIEWS.map(v=><button key={v.id} className={design.view===v.id?'active':''} onClick={()=>changeView(v.id)}><i><span className={`mini-jacket mini-${v.id}`}/></i><small>{v.label}</small></button>)}</div><button className="arrow" onClick={()=>{const i=VIEWS.findIndex(v=>v.id===design.view);changeView(VIEWS[(i+1)%5].id)}}>›</button></div></section>
 <aside className="quote-panel">
  <div className="quote-head"><span><small>{product.code}</small><h1>{product.name}</h1></span><button>⌃</button></div>
  <div className="product-picker" aria-label="Choose a garment"><button className={design.product==='hoodie'?'active':''} onClick={()=>{commit(d=>({...d,product:'hoodie',view:'front'}));setZone('body');setPreviewMode('studio')}}><b>H2001</b><span>Pullover Hoodie</span></button><button className={design.product==='varsity'?'active':''} onClick={()=>{commit(d=>({...d,product:'varsity',view:'front'}));setZone('body');setPreviewMode('studio')}}><b>R1043</b><span>Varsity Jacket</span></button></div>
  <div className="production-badge"><span>◎</span><p><b>Production preview</b><small>Distinct front, side, back & detail renders</small></p></div>
  <a className="product-link" href={product.source} target="_blank" rel="noreferrer">VIEW SOURCE PRODUCT <span>↗</span></a>
  <div className="eco-row"><span>♻</span><b>CONTAINS RECYCLED FABRICS</b><em>›</em></div>
  <div className="price-block"><div><strong>AED&nbsp;&nbsp;{effectivePrice}</strong><span> EACH</span></div><p>Base AED {basePrice} · {billableArtworkCount} artwork item{billableArtworkCount===1?'':'s'}{artworkSurcharge?` · +AED ${artworkSurcharge}`:' · included'}{liningUpcharge?' · Lining +AED 20':''}</p><button onClick={()=>notify('The first 2 artwork, upload, or name & number items are included. Each additional pair adds AED 15.')}>PRICING RULES <span>＋</span></button></div>
  <div className="quantity-block"><label>ESTIMATED QUANTITY</label><div className="stepper"><button onClick={()=>commit(d=>({...d,quantity:Math.max(25,d.quantity-5)}))}><Icon name="minus"/></button><input type="number" min="25" value={design.quantity} onChange={e=>commit(d=>({...d,quantity:Math.max(25,Number(e.target.value)||25)}))}/><button onClick={()=>commit(d=>({...d,quantity:d.quantity+5}))}><Icon name="plus"/></button></div><p>Minimum order: <b>25 units</b>.</p></div>
  <dl className="facts"><div><dt>Production time <span>ⓘ</span></dt><dd>{product.production}</dd></div><div><dt>Minimum units <span>ⓘ</span></dt><dd>25 pieces</dd></div><div><dt>Ships to <span>ⓘ</span></dt><dd>UAE (Coming soon to the GCC)</dd></div></dl>
  <div className="help-card"><span>Need help or design advice?</span><button onClick={()=>notify('A design specialist will reply within one business day')}>HELP & SUPPORT <b>↗</b></button></div>
  <div className="total"><span><small>TOTAL ESTIMATE</small><b>{design.quantity} units · AED {effectivePrice} each</b></span><strong>AED&nbsp;&nbsp;{total.toLocaleString()}</strong></div>
 </aside></main>
 {toast&&<div className="toast" role="status">✓ {toast}</div>}{orderOpen&&<div className="modal-backdrop" onMouseDown={()=>setOrderOpen(false)}><div className="order-modal" onMouseDown={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setOrderOpen(false)}>×</button><span className="eyebrow">YOUR BUILD</span><h2>Ready to start an order?</h2><p>Your design is saved locally. A production specialist would normally confirm artwork, sizing, and delivery before payment.</p><div className="order-summary"><span>{design.quantity} × {product.name}</span><b>AED&nbsp;&nbsp;{total.toLocaleString()}</b></div><button className="solid-btn modal-primary" onClick={()=>{setOrderOpen(false);notify('Prototype checkout complete')}}>CONTINUE WITH THIS DESIGN</button><small>Interactive prototype — no payment will be collected.</small></div></div>}</div>;
}
