import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VORTEX — Universal Cloud Game Hub & Launcher",
  description:
    "Save your games, launchers, profiles, and cloud saves in one place and launch them seamlessly across every device.",
  icons: {
    icon: "/vortex-icon.png",
    apple: "/vortex-icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="vortex-bg antialiased selection:bg-cyan-500/30 selection:text-cyan-100">
        {children}
      </body>
    </html>
  );
}
