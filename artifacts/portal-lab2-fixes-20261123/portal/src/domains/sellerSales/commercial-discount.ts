/** Input validation only. Server quotes own customer permissions, floors, taxes and totals. */
export function parseCommercialDiscount(input:string):number|null{
 const normalized=input.trim().replace(',','.');
 if(!/^\d{1,2}(?:\.\d{1,4})?$/.test(normalized))return null;
 const value=Number(normalized);return Number.isFinite(value)&&value>=0&&value<=27.1?value:null;
}
