import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import { MobileLayout } from "@/components/layout/MobileLayout";
import { I18nProvider } from "@/lib/i18n";
import { ServicesProvider } from "@/lib/services-context";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "cyrillic"],
});

export const metadata: Metadata = {
  title: "PayDayIT | IT Assets Tracker",
  description: "Premium IT infrastructure and license tracking for dev teams.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="icon" href="/ico.svg" type="image/svg+xml" />
        <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
      </head>
      <body
        className={`${inter.variable} app-body font-display antialiased min-h-screen relative overflow-x-hidden selection:bg-primary/30`}
      >
        <I18nProvider>
          <ServicesProvider>
            <MobileLayout>
              {children}
            </MobileLayout>
          </ServicesProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
