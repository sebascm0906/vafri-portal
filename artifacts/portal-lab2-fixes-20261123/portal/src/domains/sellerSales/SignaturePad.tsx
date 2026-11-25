'use client';
import {useEffect,useRef,useState} from 'react';
import s from './SellerSales.module.css';

/** Finger/mouse signature on a white canvas; reports a PNG (base64, no data: prefix) once something is drawn. */
export function SignaturePad({label,disabled,onChange}:{label:string;disabled?:boolean;onChange:(png:string|null)=>void}){
 const canvas=useRef<HTMLCanvasElement>(null);
 const drawing=useRef(false);
 const [empty,setEmpty]=useState(true);
 useEffect(()=>{const c=canvas.current;if(!c)return;
  const ratio=Math.min(2,window.devicePixelRatio||1);const box=c.getBoundingClientRect();
  c.width=Math.max(300,Math.round((box.width||560)*ratio));c.height=Math.round(180*ratio);
  const g=c.getContext('2d');if(!g)return;g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);
  g.lineWidth=2.5*ratio;g.lineCap='round';g.lineJoin='round';g.strokeStyle='#111';
 },[]);
 const point=(e:React.PointerEvent<HTMLCanvasElement>)=>{const c=canvas.current!;const r=c.getBoundingClientRect();return [(e.clientX-r.left)*c.width/r.width,(e.clientY-r.top)*c.height/r.height] as const;};
 function down(e:React.PointerEvent<HTMLCanvasElement>){if(disabled)return;const g=canvas.current?.getContext('2d');if(!g)return;
  e.currentTarget.setPointerCapture?.(e.pointerId);drawing.current=true;const [x,y]=point(e);g.beginPath();g.moveTo(x,y);g.lineTo(x+.1,y+.1);g.stroke();}
 function move(e:React.PointerEvent<HTMLCanvasElement>){if(!drawing.current)return;const g=canvas.current?.getContext('2d');if(!g)return;const [x,y]=point(e);g.lineTo(x,y);g.stroke();}
 function up(){if(!drawing.current)return;drawing.current=false;setEmpty(false);
  const data=canvas.current?.toDataURL('image/png')??'';onChange(data.startsWith('data:image/png;base64,')?data.slice(22):null);}
 function clear(){const c=canvas.current;const g=c?.getContext('2d');if(!c||!g)return;g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);setEmpty(true);onChange(null);}
 return <div className={s.signature}>
  <span>{label}</span>
  <canvas ref={canvas} role="img" aria-label={empty?`${label}: vacía`:`${label}: capturada`} className={s.signatureCanvas}
   onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up} onPointerCancel={up}/>
  <div className={s.actions}><small className={s.hint}>{empty?'Firma con el dedo o el mouse dentro del recuadro.':'Firma capturada.'}</small>
   <button type="button" className={s.secondary} onClick={clear} disabled={disabled||empty}>Borrar firma</button></div>
 </div>;
}
