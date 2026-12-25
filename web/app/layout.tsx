import { Geist, Geist_Mono } from "next/font/google";
import { REST_SCRIPT } from "@/lib/rest";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

const sans = Geist({ variable: "--font-geist", subsets: ["latin"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata = {
  title: "Open-Pokko",
  description: "A crew of Poks, your self-hosted AI agents.",
  applicationName: "Open-Pokko",
  appleWebApp: { capable: true, title: "Open-Pokko", statusBarStyle: "black-translucent" },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFFFFF" },
    { media: "(prefers-color-scheme: dark)", color: "#0B0B0D" },
  ],
};

export default function RootLayout({ children }: { children?: React.ReactNode }) {
  return (
    <html lang="en" className={`${mono.variable} ${sans.variable} dark h-full antialiased`} suppressHydrationWarning>
      <head>
        {/* Applique le thème enregistré avant le premier rendu : pas de flash de couleur. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        {/* Au repos, les mouvements sans fin s'arrêtent (lib/rest.ts). */}
        <script dangerouslySetInnerHTML={{ __html: REST_SCRIPT }} />
      </head>
      <body className="h-full">{children}</body>
    </html>
  );
}
