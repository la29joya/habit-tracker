import "./globals.css";
import { Bricolage_Grotesque } from "next/font/google";
const font = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font" });
export const metadata = { title: "RESET – Personal Growth System", appleWebApp: { capable: true, title: "RESET" } };
export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" as const };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={font.variable} suppressHydrationWarning><body>{children}</body></html>;
}
