/** Presentation only. Never derive a product identifier from unverified name text. */
export function productDisplayName(name:string,sku?:string):string{
 if(!sku?.trim())return name;
 const match=/^\s*(?:\[([^\]]+)\]|\(([^)]+)\)|\{([^}]+)\})\s*(.+)$/.exec(name);
 if(!match||(match[1]??match[2]??match[3]).trim()!==sku.trim()||!match[4].trim())return name;
 return match[4].trim();
}
