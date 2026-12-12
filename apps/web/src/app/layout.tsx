import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
// Fontes empacotadas (mesmo padrão do Manager V2): o build não depende de internet.
import "@fontsource/sora/500.css";
import "@fontsource/sora/600.css";
import "@fontsource/sora/700.css";
import "@fontsource/sora/800.css";
import "@fontsource/manrope/400.css";
import "@fontsource/manrope/500.css";
import "@fontsource/manrope/600.css";
import "@fontsource/manrope/700.css";
import { Providers } from "./providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "EasyPDV",
  description: "EasyPDV — frente de caixa EasyFood.",
  icons: { icon: "/favicon.ico" },
};

export const viewport: Viewport = { themeColor: "#0f172a" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className="dark">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
