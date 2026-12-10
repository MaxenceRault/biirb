"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { apiFetch } from "@/client/session";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterBar, FilterChip } from "@/components/ui/FilterChip";
import { Icon } from "@/components/ui/Icon";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { StoryCard, StoryGrid, type StoryCardData } from "@/components/StoryCard";

export type SavedCollection = { id: number; name: string; post_ids: number[] };

// Onglet « Enregistrés » du profil : tous les récits enregistrés, ou ceux d'une collection (privée). Supprimer une
// collection laisse ses récits enregistrés.
export function SavedCollections({
  saved,
  collections,
  onCollectionsChange,
}: {
  saved: StoryCardData[];
  collections: SavedCollection[];
  onCollectionsChange: (collections: SavedCollection[]) => void;
}) {
  const t = useTranslations("Collections");
  const tProfile = useTranslations("Profile");
  const confirm = useConfirm();
  const [selected, setSelected] = useState<number | null>(null);
  const current = collections.find((collection) => collection.id === selected) ?? null;
  const stories = current ? saved.filter((story) => current.post_ids.includes(story.id)) : saved;

  async function remove(collection: SavedCollection) {
    const confirmed = await confirm({
      title: t("deleteConfirm.title", { name: collection.name }),
      message: t("deleteConfirm.message"),
      confirmLabel: t("deleteConfirm.action"),
      icon: "delete",
      danger: true,
    });
    if (!confirmed) return;
    const result = await apiFetch(`/api/v1/users/me/collections/${collection.id}`, { method: "DELETE" });
    if ("error" in result) return;
    setSelected(null);
    onCollectionsChange(collections.filter((item) => item.id !== collection.id));
  }

  return (
    <div className="flex flex-col gap-4">
      {collections.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <FilterBar label={t("filterLabel")}>
            <FilterChip active={selected === null} onClick={() => setSelected(null)}>
              {t("all")}
            </FilterChip>
            {collections.map((collection) => (
              <FilterChip key={collection.id} active={selected === collection.id} onClick={() => setSelected(collection.id)}>
                {collection.name}
                <span className="text-label-sm opacity-70">{saved.filter((story) => collection.post_ids.includes(story.id)).length}</span>
              </FilterChip>
            ))}
          </FilterBar>
          {current && (
            <Button variant="secondary" size="sm" onClick={() => void remove(current)} className="gap-1.5">
              <Icon name="delete" className="size-4" />
              {t("delete")}
            </Button>
          )}
        </div>
      )}
      {stories.length === 0 ? (
        <EmptyState>{current ? t("emptyCollection") : tProfile("empty.saved")}</EmptyState>
      ) : (
        <StoryGrid>
          {stories.map((story) => (
            <li key={story.id}>
              <StoryCard story={story} />
            </li>
          ))}
        </StoryGrid>
      )}
    </div>
  );
}
