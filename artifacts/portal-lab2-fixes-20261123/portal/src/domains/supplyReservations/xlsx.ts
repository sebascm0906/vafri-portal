/**
 * Read the first sheet of an .xlsx in the browser, with no library (owner 2026-12-11: «habilita subir excel»).
 * An .xlsx is a zip of XML files: the zip is read with DataView, entries are inflated with DecompressionStream
 * and the XML is read with DOMParser. Old .xls (binary BIFF) files are not read: people save them as .xlsx or .csv.
 */
export const MAX_SHEET_ROWS=1000;

export class SheetError extends Error{}

const utf8=new TextDecoder();

async function inflate(data:Uint8Array):Promise<Uint8Array>{
 const stream=new ReadableStream<Uint8Array>({start(c){c.enqueue(data);c.close();}}).pipeThrough(new DecompressionStream('deflate-raw') as unknown as ReadableWritablePair<Uint8Array,Uint8Array>);
 return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** The zip's files by name (only the ones asked for are inflated). */
async function unzip(buffer:ArrayBuffer,wanted:(name:string)=>boolean):Promise<Map<string,string>>{
 const view=new DataView(buffer),bytes=new Uint8Array(buffer);
 let end=-1;
 for(let i=buffer.byteLength-22;i>=Math.max(0,buffer.byteLength-65557);i--)if(view.getUint32(i,true)===0x06054b50){end=i;break;}
 if(end<0)throw new SheetError('El archivo no es un Excel .xlsx válido.');
 const count=view.getUint16(end+10,true);let at=view.getUint32(end+16,true);
 const out=new Map<string,string>();
 for(let n=0;n<count;n++){
  if(view.getUint32(at,true)!==0x02014b50)throw new SheetError('El archivo no es un Excel .xlsx válido.');
  const method=view.getUint16(at+10,true),size=view.getUint32(at+20,true);
  const nameLen=view.getUint16(at+28,true),extraLen=view.getUint16(at+30,true),commentLen=view.getUint16(at+32,true);
  const local=view.getUint32(at+42,true);
  const name=utf8.decode(bytes.subarray(at+46,at+46+nameLen));
  at+=46+nameLen+extraLen+commentLen;
  if(!wanted(name))continue;
  const start=local+30+view.getUint16(local+26,true)+view.getUint16(local+28,true);
  const raw=bytes.subarray(start,start+size);
  if(method!==0&&method!==8)throw new SheetError('El Excel usa una compresión que no se puede leer; guárdalo de nuevo como .xlsx o .csv.');
  out.set(name,utf8.decode(method===0?raw:await inflate(raw)));
 }
 return out;
}

const xml=(text:string)=>new DOMParser().parseFromString(text,'application/xml');
const all=(node:Document|Element,tag:string)=>Array.from(node.getElementsByTagNameNS('*',tag));
const textOf=(node:Element)=>all(node,'t').map(t=>t.textContent??'').join('');

/** «AB12» → 27 (zero-based column). */
function column(ref:string){let n=0;for(const ch of ref.replace(/\d+$/,'').toUpperCase())n=n*26+(ch.charCodeAt(0)-64);return n-1;}

/** The cells of the first sheet as text, row by row (empty rows dropped). */
export async function readFirstSheet(buffer:ArrayBuffer):Promise<string[][]>{
 const head=new Uint8Array(buffer.slice(0,4));
 if(head[0]===0xd0&&head[1]===0xcf&&head[2]===0x11&&head[3]===0xe0)throw new SheetError('Los archivos .xls (Excel 97-2003) no se pueden leer: en Excel usa «Guardar como» .xlsx o .csv.');
 if(head[0]!==0x50||head[1]!==0x4b)throw new SheetError('El archivo no es un Excel .xlsx válido.');
 const files=await unzip(buffer,n=>n==='xl/workbook.xml'||n==='xl/_rels/workbook.xml.rels'||n==='xl/sharedStrings.xml'||/^xl\/worksheets\/[^/]+\.xml$/.test(n));
 let sheetPath='xl/worksheets/sheet1.xml';
 const book=files.get('xl/workbook.xml'),rels=files.get('xl/_rels/workbook.xml.rels');
 if(book&&rels){
  const first=all(xml(book),'sheet')[0];
  const rid=first?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')??first?.getAttribute('r:id');
  const target=all(xml(rels),'Relationship').find(r=>r.getAttribute('Id')===rid)?.getAttribute('Target');
  if(target)sheetPath=target.startsWith('/')?target.slice(1):'xl/'+target.replace(/^\.\//,'');
 }
 const sheet=files.get(sheetPath);
 if(!sheet)throw new SheetError('El Excel no tiene hojas con datos.');
 const shared=files.has('xl/sharedStrings.xml')?all(xml(files.get('xl/sharedStrings.xml') as string),'si').map(textOf):[];
 const rows:string[][]=[];
 for(const row of all(xml(sheet),'row')){
  const cells:string[]=[];let next=0;
  for(const c of all(row,'c')){
   const ref=c.getAttribute('r');const at=ref?column(ref):next;next=at+1;
   const type=c.getAttribute('t'),v=all(c,'v')[0]?.textContent??'';
   const value=type==='s'?(shared[Number(v)]??''):type==='inlineStr'?textOf(c):type==='b'?(v==='1'?'VERDADERO':'FALSO'):v;
   cells[at]=value.trim();
  }
  const filled=Array.from(cells,v=>v??'');
  if(filled.some(Boolean))rows.push(filled);
  if(rows.length>MAX_SHEET_ROWS)throw new SheetError(`El Excel trae más de ${MAX_SHEET_ROWS} renglones; deja solo las claves de esta solicitud.`);
 }
 return rows;
}

const KEY=/^(clave|claves|c[oó]digo|codigo|sku|no\.? ?de ?parte|parte|art[ií]culo|key)$/i;
const QTY=/^(cantidad|cant\.?|piezas|pzas\.?|pz|qty|unidades)$/i;
const BRAND=/^(marca|brand|l[ií]nea)$/i;

/**
 * Rows of a sheet as the lines the paste box reads: «clave<TAB>cantidad» or «clave<TAB>marca<TAB>cantidad».
 * Columns come from a header (Clave, Marca, Cantidad…) when there is one; otherwise by position, with empty columns
 * dropped, and the same rules as pasting decide (two or three columns; anything else is reported with its reason).
 */
export function sheetToList(rows:string[][]):string{
 const header=rows[0]?.map(h=>h.trim())??[];
 const k=header.findIndex(h=>KEY.test(h)),q=header.findIndex(h=>QTY.test(h)),b=header.findIndex(h=>BRAND.test(h));
 if(k>=0&&q>=0)return rows.slice(1).map(r=>[r[k]??'',...(b>=0?[r[b]??'']:[]),r[q]??''].map(v=>v.trim()))
  .filter(cols=>cols.some(Boolean)).map(cols=>cols[0]&&cols.slice(1).every(v=>!v)?cols[0]:cols.join('\t')).join('\n');
 const used=new Set<number>();for(const r of rows)r.forEach((v,i)=>{if(v)used.add(i);});
 const order=[...used].sort((a,c)=>a-c);
 const body=rows.length>1&&rows[0].every(v=>!v||!/\d/.test(v))?rows.slice(1):rows;
 return body.map(r=>order.map(i=>r[i]??'').filter(Boolean).join('\t')).filter(Boolean).join('\n');
}
