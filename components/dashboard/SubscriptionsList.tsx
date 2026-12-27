"use client";
/**
 * P094 – "My Subscriptions" section for the dashboard. Receives the
 * server-fetched initial list as props (server component parent) and
 * manages client-side removal on unsubscribe without a full page reload.
 */
import { useState } from "react";
import { useTranslations } from "next-intl";
import { UnsubscribeButton } from "./UnsubscribeButton";

export interface SubscriptionRow {
  id: string;
  roomId: string;
  roomSlug: string | null;
  roomName: string | null;
  frequency: "HOURLY" | "DAILY";
}

export function SubscriptionsList({ initialSubscriptions }: { initialSubscriptions: SubscriptionRow[] }) {
  const [subscriptions, setSubscriptions] = useState(initialSubscriptions);

  const t = useTranslations("dashboard");

  if (subscriptions.length === 0) return null;

  return (
    <section className="max-w-4xl mx-auto px-6 pb-10" aria-labelledby="subscriptionsHeading">
      <h2 id="subscriptionsHeading" className="text-lg font-semibold mb-3">
        {t("subscriptions")}
      </h2>
      <ul className="space-y-2">
        {subscriptions.map((sub) => {
          const title = sub.roomName ?? sub.roomSlug ?? t("unknownDrawing");
          return (
            <li
              key={sub.id}
              className="flex items-center justify-between gap-3 bg-[#12121a] border border-slate-800 rounded-lg px-4 py-2 text-sm"
            >
              <span className="min-w-0 break-words">
                {title}{" "}
                <span className="text-slate-400 text-xs">({t("digest", { frequency: sub.frequency })})</span>
              </span>
              <UnsubscribeButton
                roomId={sub.roomId}
                title={title}
                onUnsubscribed={() => setSubscriptions((prev) => prev.filter((s) => s.id !== sub.id))}
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
