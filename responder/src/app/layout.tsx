import type { Metadata, Viewport } from "next";
import { Golos_Text, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import { Providers } from "@/components/providers";
import { Footer } from "@/components/shell/footer";
import { Navbar } from "@/components/shell/navbar";
import { copy } from "@/lib/copy";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const golosText = Golos_Text({
  subsets: ["latin"],
  variable: "--font-golos-text",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: `${copy.brand.name} · ${copy.brand.portalName}`,
    template: `%s | ${copy.brand.name} ${copy.brand.portalName}`,
  },
  description: copy.brand.tagline,
  icons: {
    icon: "/images/rakshak-mark.png",
    apple: "/images/rakshak-mark.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#f5efe2",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${golosText.variable} ${jetbrainsMono.variable}`}
    >
      <body className="flex min-h-screen flex-col bg-canvas text-strong">
        <Providers>
          <Navbar />
          <main className="flex-1">{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
