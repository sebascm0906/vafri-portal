'use client';
import {useEffect, useId, useRef, useState, type Ref} from 'react';
import styles from './ProductPicker.module.css';
import {ProductTags,splitProduct} from './Slip';
import {unitLabel} from '@/lib/pieces';

export type PickerProduct = {id:number; name:string; code:string; uom:string; available?:number; key?:string; brand?:string; formula?:string};
export type ProductPickerProps<T extends PickerProduct> = {
 query:string;
 /** Exact query that produced options. Do not relabel old results with a new query. */
 resultsQuery:string;
 options:readonly T[];
 loading?:boolean;
 disabled?:boolean;
 error?:string;
 onQueryChange:(query:string)=>void;
 /** Select the product and focus the quantity field. Never submit here. */
 onSelect:(product:T)=>void;
 /** Lets the screen bring the cursor back here after a quantity (Enter). */
 inputRef?:Ref<HTMLInputElement>;
};

export function ProductPicker<T extends PickerProduct>({query,resultsQuery,options,loading=false,disabled=false,error,onQueryChange,onSelect,inputRef}:ProductPickerProps<T>){
 const id=useId();
 const [open,setOpen]=useState(false);
 const [highlight,setHighlight]=useState<{query:string;id:number}|null>(null);
 const composing=useRef(false);
 const activeOption=useRef<HTMLLIElement|null>(null);
 const fresh=query===resultsQuery&&!loading&&!disabled&&!error;
 const visible=open&&fresh;
 const selectedIndex=highlight?.query===query?options.findIndex(p=>p.id===highlight.id):-1;
 const index=selectedIndex<0?0:selectedIndex;
 const selected=visible?options[index]:undefined;
 useEffect(()=>{activeOption.current?.scrollIntoView?.({block:'nearest'});},[selected?.id,visible]);
 function choose(product:T){setOpen(false);onSelect(product);}
 return <div className={styles.picker}>
  <label htmlFor={id}>Buscar por nombre o clave</label>
  <input id={id} ref={inputRef} role="combobox" autoComplete="off" aria-autocomplete="list"
   aria-expanded={Boolean(visible&&options.length)} aria-controls={`${id}-list`}
   aria-activedescendant={selected?`${id}-option-${selected.id}`:undefined}
   aria-describedby={`${id}-help`} value={query} maxLength={100} disabled={disabled}
   onFocus={()=>setOpen(true)} onBlur={()=>setOpen(false)}
   onCompositionStart={()=>{composing.current=true;}} onCompositionEnd={()=>{composing.current=false;}}
   onChange={e=>{setHighlight(null);setOpen(true);onQueryChange(e.target.value);}}
   onKeyDown={e=>{
    if(e.key==='Enter')e.preventDefault();
    if(composing.current||e.nativeEvent.isComposing||disabled)return;
    if(e.key==='Escape'){setOpen(false);return;}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
     e.preventDefault();setOpen(true);
     if(fresh&&options.length){const next=!open?0:(index+(e.key==='ArrowDown'?1:-1)+options.length)%options.length;setHighlight({query,id:options[next].id});}
    }
    if(selected&&((e.key==='Tab'&&!e.shiftKey)||e.key==='Enter')){e.preventDefault();choose(selected);}
   }}/>
  <small id={`${id}-help`}>Escribe para buscar. Usa las flechas y Enter o Tab para elegir y pasar a la cantidad.</small>
  <p role="status" className={styles.status}>{error|| (open&&(loading||query!==resultsQuery)?'Buscando productos…':visible&&!options.length?'Sin resultados para esta búsqueda.':'')}</p>
  <ul id={`${id}-list`} role="listbox" aria-label="Productos" hidden={!visible||!options.length} className={styles.list}>
   {visible&&options.map((product,i)=><li key={product.id} id={`${id}-option-${product.id}`} role="option" ref={index===i?activeOption:undefined} aria-selected={index===i}
    onMouseDown={e=>e.preventDefault()} onClick={()=>choose(product)} className={styles.option}>
    {(()=>{const p=splitProduct(product.name,product.code);return <><span className={styles.clave}>{product.key?.trim()||p.clave||'Sin clave'}</span><strong>{p.name}</strong><ProductTags formula={product.formula} brand={product.brand}/><span className={styles.uom}>{unitLabel(product.uom)}</span></>;})()}
    {product.available!==undefined&&<small>{product.available<=0?'Sin existencia':`Disponible: ${product.available}`}</small>}
   </li>)}
  </ul>
 </div>;
}
