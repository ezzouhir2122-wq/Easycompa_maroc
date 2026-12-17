import "./globals.css";
import type { Metadata } from "next";
export const metadata: Metadata = { title: "EasyCompta Maroc — Comprendre • Comptabiliser • Maîtriser", description: "Assistant de comptabilisation CGNC — Powered by EasyDigia" };
export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" data-theme="dark" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem('ec_theme');if(t)document.documentElement.dataset.theme=t;if(localStorage.getItem('ec_ped')==='1')document.documentElement.dataset.ped='1'}catch(e){}` }} /></head>
      <body>{children}</body>
    </html>
  );
}
