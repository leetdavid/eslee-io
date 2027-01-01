import type { Metadata } from "next";
import { DM_Serif_Display, Inter, JetBrains_Mono } from "next/font/google";
import { cn } from "@/lib/utils";
import "./globals.css";

const fontBody = Inter({
  subsets: ["latin"],
  variable: "--font-body",
});

const fontDisplay = DM_Serif_Display({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-display",
});

const fontMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://lunch.eslee.io"),
  title: "Lunch: a slot machine for deciding where to eat",
  description:
    "Can't decide where to eat? Add your lunch spots, spin the slot machine and go where it lands. Free, with no sign-up.",
  alternates: { canonical: "./" },
  openGraph: { siteName: "Lunch", type: "website", url: "./" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={cn(
          "min-h-screen antialiased",
          fontBody.variable,
          fontDisplay.variable,
          fontMono.variable,
        )}
      >
        {children}
      </body>
    </html>
  );
}
