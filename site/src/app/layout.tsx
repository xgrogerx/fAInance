import type { Metadata } from "next";
import { Onest, Unbounded } from "next/font/google";
import { cookies, headers } from "next/headers";
import { DICT } from "@/lib/dict";
import { PrefsProvider, type Lang, type Theme } from "@/lib/i18n";
import "./globals.css";

const onest = Onest({ subsets: ["latin", "cyrillic"], variable: "--font-onest", weight: ["400", "500", "600", "700"] });
const unbounded = Unbounded({ subsets: ["latin", "cyrillic"], variable: "--font-unbounded", weight: ["500", "600", "700"] });

/** Язык: из cookie, иначе из настроек браузера, иначе русский */
async function pickLang(): Promise<Lang> {
  const saved = (await cookies()).get("fainance_lang")?.value;
  if (saved === "ru" || saved === "en" || saved === "kk") return saved;
  const accept = ((await headers()).get("accept-language") ?? "").toLowerCase();
  if (accept.startsWith("kk")) return "kk";
  if (accept.startsWith("en")) return "en";
  return "ru";
}

export async function generateMetadata(): Promise<Metadata> {
  const lang = await pickLang();
  return { title: DICT["app.title"][lang], description: DICT["app.description"][lang] };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await pickLang();
  const saved = (await cookies()).get("fainance_theme")?.value;
  const theme: Theme | null = saved === "dark" || saved === "light" ? saved : null;
  return (
    <html lang={lang} data-theme={theme ?? undefined} className={`${onest.variable} ${unbounded.variable}`} suppressHydrationWarning>
      <body>
        <PrefsProvider initialLang={lang} initialTheme={theme}>{children}</PrefsProvider>
      </body>
    </html>
  );
}
