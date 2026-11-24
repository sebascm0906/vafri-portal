export const dynamic = "force-static";
export function GET() {
  return Response.json({
    status: "ok",
    mode: "production",
    version: "0.3.0-rif",
    backendConnected: false,
  });
}
