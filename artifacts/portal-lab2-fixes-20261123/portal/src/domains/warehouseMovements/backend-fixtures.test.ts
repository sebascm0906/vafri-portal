import {afterEach,expect,it,vi} from 'vitest';
import workspace from './__fixtures__/backend-workspace.json';
import listing from './__fixtures__/backend-listing.json';
import commands from './__fixtures__/backend-commands.json';
import {validMovements} from './contract';
import {sendCommand} from './commands';
afterEach(()=>vi.unstubAllGlobals());
it('accepts real unchanged backend workspaces',()=>{
 expect(validMovements(workspace,workspace.scope)).toBe(true);
 expect(validMovements(listing,listing.scope)).toBe(true);
});
it('accepts every real entry/adjustment/replay receipt correlated with its original command',async()=>{
 for(const pair of commands){
  const [command,result]=pair as [{expectedScope:{identityId:string;accessId:string;companyId:string}},unknown];
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response(JSON.stringify(result),{status:200})));
  expect(await sendCommand(command.expectedScope,JSON.stringify(command),'synthetic')).toMatchObject({status:'confirmed'});
 }
});
