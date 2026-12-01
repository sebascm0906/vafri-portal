/** Content-Disposition is a filename hint, never a path or a source of authorization. */
export function pdfFilename(header:string|null):string|null{
 if(!header||header.length>8192)return null;
 const extended=/(?:^|;)\s*filename\*\s*=\s*UTF-8'[^']*'([^;\s]+)/i.exec(header);
 const regular=/(?:^|;)\s*filename\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^;]+))/i.exec(header);
 let value:string|undefined;
 if(extended){try{value=decodeURIComponent(extended[1]);}catch{/* Try the nonextended filename, if present. */}}
 if(!value&&regular)value=regular[1]!==undefined?regular[1].replace(/\\(["\\])/g,'$1'):regular[2].trim();
 if(!value)return null;
 let name=value.normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'').replace(/[<>:"/\\|?*]/g,'_').replace(/^\.+/,'').trim();
 if(!name||name.toLowerCase()==='pdf'||!name.replace(/\.pdf$/i,'').trim())return null;
 name=name.replace(/\.pdf$/i,'').replace(/[. ]+$/,'');if(!name)return null;
 if(/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(name))name='_'+name;
 return Array.from(name).slice(0,180).join('')+'.pdf';
}
