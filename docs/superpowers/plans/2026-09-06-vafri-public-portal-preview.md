# Vafri Public Portal Preview Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publish a public, static Vercel preview that lets stakeholders open every Vafri portal mockup from one safe landing page.

**Architecture:** A standalone `portal-preview/` directory is the Vercel project root. It contains an index page with navigation cards and one static HTML entry point per portal, copied from the existing self-contained mockups. It has no API, credentials, employee data, Odoo connection, or real operational information.

**Tech Stack:** HTML, CSS, vanilla JavaScript already embedded in the mockups, Vercel static deployment.

---

### Task 1: Assemble the standalone static site

**Files:**
- Create: `portal-preview/index.html`
- Create: `portal-preview/almacen/index.html`
- Create: `portal-preview/atencion-clientes/index.html`
- Create: `portal-preview/contabilidad/index.html`
- Create: `portal-preview/gerencia/index.html`
- Create: `portal-preview/ruta/index.html`
- Create: `portal-preview/subgerencia/index.html`

- [ ] **Step 1: Verify that each source mockup is self-contained.**

Run: `rg -n 'https?://|src="(?!data:)|href="(?!#)' mockups/*.html`

Expected: no runtime dependency required for the static preview.

- [ ] **Step 2: Create the landing page.**

Implement a responsive Vafri-branded page that explains this is a UX preview and provides one clearly labelled link for each portal.

- [ ] **Step 3: Copy the six approved mockups under route directories.**

Keep their source unchanged so existing interactions remain representative.

- [ ] **Step 4: Open the local landing page and every route.**

Expected: all seven entry points load, and the landing page links resolve.

- [ ] **Step 5: Commit only preview-site files.**

Run: `git add portal-preview && git commit -m "feat: add public portal preview site"`

### Task 2: Deploy the static project publicly

**Files:**
- Create (deployment metadata, ignored): `portal-preview/.vercel/project.json`

- [ ] **Step 1: Verify the active Vercel account.**

Run: `npx vercel whoami`

Expected: an authenticated account or a clear sign-in prompt.

- [ ] **Step 2: Link `portal-preview/` as an independent Vercel project.**

Run: `npx vercel link --yes` from `portal-preview/`.

Expected: `.vercel/project.json` describes a project for this preview only.

- [ ] **Step 3: Deploy production.**

Run: `npx vercel --prod --yes`

Expected: a public `https://…vercel.app` URL.

- [ ] **Step 4: Verify the deployed landing page and a portal route.**

Run: `npx vercel curl / --deployment <deployment-url>` and open a route in a browser.

Expected: HTTP success and working portal navigation.
