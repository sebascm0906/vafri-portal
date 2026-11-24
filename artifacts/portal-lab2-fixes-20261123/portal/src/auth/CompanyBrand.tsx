import Image from "next/image";
import type { ReactNode } from "react";

/** Brand of the active company in authenticated portal headers. VAFRI and MEF use their logos. */
export function isMef(companyName: string | null | undefined) {
  return (companyName ?? "").trim().toUpperCase() === "MEF";
}

export function CompanyBrand({ companyName, fallback }: { companyName: string | null | undefined; fallback: ReactNode }) {
  if (isMef(companyName))
    return <Image src="/brand/mef.png" alt="MEF Materiales Valladolid" width={74} height={32} priority />;
  if ((companyName ?? "").trim().toUpperCase() === "VAFRI")
    return <Image src="/brand/vafri.png" alt="Vafri Ceramic" width={98} height={32} priority />;
  return <>{fallback}</>;
}
