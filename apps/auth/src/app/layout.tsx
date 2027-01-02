import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-inter" });

export const metadata: Metadata = {
  metadataBase: new URL("https://auth.eslee.io"),
  title: { default: "Your eslee.io account", template: "%s | eslee.io" },
  description: "One account for every app on eslee.io.",
  // People come here from an app, never from a search.
  robots: { index: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body>
        <main className="mx-auto min-h-dvh w-full max-w-110 px-5 pt-6 pb-16 sm:pt-26">
          <p className="font-bold text-lg leading-6 tracking-[-0.03em]">eslee.io</p>
          {children}
        </main>
      </body>
    </html>
  );
}
