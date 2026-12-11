import { Fredoka, JetBrains_Mono } from "next/font/google";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

const display = Fredoka({ variable: "--font-fredoka", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"] });

export const metadata = {
  title: "Open-Pokko",
  description: "Une bande de Poks, tes agents IA à héberger toi-même.",
  applicationName: "Open-Pokko",
  appleWebApp: { capable: true, title: "Open-Pokko", statusBarStyle: "black-translucent" },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FBF3E4" },
    { media: "(prefers-color-scheme: dark)", color: "#17110F" },
  ],
};

export default function RootLayout({ children }: { children?: React.ReactNode }) {
  return (
    <html lang="fr" className={`${mono.variable} ${display.variable} dark h-full antialiased`} suppressHydrationWarning>
      <head>
        {/* Applique le thème enregistré avant le premier rendu : pas de flash de couleur. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="h-full">{children}</body>
    </html>
  );
}
