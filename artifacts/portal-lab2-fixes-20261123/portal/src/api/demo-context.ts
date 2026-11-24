import type { PortalRole } from '@/auth/session';

/** Public demo actor context; a real adapter must obtain authority from the server. */
export type Context = { role: string; online: boolean; employee: string };

export function guard(context: Context, requiredRole: PortalRole): void {
  if (context.role !== requiredRole) throw new Error('Rol sin permiso para esta operación.');
  if (!context.online) throw new Error('Se requiere conexión. No se guardan operaciones pendientes.');
}
