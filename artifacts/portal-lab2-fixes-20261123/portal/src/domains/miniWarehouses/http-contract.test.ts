import {expect,it} from 'vitest';
import {parseMiniWarehouses} from './contract';
import artifact from './__fixtures__/http-contract.json';
it.each(['pending','empty','available'] as const)('accepts real isolated HTTP %s response',name=>{const body=artifact[name];const result=parseMiniWarehouses(body,{identityId:body.portalIdentityId,accessId:body.portalAccessId,companyId:body.activeCompanyId},body.selectedWarehouseId,0);expect(result.inventoryState).toBe(name);if(name==='available'){expect(result.rows).toHaveLength(3);expect(new Set(result.rows.map(r=>r.companyId)).size).toBe(3);}});
it('rejects the actual forbidden response as stock data',()=>{expect(artifact.denied.status).toBe(403);expect(()=>parseMiniWarehouses(artifact.denied.body,{companyId:'1',identityId:'22',accessId:'grant:62'},'999999',0)).toThrow();});
