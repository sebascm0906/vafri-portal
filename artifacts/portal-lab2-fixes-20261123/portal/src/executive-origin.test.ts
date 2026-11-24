import {afterEach,expect,it,vi} from 'vitest';
afterEach(()=>{vi.unstubAllEnvs();vi.resetModules();});
it.each(['', 'http://127.0.0.1:18079', 'https://vafri-mef-beta.odoo.com'])('keeps production origin despite demo test override %s',async(origin)=>{
 vi.stubEnv('VAFRI_EXECUTIVE_TEST_ORIGIN',origin);
 vi.stubEnv('NODE_ENV','production');
 vi.stubEnv('VAFRI_ATTENTION_BACKEND_ORIGIN','https://vafri-mef-beta.odoo.com');
 const {default:config}=await import('../next.config');
 const rules=await config.rewrites!();
 expect(Array.isArray(rules)).toBe(true);
 if(!Array.isArray(rules))throw new Error('Expected explicit rules');
 for(const rule of rules)expect(new URL(rule.destination).origin).toBe('https://vafri.odoo.com');
});
