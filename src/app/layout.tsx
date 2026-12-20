import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "Orbit · Account command center", description: "A calm command center for your account groups, presence, and reports." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
