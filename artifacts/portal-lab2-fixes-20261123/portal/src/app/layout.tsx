import type { Metadata, Viewport } from "next";
import { PwaRegistration } from "@/components/PwaRegistration";
import "./globals.css";

export const metadata: Metadata = {
  title: "Vafri · Portales operativos",
  description:
    "Portales operativos de Vafri Ceramic.",
  robots: { index: false, follow: false },
  appleWebApp: {
    capable: true,
    title: "Vafri",
    statusBarStyle: "default",
  },
  icons: { apple: "/icons/icon-192.png", icon: "/icons/icon-192.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#1e428d",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-MX">
      <body>
        {children}
        <PwaRegistration />
      </body>
    </html>
  );
}
