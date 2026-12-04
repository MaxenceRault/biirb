"use client";

import { useCallback, useEffect, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { useConfirm } from "@/components/ui/ConfirmDialog";

// Renvoie {} pour une réponse 204, null en cas d'erreur (affichée par la page d'administration).
type Call = <T>(path: string, init?: { method?: string; body?: unknown }) => Promise<T | null>;

type CreatorRequest = { id: number; created_at: string; user: { id: string; username: string; display_name: string; stories: number } };
type Creator = { id: string; username: string; display_name: string; creator_since: string; stories: number };

// Onglet « Créateurs » de l'admin : demandes du statut (dès 5 récits visibles) à accepter ou refuser, créateurs actuels
// dont on peut retirer le statut. Chaque décision est inscrite au journal (admin_action).
export function AdminCreators({ call }: { call: Call }) {
  const t = useTranslations("Admin.creators");
  const format = useFormatter();
  const confirm = useConfirm();
  const [data, setData] = useState<{ requests: CreatorRequest[]; creators: Creator[] } | null>(null);

  const load = useCallback(() => {
    void call<{ requests: CreatorRequest[]; creators: Creator[] }>("/creators").then((result) => result && setData(result));
  }, [call]);
  useEffect(load, [load]);

  async function decide(request: CreatorRequest, approved: boolean) {
    if (!approved) {
      const confirmed = await confirm({
        title: t("rejectConfirm.title", { name: request.user.display_name }),
        message: t("rejectConfirm.message"),
        confirmLabel: t("rejectConfirm.action"),
        icon: "block",
        danger: true,
      });
      if (!confirmed) return;
    }
    if (await call(`/creators/requests/${request.id}`, { method: "PATCH", body: { approved } })) load();
  }

  async function revoke(creator: Creator) {
    const confirmed = await confirm({
      title: t("revokeConfirm.title", { name: creator.display_name }),
      message: t("revokeConfirm.message"),
      confirmLabel: t("revokeConfirm.action"),
      icon: "block",
      danger: true,
    });
    if (confirmed && (await call(`/creators/${creator.id}`, { method: "DELETE" }))) load();
  }

  if (!data) return <p className="text-body-sm text-ink-soft">{t("loading")}</p>;
  const date = (value: string) => format.dateTime(new Date(value), { day: "numeric", month: "short", year: "numeric" });

  return (
    <div className="flex flex-col gap-6">
      <Card className="flex flex-col gap-4 p-5">
        <h2 className="font-display text-headline-sm text-ink">{t("requestsTitle", { count: data.requests.length })}</h2>
        {data.requests.length === 0 ? (
          <EmptyState>{t("noRequests")}</EmptyState>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {data.requests.map((request) => (
              <li key={request.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className="flex flex-col">
                  <Link href={`/profile/${request.user.username}`} className="font-medium text-ink hover:underline">
                    {request.user.display_name} <span className="text-ink-soft">@{request.user.username}</span>
                  </Link>
                  <span className="text-body-sm text-ink-soft">
                    {t("requestMeta", { stories: request.user.stories, date: date(request.created_at) })}
                  </span>
                </span>
                <span className="flex gap-2">
                  <Button variant="secondary" size="sm" onClick={() => void decide(request, false)}>
                    {t("reject")}
                  </Button>
                  <Button size="sm" onClick={() => void decide(request, true)}>
                    {t("approve")}
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="flex flex-col gap-4 p-5">
        <h2 className="font-display text-headline-sm text-ink">{t("creatorsTitle", { count: data.creators.length })}</h2>
        {data.creators.length === 0 ? (
          <EmptyState>{t("noCreators")}</EmptyState>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {data.creators.map((creator) => (
              <li key={creator.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className="flex flex-col">
                  <Link href={`/profile/${creator.username}`} className="font-medium text-ink hover:underline">
                    {creator.display_name} <span className="text-ink-soft">@{creator.username}</span>
                  </Link>
                  <span className="text-body-sm text-ink-soft">
                    {t("creatorMeta", { stories: creator.stories, date: date(creator.creator_since) })}
                  </span>
                </span>
                <Button variant="secondary" size="sm" onClick={() => void revoke(creator)}>
                  {t("revoke")}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
