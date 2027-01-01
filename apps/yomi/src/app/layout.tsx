import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { Metadata } from "next";
import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";

import "@/app/globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://yomi.eslee.io"),
  title: { default: "Yomi - Japanese Language Learning", template: "%s - Yomi" },
  description:
    "Learn Japanese by reading: translate text with AI, see furigana over the kanji, and save clips to study again.",
  alternates: { canonical: "./" },
  openGraph: { siteName: "Yomi", type: "website", url: "./" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${GeistSans.variable} ${GeistMono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-background font-sans antialiased">
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
          {children}
          <Toaster richColors position="bottom-right" />
        </ThemeProvider>
      </body>
    </html>
  );
}
