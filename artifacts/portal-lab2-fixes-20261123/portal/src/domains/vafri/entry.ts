import {portalRoles, type PortalSession} from '@/auth/portal-api';
/** Presentation only: company 1 is VAFRI in the reviewed production contract. */
export function isVafriEntry(session: PortalSession | null): boolean {
 const access=session?.activeAccess;
 return !!session && session.identityKind==='employee' && !!access && access.role!=='supply' && access.role!=='seller' && access.role!=='distributor' && access.companyId==='1';
}
/** Roles whose VAFRI page only links to their own portal land on it directly (owner 2026-11-27). */
const DIRECT=new Set(['management','submanagement','warehouse_view']);
export function entryDestination(session: PortalSession): string {
 const access=session.activeAccess;
 if(isVafriEntry(session)&&!(access?.available&&DIRECT.has(access.role)))return '/vafri';
 // Sellers land on «Inicio» (owner 2026-11-28); the access itself keeps Odoo's href.
 if(access?.role==='seller')return '/vendedor';
 return access?portalRoles[access.role].href:'/';
}
