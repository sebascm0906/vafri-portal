import {expect,it} from 'vitest';
import workspace from './fixtures/workspace.json';
import confirmation from './fixtures/command.json';
import stale from './fixtures/stale.json';
import {parseConfirmation,parseWorkspace} from './contract';
// Captured from real Odoo HttpCase responses in vafri_invoice_discount/tests/evidence/apply-final2.log,
// test_real_http_contract_security_and_replay. Synthetic local database only.
it('parses actual HTTP workspace and confirmation without adapting backend fields',()=>{
 const parsed=parseWorkspace(workspace,workspace.scope);
 const original=parsed.items[0];
 const result=parseConfirmation(confirmation,{commandId:'http-contract-verification',expectedScope:parsed.scope,requestId:original.id,expectedRevision:original.revision,expectedFinancialToken:original.financialToken,finalPercent:'42.25'},original);
 expect(result.finalPercent).toBe('42.25');
 expect(result.status).toBe('confirmed');
 expect(result.confirmedBy).toBe('Synthetic accounting');
});
it('parses actual stale HTTP decision with its old audit and new financial token',()=>{
 const original=parseWorkspace(workspace,workspace.scope).items[0];
 const item=parseWorkspace(stale,workspace.scope).items[0];
 expect(item.status).toBe('stale');
 expect(item.financialToken).not.toBe(original.financialToken);
 expect(item.finalPercent).toBe('42.25');
 expect(item.confirmedAt).toBe(confirmation.item.confirmedAt);
});
import ready from './fixtures/ready.json';
import applied from './fixtures/applied.json';
import replay from './fixtures/replay.json';
import staleAfterApply from './fixtures/staleAfterApply.json';
import {parseApplication,validItem} from './contract';
// Captured from actual Odoo application HTTP responses (apply-final2.log).
it('accepts actual ready, application, replay and stale-after-application HTTP contracts',()=>{
 if(!validItem(ready.item))throw Error('Invalid ready fixture');
 const command={commandId:'http-apply',expectedScope:workspace.scope,requestId:ready.item.id,expectedRevision:ready.item.revision,expectedFinancialToken:ready.item.financialToken};
 expect(parseApplication(applied,command,ready.item).application?.after?.total).toBe('127.6');
 expect(parseApplication(replay,command,ready.item)).toEqual(applied.item);
 expect(validItem(staleAfterApply)).toBe(true);
 expect(staleAfterApply.application.status).toBe('stale');
});
