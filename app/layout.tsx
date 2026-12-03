import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TradeNews — Forex market intelligence",
  description:
    "A focused workspace for forex market news, price action, and upcoming economic events.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
