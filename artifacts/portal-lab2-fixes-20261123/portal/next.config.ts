import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_ROUTE_SUPPLY: "1", CATALOG_CONSULTATION: "1", NEXT_PUBLIC_CATALOG_CONSULTATION: "1" },
  async rewrites() {
    // Production release: API traffic must always use the operational database.
    // Local visual checks may point to a synthetic backend; production always uses Odoo.
    const attentionOrigin = process.env.VAFRI_ODOO_ORIGIN || "https://vafri.odoo.com";
    return [
      { source: "/supply/:path*", destination: `${attentionOrigin}/supply/:path*` },
      { source: "/invoice-discount/:path*", destination: `${attentionOrigin}/invoice-discount/:path*` },
      { source: "/invoice-rif/:path*", destination: `${attentionOrigin}/invoice-rif/:path*` },
      { source: "/route-rif/:path*", destination: `${attentionOrigin}/route-rif/:path*` },
      { source: "/settlement/:path*", destination: `${attentionOrigin}/settlement/:path*` },
      // Inventario Facturación (owner 2026-11-28): Facturación, Gerencia and Subgerencia.
      { source: "/billing-inventory/:path*", destination: `${attentionOrigin}/billing-inventory/:path*` },
      { source: "/fiscal/:path*", destination: `${attentionOrigin}/fiscal/:path*` },
      { source: "/executive/:path*", destination: `${attentionOrigin}/executive/:path*` },
      {
        source: "/distributor/:path*",
        destination: `${attentionOrigin}/distributor/:path*`,
      },
      {
        source: "/portal/:path*",
        destination: `${attentionOrigin}/portal/:path*`,
      },
      {
        source: "/warehouse/:path*",
        destination: `${attentionOrigin}/warehouse/:path*`,
      },
      {
        source: "/attention/:path*",
        destination: `${attentionOrigin}/attention/:path*`,
      },
    ];
  },
  async headers() {
    return [
      { source: "/supply/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
      { source: "/invoice-discount/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
      { source: "/invoice-rif/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
      { source: "/route-rif/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
      { source: "/settlement/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
      { source: "/billing-inventory/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
      { source: "/fiscal/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
      { source: "/executive/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
      {
        source: "/distributor/:path*",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
      {
        source: "/portal/:path*",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
      {
        source: "/attention/:path*",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
      {
        source: "/warehouse/:path*",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
      {
        source: "/almacen-operativo/sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache" }],
      },
    ];
  },
};

export default nextConfig;
