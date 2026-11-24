/** Product title for stock views: the product name without Odoo's leading "[internal reference] ". */
export function productName(name:string):string{return name.replace(/^\s*\[[^\]]*\]\s*/,'').trim()||name;}
