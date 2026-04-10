import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Schedule Assistant",
  description: "Deployable web app scaffold for Schedule Assistant."
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
