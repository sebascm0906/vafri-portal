import type {PortalSession} from '@/auth/portal-api';

export class SellerMiniAccessError extends Error {
  constructor(){super('Tu acceso cambió o venció. Vuelve al acceso único.');}
}
export type SellerMiniScope = Readonly<{
  identityId:string;
  assignmentId:number;
  accessId:string;
  companyIds:readonly string[];
  expiresAt:number;
}>;
export function sellerMiniScope(session:PortalSession):SellerMiniScope {
  const access=session.activeAccess;
  const expiresAt=Date.parse(session.expiresAt);
  if(session.identityKind!=='employee'||!/^\d+$/.test(session.identityId)||Number(session.identityId)<=0||
    !Number.isFinite(expiresAt)||expiresAt<=Date.now()||access?.role!=='supply'||!access.available||
    !Number.isSafeInteger(access.assignmentId)||access.assignmentId<=0||access.id!==`supply:${access.assignmentId}`||
    !Array.isArray(access.companyIds)||!access.companyIds.length||
    !access.companyIds.every(id=>/^[1-9]\d*$/.test(id))||new Set(access.companyIds).size!==access.companyIds.length)
    throw new SellerMiniAccessError();
  return Object.freeze({identityId:session.identityId,assignmentId:access.assignmentId,accessId:access.id,
    companyIds:Object.freeze([...access.companyIds]),expiresAt});
}
