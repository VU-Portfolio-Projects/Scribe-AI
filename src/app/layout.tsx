import "@fontsource-variable/figtree";
import "@fontsource-variable/literata/opsz.css";
import "@fontsource-variable/literata/opsz-italic.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: { default: "Scribe: answers from your sources", template: "%s | Scribe" },
  description: "A research assistant that answers only from the documents you give it, cites every claim, and checks each citation against the source.",
  icons: { icon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Crect width='24' height='24' rx='5' fill='%230E1A17'/%3E%3Crect x='5' y='11' width='14' height='5' fill='%23FFE45C'/%3E%3Cpath d='M6 8h12M6 13.5h12M6 19h8' stroke='%23fff' stroke-width='1.8' stroke-linecap='round'/%3E%3C/svg%3E" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0E1A17" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN">
      <body>{children}</body>
    </html>
  );
}
