import type {PortalScope} from '@/auth/portal-api';

/** Validated against the isolated real HTTP commercial-policy/1 fixture. */
export type CommercialPolicy={
 contract:'commercial-policy/1';scope:PortalScope;customerId:string;canEdit:boolean;
 pastePriceListCode:'A'|'B'|'C'|null;customerMaxDiscount:string|null;
 configured:boolean;revision:string;
};
const invalid=()=>new Error('Respuesta de política comercial no válida.');
function object(value:unknown):Record<string,unknown>{
 if(!value||typeof value!=='object'||Array.isArray(value))throw invalid();
 return value as Record<string,unknown>;
}
export function parseCommercialPolicy(value:unknown,scope:PortalScope,customerId:string):CommercialPolicy{
 const body=object(value),echo=object(body.scope);
 if(body.contract!=='commercial-policy/1'||body.customerId!==customerId||!customerId||
 echo.identityId!==scope.identityId||echo.accessId!==scope.accessId||echo.companyId!==scope.companyId||
 typeof body.canEdit!=='boolean'||typeof body.configured!=='boolean'||
 typeof body.revision!=='string'||!/^[a-f0-9]{64}$/.test(body.revision))throw invalid();
 const list=body.pastePriceListCode,discount=body.customerMaxDiscount;
 if(list!==null&&list!=='A'&&list!=='B'&&list!=='C')throw invalid();
 if(discount!==null&&(typeof discount!=='string'||!/^\d{1,2}(?:\.\d{1,4})?$/.test(discount)||Number(discount)>27.1))throw invalid();
 return {contract:'commercial-policy/1',scope:{...scope},customerId,canEdit:body.canEdit,
 pastePriceListCode:list,customerMaxDiscount:discount as string|null,configured:body.configured,revision:body.revision};
}
