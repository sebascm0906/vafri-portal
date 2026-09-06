# Vafri Portal PWA Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build one deployable TypeScript PWA that faithfully ports the five approved Vafri internal portals while keeping the legacy mockups and their tests as regression references.

**Architecture:** `portal/` is an independent Next.js App Router project; the repository root preserves documentation, mockups and legacy Node tests. Shared UI, session, connection state, fixtures and typed API contracts live under `portal/src/`; each portal owns its domain module and route. `MockPortalApi` makes the application usable without Odoo, while `PortalApi` is the explicit boundary for the later backend.

**Tech Stack:** Next.js App Router, React, TypeScript strict, CSS modules or scoped CSS, Vitest + Testing Library, Playwright smoke tests, Web App Manifest, Vercel.

---

## Planned file structure

```text
portal/
  app/
    (portals)/{almacen,atencion,gerencia,subgerencia,contabilidad}/page.tsx
    api/health/route.ts
    manifest.ts
    layout.tsx
    page.tsx
  public/{icons,logo}/
  src/
    api/{portal-api.ts,mock-portal-api.ts,errors.ts,types.ts}/
    auth/{auth-provider.tsx,session.ts,fixtures.ts}/
    components/{AppShell,EmployeeLogin,ConnectionStatus,...}/
    domains/{almacen,atencion,gerencia,subgerencia,contabilidad}/
    fixtures/{almacen,atencion,gerencia,contabilidad}/
    lib/{connection,idempotency,permissions}/
    styles/{tokens.css,globals.css}/
  tests/{unit,integration,e2e}/
  .env.example
  README.md
  package.json
  tsconfig.json
```

### Task 1: Establish the isolated application baseline

**Files:**
- Create: `portal/` Next.js project files
- Create: `portal/README.md`
- Create: `portal/.env.example`
- Modify: `.gitignore`

- [ ] **Step 1: Capture the legacy baseline before scaffolding.**

Run: `node --test tests/*.test.mjs`

Expected: 215 passing tests and no modification to `mockups/` or `tests/`.

- [ ] **Step 2: Scaffold Next.js with App Router and strict TypeScript under `portal/`.**

Run the official scaffold command with TypeScript, ESLint, App Router and no embedded credentials. Keep the outer repository untouched.

- [ ] **Step 3: Add scripts for typecheck, lint, unit tests, E2E tests and production build.**

Expected scripts: `lint`, `typecheck`, `test`, `test:e2e`, `build`.

- [ ] **Step 4: Add a failing smoke test for the root application route.**

Test: `portal/tests/unit/app-smoke.test.tsx`

- [ ] **Step 5: Implement the minimal root route and confirm the test passes.**

Run: `npm test -- --run portal/tests/unit/app-smoke.test.tsx`

- [ ] **Step 6: Document local setup and public environment variables.**

Include `NEXT_PUBLIC_PORTAL_API_URL` as optional API base URL and explicitly prohibit secrets in `NEXT_PUBLIC_*`.

- [ ] **Step 7: Commit the foundation scaffold.**

### Task 2: Create design tokens, application shell and accessibility primitives

**Files:**
- Create: `portal/src/styles/tokens.css`
- Create: `portal/src/styles/globals.css`
- Create: `portal/src/components/AppShell.tsx`
- Create: `portal/src/components/PortalNavigation.tsx`
- Create: `portal/src/components/{StatusBadge,ConnectionStatus,EmptyState,ErrorState,OfflineBlocker}.tsx`
- Test: `portal/tests/unit/components/*.test.tsx`

- [ ] **Step 1: Add failing tests for labelled navigation, visible focus and semantic status text.**

- [ ] **Step 2: Implement Vafri tokens and 44 px interactive controls.**

Use the existing light background, blue context, red primary action, and text-plus-color status semantics.

- [ ] **Step 3: Implement desktop-first `AppShell` with responsive navigation.**

Keep portal-specific navigation definitions outside the generic component.

- [ ] **Step 4: Implement loading, empty, forbidden, error and offline presentation primitives.**

- [ ] **Step 5: Run component tests, lint and typecheck.**

- [ ] **Step 6: Commit the shared visual foundation.**

### Task 3: Implement mock session, connection guard and typed API boundary

**Files:**
- Create: `portal/src/auth/{session.ts,fixtures.ts,auth-provider.tsx}`
- Create: `portal/src/api/{types.ts,errors.ts,portal-api.ts,mock-portal-api.ts}`
- Create: `portal/src/lib/{connection.ts,idempotency.ts,permissions.ts}`
- Create: `portal/src/components/EmployeeLogin.tsx`
- Test: `portal/tests/unit/{auth,api,lib}/*.test.ts`

- [ ] **Step 1: Write failing tests for employee number + PIN success, invalid credentials and role-scoped session.**

- [ ] **Step 2: Define `PortalRole`, session DTOs, read DTOs, mutation input/result DTOs and normalized error union.**

- [ ] **Step 3: Define `PortalApi` with role-neutral reads and separate role-specific mutation interfaces.**

Subgerencia consumes only executive read interfaces; it must not import a mutation client.

- [ ] **Step 4: Implement `MockAuthProvider` and `MockPortalApi` using typed fixtures.**

- [ ] **Step 5: Add connection state and mutation guard that returns `offline` before any mutation.**

- [ ] **Step 6: Add idempotency-key generation to mutation calls without persisting an offline queue.**

- [ ] **Step 7: Run tests, lint and typecheck; commit.**

### Task 4: Add routes, manifest, health and deployment configuration

**Files:**
- Create: `portal/app/(portals)/*/page.tsx`
- Create: `portal/app/api/health/route.ts`
- Create: `portal/app/manifest.ts`
- Create: `portal/public/icons/*`
- Create: `portal/public/sw.js`
- Modify: `portal/next.config.*`
- Test: `portal/tests/integration/{routing,health,manifest}.test.ts`

- [ ] **Step 1: Write failing route and manifest tests for the five internal portals.**

- [ ] **Step 2: Implement a role-aware entry route and the five route shells.**

- [ ] **Step 3: Implement health/version response with no operational data.**

- [ ] **Step 4: Add manifest, Vafri icons and a service worker limited to app shell/static assets.**

Do not cache API responses or queue mutations.

- [ ] **Step 5: Run production build and route/manifest tests.**

- [ ] **Step 6: Commit routes and PWA metadata.**

### Task 5: Port Almacén with FIFO and driver acceptance boundaries

**Files:**
- Create: `portal/src/domains/almacen/{types,api,fixtures,AlmacenPortal,Receipts,Transfers,Inventory}.tsx`
- Create: `portal/src/components/{KpiCard,FilterBar,MasterDetail,AuditTimeline,EvidencePanel,ConfirmationDialog}.tsx`
- Test: `portal/tests/integration/almacen/*.test.tsx`

- [ ] **Step 1: Translate existing Almacén test cases into failing app-level tests before porting each flow.**

- [ ] **Step 2: Port dashboard, CEDIS switching, inventory consultation and critical-stock presentation.**

- [ ] **Step 3: Port receipt counting and difference resolution.**

Require a reason before release; released receipts are immutable and update mock stock once.

- [ ] **Step 4: Port FIFO distributor preparation and transfer state machine.**

Preserve FIFO, available-stock validation, driver accept/reject, recount and valid-document departure requirements.

- [ ] **Step 5: Add a failing authorization-boundary test: Almacén fixtures, UI and API expose only fiscal status, never fiscal entity or date mutation.**

- [ ] **Step 6: Implement the boundary and verify offline blocks every mutation.**

- [ ] **Step 7: Run portal tests, legacy tests, lint, typecheck and build; commit.**

### Task 6: Port Atención a Clientes without physical reservation

**Files:**
- Create: `portal/src/domains/atencion/{types,api,fixtures,AtencionPortal,ClientProfile,Presales,Applications,Urgencies}.tsx`
- Test: `portal/tests/integration/atencion/*.test.tsx`

- [ ] **Step 1: Create failing tests for client search, profile, active applications and empty states.**

- [ ] **Step 2: Port client search/profile and contact/fiscal corrections with audit entries.**

- [ ] **Step 3: Port pre-sale capture and schedule changes.**

Pre-sales contain customer, product, quantities, next visit and delivery type only: no price, discount, reservation or stock decrement.

- [ ] **Step 4: Port courier urgency and the customer-confirmed fiscal-decision state.**

- [ ] **Step 5: Port seller customer applications and the read-only credit proposal after three qualifying purchases.**

- [ ] **Step 6: Verify all mutations are online-only and preserve connection feedback.**

- [ ] **Step 7: Run tests, legacy regression, lint, typecheck and build; commit.**

### Task 7: Port Gerencia authorizations and audit

**Files:**
- Create: `portal/src/domains/gerencia/{types,api,fixtures,GerenciaPortal,Dashboard,Alerts,Authorizations,Reports}.tsx`
- Test: `portal/tests/integration/gerencia/*.test.tsx`

- [ ] **Step 1: Write failing tests for filters, priority-to-detail navigation and authorization context.**

- [ ] **Step 2: Port executive KPIs, period/CEDIS/route filters and alerts.**

- [ ] **Step 3: Port authorization details with evidence and a mandatory decision comment.**

- [ ] **Step 4: Implement approve/reject as a single immutable mutation that writes an audit record but never executes the source operation.**

- [ ] **Step 5: Port connected-only demo report export/share with explicit non-production labels.**

- [ ] **Step 6: Add tests for unauthorized/offline decision denial, audit completeness and immutability.**

- [ ] **Step 7: Run tests, legacy regression, lint, typecheck and build; commit.**

### Task 8: Port Subgerencia as read-only executive visibility

**Files:**
- Create: `portal/src/domains/subgerencia/{SubgerenciaPortal,Dashboard,Alerts,Authorizations,Reports}.tsx`
- Test: `portal/tests/integration/subgerencia/*.test.tsx`

- [ ] **Step 1: Write failing tests asserting the read-only band, full executive visibility and absent decision controls.**

- [ ] **Step 2: Reuse only Gerencia read DTOs and present KPIs, filters, alerts, evidence and audit details.**

- [ ] **Step 3: Implement connected-only demonstrative report actions without importing a Gerencia mutation API.**

- [ ] **Step 4: Add a negative test that a forged Subgerencia request cannot approve, reject or comment through UI or mock API.**

- [ ] **Step 5: Run tests, legacy regression, lint, typecheck and build; commit.**

### Task 9: Port Contabilidad with controlled fiscal and collection flows

**Files:**
- Create: `portal/src/domains/contabilidad/{types,api,fixtures,ContabilidadPortal,Accounts,Collections,Documents,CashCuts}.tsx`
- Test: `portal/tests/integration/contabilidad/*.test.tsx`

- [ ] **Step 1: Write failing tests for customer account selection, aging semaphore and document context.**

- [ ] **Step 2: Port account search and account detail with documents, aging, payments and audit history.**

- [ ] **Step 3: Port payment validation and application as two separate audited transitions.**

Transfer validation requires reference and proof; only application changes balance and credit state.

- [ ] **Step 4: Port fiscal route presentation and exceptional correction.**

Correction requires motive, prior/new entity, actor and timestamp, applies immediately and needs no approval; timbrado remains a controlled demo state only.

- [ ] **Step 5: Port cash cuts, including the mandatory reason for a difference and one-time close.**

- [ ] **Step 6: Verify session/role/offline denial for every mutation and exclude bank/PAC/SAT implementations.**

- [ ] **Step 7: Run tests, legacy regression, lint, typecheck and build; commit.**

### Task 10: Document backend contracts and production handoff boundaries

**Files:**
- Create: `docs/api-contracts.md`
- Modify: `portal/README.md`
- Create: `portal/docs/subdomain-strategy.md`
- Test: `portal/tests/unit/api-contracts.test.ts` or a structured contract validation

- [ ] **Step 1: Enumerate each read/mutation operation with portal, role, request, response, permission, idempotency expectation and business rule.**

- [ ] **Step 2: Document error normalization and backend enforcement requirements.**

- [ ] **Step 3: Document environment variables, local setup, Vercel deployment and future subdomain mappings.**

- [ ] **Step 4: Add a verification that contracts contain the mandatory portal and permission coverage.**

- [ ] **Step 5: Run documentation/contract tests and commit.**

### Task 11: Complete responsive, accessibility and end-to-end QA

**Files:**
- Create: `portal/tests/e2e/{smoke,roles,offline}.spec.ts`
- Modify: affected components/tests

- [ ] **Step 1: Add Playwright smoke coverage for login and route navigation for all five portals.**

- [ ] **Step 2: Add E2E coverage for the critical Almacén, Subgerencia and Gerencia permission paths.**

- [ ] **Step 3: Run responsive checks at desktop, tablet and narrow mobile widths.**

- [ ] **Step 4: Verify keyboard navigation, focus restoration, status announcements and touch target sizing.**

- [ ] **Step 5: Run the complete command set.**

Run: `node --test tests/*.test.mjs && npm --prefix portal run lint && npm --prefix portal run typecheck && npm --prefix portal test && npm --prefix portal run build && npm --prefix portal run test:e2e`

- [ ] **Step 6: Commit QA coverage and any narrowly scoped fixes.**

### Task 12: Deploy the PWA preview on Vercel

**Files:**
- Create (ignored deployment metadata): `portal/.vercel/project.json`
- Modify: `portal/README.md`

- [ ] **Step 1: Confirm the Vercel project and deploy from `portal/`.**

Reuse `vafri-portales-preview` only after the PWA build succeeds; do not expose secrets or configure a production custom domain.

- [ ] **Step 2: Run production build locally and deploy with the Vercel CLI.**

- [ ] **Step 3: Verify HTTPS access to the application, health endpoint and each portal route.**

- [ ] **Step 4: Record the preview URL and remaining Odoo.sh dependencies in the README.**

- [ ] **Step 5: Commit deployment documentation only; never commit Vercel tokens or generated local secrets.**
