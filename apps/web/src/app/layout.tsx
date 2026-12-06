import type { Metadata, Viewport } from "next";
import "../styles/globals.css";
import { Providers } from "./providers";
import { PwaRegister } from "../components/PwaRegister";
import { GlobalCallManager } from "../components/GlobalCallManager";

export const metadata: Metadata = {
  title: "Mosaic — Temporary Digital Spaces for Real-World Groups",
  description:
    "A private digital space where browsers and devices cooperate to communicate, share media and files, stay coordinated, and preserve memories.",
  manifest: "/manifest.json",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f6f2" },
    { media: "(prefers-color-scheme: dark)", color: "#0d0e12" },
  ],
};

const themeInitScript = `(function(){try{var k="mosaic-theme";var t=localStorage.getItem(k);var m={"light":"paper","rose":"paper","twilight":"obsidian","midnight":"obsidian","dark":"obsidian","forest":"obsidian","espresso":"obsidian","marigold":"obsidian"};var r=m[t]||t;if(!r||r==="system"){r=window.matchMedia("(prefers-color-scheme: dark)").matches?"obsidian":"paper";}if(r==="paper"||r==="obsidian"){document.documentElement.setAttribute("data-theme",r);document.documentElement.style.colorScheme=r==="paper"?"light":"dark";}}catch(e){}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
      </head>
      <body suppressHydrationWarning>
        <Providers>
          <PwaRegister />
          <GlobalCallManager />
          {children}
        </Providers>
      </body>
    </html>
  );
}
