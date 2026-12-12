"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAi } from "@/lib/ai-server";
import { monthLower } from "@/lib/format";
import { t, usePrefs } from "@/lib/i18n";
import { useInsights } from "@/lib/insights";
import type { Key } from "@/lib/dict";
import { Icon, type IconName } from "./Icon";
import { Prefs } from "./Prefs";

const LINKS: { href: string; label: Key; icon: IconName }[] = [
  { href: "/", label: "nav.home", icon: "home" },
  { href: "/operations", label: "nav.operations", icon: "list" },
  { href: "/budget", label: "nav.budget", icon: "target" },
  { href: "/analytics", label: "nav.analytics", icon: "chart" },
];

export function Sidebar() {
  usePrefs();
  const path = usePathname();
  const ins = useInsights();
  const { status } = useAi();
  const prev = new Date(ins.today.getFullYear(), ins.today.getMonth() - 1, 1);
  return (
    <nav className="sidebar" aria-label={t("nav.sections")}>
      <Link href="/" className="logo" aria-label={t("nav.logoHome")}>
        <span className="logo-mark" aria-hidden="true">f</span>
        <span className="logo-text">f<b>AI</b>nance</span>
      </Link>
      <div className="nav">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className="nav-link" aria-current={path === l.href ? "page" : undefined}>
            <Icon name={l.icon} />
            {t(l.label)}
            {l.href === "/operations" && ins.reviewCount > 0 && <span className="nav-badge">{ins.reviewCount}</span>}
          </Link>
        ))}
      </div>
      {ins.prevSpentTotal > 0 && <div className="side-card">
        <strong>{t("side.reportTitle", { month: monthLower(prev) })}</strong>
        <span>{t("side.reportText")}</span>
        <Link href="/analytics" className="btn sm" style={{ alignSelf: "flex-start" }}>{t("side.read")}</Link>
      </div>}
      <div className="side-foot">
        <span className={`ai-status ${status}`} role="status"><span aria-hidden="true" />{t(status === "on" ? "ai.on" : status === "off" ? "ai.off" : "ai.loading")}</span>
        <Prefs onDark />
      </div>
    </nav>
  );
}
