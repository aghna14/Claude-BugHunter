import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono-code",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "LINMAS Ciamis — Portal Keamanan Aplikasi",
    template: "%s · LINMAS Ciamis",
  },
  description:
    "Sistem Informasi Gerbang Aplikasi & Pengamanan — portal asesmen keamanan, manajemen kerentanan, dan sertifikasi aplikasi perangkat daerah Kabupaten Ciamis.",
  applicationName: "LINMAS Ciamis",
  authors: [{ name: "Dinas Komunikasi dan Informatika Kabupaten Ciamis" }],
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#070911" },
    { media: "(prefers-color-scheme: light)", color: "#f4f5fa" },
  ],
};

const themeScript = `(function(){try{var t=localStorage.getItem("linmas-theme");if(t==="light"){document.documentElement.classList.remove("dark")}else{document.documentElement.classList.add("dark")}}catch(e){document.documentElement.classList.add("dark")}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" className={`dark ${inter.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen bg-bg font-sans text-fg antialiased">{children}</body>
    </html>
  );
}