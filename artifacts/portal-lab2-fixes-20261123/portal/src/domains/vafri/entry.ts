import {portalRoles, type PortalSession} from '@/auth/portal-api';
/** Presentation only: company 1 is VAFRI in the reviewed production contract. */
export function isVafriEntry(session: PortalSession | null): boolean {
 const access=session?.activeAccess;
 return !!session && session.identityKind==='employee' && !!access && access.role!=='supply' && access.role!=='seller' && access.role!=='distributor' && access.companyId==='1';
}
export function entryDestination(session: PortalSession): string {
 return isVafriEntry(session)?'/vafri':session.activeAccess?portalRoles[session.activeAccess.role].href:'/';
}
