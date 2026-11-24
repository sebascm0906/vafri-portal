export const moduleGroups = [
  {label:'Inicio',ids:['overview']},
  {label:'Operación',ids:['customers','routes','sales','collections','warehouse']},
  {label:'Administración',ids:['purchasing','invoicing','commissions','closing']},
  {label:'Control',ids:['assignments','authorizations','reports']},
];
export type Section={id:string;title:string;description:string;columns:string[];rows:string[][];total:number;truncated:boolean;status:'consultation'|'pending';reason?:string};
export type Capability={id:string;label:string;status:'consultation'|'pending';sectionIds:string[]};
export type Workspace={scope:{identityId:string;accessId:string;companyId:string};role:string;companyName:string;serverNow:string;filters:{start:string;end:string};sections:Section[];pending:string[];capabilities:Capability[];routeScope:{baseRouteIds:string[];assignmentOverview:boolean}};
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const strings=(v:unknown):v is string[]=>Array.isArray(v)&&v.every(x=>typeof x==='string');
const unique=(v:string[])=>new Set(v).size===v.length;
const status=(v:unknown)=>v==='consultation'||v==='pending';
const sectionMap:Record<string,string[]>={overview:[],routes:['routes','bases','physical_routes'],sales:['sales'],warehouse:['loads','inventory'],collections:['receivables'],assignments:['assignments','physical_assignments'],customers:[],purchasing:[],invoicing:['rif','invoice_drafts'],commissions:[],closing:[],authorizations:[],reports:[]};
export function validWorkspace(v:unknown):v is Workspace {
 if(!record(v)||!record(v.scope)||!record(v.filters)||!record(v.routeScope))return false;
 const scope=v.scope,filters=v.filters,routes=v.routeScope;
 if(!['identityId','accessId','companyId'].every(k=>typeof scope[k]==='string'&&!!scope[k]))return false;
 if(!strings(routes.baseRouteIds)||!unique(routes.baseRouteIds)||!routes.baseRouteIds.every(x=>/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(x))||typeof routes.assignmentOverview!=='boolean'||(v.role==='submanagement'&&routes.assignmentOverview))return false;
 if(!['management','submanagement'].includes(String(v.role))||typeof v.companyName!=='string'||typeof v.serverNow!=='string'||!Number.isFinite(Date.parse(v.serverNow))||!['start','end'].every(k=>typeof filters[k]==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(filters[k] as string))||!strings(v.pending))return false;
 if(!Array.isArray(v.sections)||!v.sections.every(x=>record(x)&&typeof x.id==='string'&&Object.values(sectionMap).flat().includes(x.id)&&typeof x.title==='string'&&typeof x.description==='string'&&status(x.status)&&strings(x.columns)&&Array.isArray(x.rows)&&x.rows.length<=200&&x.rows.every(r=>strings(r)&&r.length===(x.columns as string[]).length)&&Number.isInteger(x.total)&&Number(x.total)>=x.rows.length&&typeof x.truncated==='boolean'&&(x.reason===undefined||typeof x.reason==='string')&&(x.status!=='pending'||(x.rows.length===0&&x.total===0&&typeof x.reason==='string'&&!!x.reason))))return false;
 const ids=v.sections.map(x=>x.id);if(!unique(ids))return false;
 if(!Array.isArray(v.capabilities)||!v.capabilities.length||!v.capabilities.every(x=>record(x)&&typeof x.id==='string'&&Object.hasOwn(sectionMap,x.id)&&typeof x.label==='string'&&!!x.label&&status(x.status)&&strings(x.sectionIds)&&unique(x.sectionIds)&&x.sectionIds.every(id=>ids.includes(id)&&sectionMap[x.id as string].includes(id))))return false;
 return unique(v.capabilities.map(x=>x.id));
}
