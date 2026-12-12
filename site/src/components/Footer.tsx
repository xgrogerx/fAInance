"use client";

import { t, usePrefs } from "@/lib/i18n";

export const GITHUB_URL = "https://github.com/xgrogerx/fAInance";

/** Подвал сайта: о проекте и ссылка на исходный код. Вся вёрстка на утилитах Tailwind */
export function Footer({ compact = false }: { compact?: boolean }) {
  usePrefs();
  return (
    <footer
      aria-label={t("footer.label")}
      className={`mt-auto flex flex-col gap-3 border-t border-line pt-5 text-[13px] text-muted ${compact ? "w-full items-start" : "sm:flex-row sm:items-center sm:justify-between"}`}
    >
      <p className="m-0">
        <span className="font-display font-semibold text-text">f<b className="text-violet-ink">AI</b>nance</span>
        <span className="mx-2" aria-hidden="true">·</span>
        {t("footer.about")}
      </p>
      <nav className="flex flex-wrap items-center gap-2" aria-label={t("footer.label")}>
        <a
          href={GITHUB_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-surface px-3.5 font-semibold text-text no-underline transition-colors hover:bg-violet-soft hover:text-violet-ink focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-violet"
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.53 2.35 1.09 2.92.83.09-.65.35-1.09.63-1.34-2.22-.25-4.56-1.11-4.56-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02a9.6 9.6 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.69-4.57 4.93.36.31.68.92.68 1.86v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2z"/></svg>
          {t("footer.code")}
        </a>
        {!compact && (
          <a href="#top" className="inline-flex min-h-[40px] items-center rounded-xl px-3 text-muted no-underline underline-offset-4 hover:text-text hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-violet">
            {t("footer.top")}
          </a>
        )}
      </nav>
    </footer>
  );
}
