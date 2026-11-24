import type { createAlmacenApi } from '@/domains/almacen/api';
import type { createAtencionApi } from '@/domains/atencion/api';
import type { createContabilidadApi } from '@/domains/contabilidad/api';
import type { createExecutiveApi } from '@/domains/executive/api';

/** Structural adapter contracts for the current demo; DTOs remain in each domain. */
export type AlmacenApi = ReturnType<typeof createAlmacenApi>;
export type AtencionApi = ReturnType<typeof createAtencionApi>;
export type ContabilidadApi = ReturnType<typeof createContabilidadApi>;
export type ExecutiveReadApi = ReturnType<typeof createExecutiveApi>['reader'];
export type ExecutiveDecisionApi = ReturnType<typeof createExecutiveApi>['manager'];
