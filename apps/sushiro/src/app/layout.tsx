import type { Metadata } from "next";
import { Inter, Noto_Sans_HK } from "next/font/google";
import { cookies } from "next/headers";
import Script from "next/script";
import { LanguageProvider } from "@/components/language-provider";
import { defaultLanguage, languageKey, parseLanguage } from "@/lib/language";
import "./globals.css";

const inter = Inter({ axes: ["opsz"], subsets: ["latin"], variable: "--font-inter" });
// Hong Kong Chinese fallback for devices without PingFang HK.
const notoSansHk = Noto_Sans_HK({ preload: false, variable: "--font-noto-hk" });

// Applies the saved or system theme before first paint, so dark mode never flashes light.
const themeScript = `(function(){try{var t=localStorage.getItem("sushiro-theme");if(t==="dark"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches)){document.documentElement.classList.add("dark")}}catch(e){}})()`;

export const metadata: Metadata = {
  metadataBase: new URL("https://sushiro.eslee.io"),
  // Both languages share one address, so the title and description carry both.
  title: "香港壽司郎籌號 | Sushiro Hong Kong Queue Times",
  description:
    "即時查看全港每間壽司郎分店的輪候時間及輪候組數。Live queue times for every Sushiro branch in Hong Kong. 非官方網站 Unofficial.",
  alternates: { canonical: "./" },
  openGraph: {
    siteName: "香港壽司郎籌號",
    type: "website",
    url: "./",
    images: [{ url: "/icon-512.png", width: 512, height: 512, alt: "香港壽司郎籌號" }],
  },
  twitter: { card: "summary" },
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // Reading the cookie here lets the first paint use the saved language, with no flash of Chinese.
  const language = parseLanguage((await cookies()).get(languageKey)?.value) ?? defaultLanguage;

  return (
    <html
      className={`${inter.variable} ${notoSansHk.variable}`}
      lang={language}
      suppressHydrationWarning
    >
      <body>
        <Script id="sushiro-theme" strategy="beforeInteractive">
          {themeScript}
        </Script>
        <LanguageProvider initialLanguage={language}>{children}</LanguageProvider>
      </body>
    </html>
  );
}
