import { describe, expect, it } from 'vitest';
import config from '../next.config';

describe('Production isolation', () => {
  it('routes every operational API exclusively to the production backend', async () => {
    const rules = await config.rewrites!();
    expect(Array.isArray(rules)).toBe(true);
    if (!Array.isArray(rules)) throw new Error('Expected explicit rules');
    expect(rules.map(r => r.source).sort()).toEqual([
      '/attention/:path*', '/billing-inventory/:path*', '/distributor/:path*', '/executive/:path*',
      '/fiscal/:path*', '/invoice-discount/:path*', '/invoice-rif/:path*', '/portal/:path*', '/route-rif/:path*', '/settlement/:path*', '/supply/:path*', '/warehouse/:path*',
    ]);
    for (const rule of rules) {
      expect(new URL(rule.destination).origin).toBe('https://vafri.odoo.com');
    }
  });
});

it('prevents caching discount API responses',async()=>{expect(await config.headers!()).toContainEqual({source:'/invoice-discount/:path*',headers:[{key:'Cache-Control',value:'no-store'}]});});
