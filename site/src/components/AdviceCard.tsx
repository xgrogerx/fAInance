"use client";

import Link from "next/link";
import type { Advice } from "@/lib/ai/advisor";
import { t } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { Icon, type IconName } from "./Icon";

const ICON: Record<Advice["tone"], IconName> = { danger: "alert", warn: "bolt", good: "target", info: "spark" };

export function AdviceCard({ a }: { a: Advice }) {
  const { dispatch } = useStore();
  return (
    <article className={`advice tone-${a.tone}`}>
      <div className="advice-head">
        <div className="advice-icon" aria-hidden="true"><Icon name={a.risk ? "alert" : ICON[a.tone]} size={22} /></div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span className="advice-kind">{a.kind}</span>
          <h3 className="h3">{a.title}</h3>
        </div>
      </div>
      <p>{a.text}</p>
      <div className="advice-actions">
        {a.action?.href && <Link href={a.action.href} className="btn dark sm">{a.action.label}</Link>}
        {a.action?.oneOffTxId && (
          <button type="button" className="btn dark sm" onClick={() => dispatch({ type: "oneOff", id: a.action!.oneOffTxId!, value: true })}>
            {a.action.label}
          </button>
        )}
        <button type="button" className="btn soft sm" onClick={() => dispatch({ type: "hideAdvice", id: a.id })}>{t("adv.hide")}</button>
        <span className="advice-source">{a.source}</span>
      </div>
    </article>
  );
}
