"use client";

import { POPOVER_CLASS_NAME } from "@/components/ui/Popover";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { apiFetch } from "@/client/session";
import { useDismiss } from "@/client/hooks/useDismiss";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { FormError } from "@/components/ui/FormError";
import { Input } from "@/components/ui/Input";
import { COLLECTION_NAME_MAX } from "@/schemas/collection.schema";

type Collection = { id: number; name: string; count: number; contains: boolean };

// Ranger un récit enregistré dans une ou plusieurs collections (privées), ou en créer une. Ouvert juste après
// « Enregistrer » ; fermé au clic à l'extérieur ou avec Échap.
export function CollectionPicker({ postId, onClose }: { postId: number; onClose: () => void }) {
  const t = useTranslations("Collections");
  const panel = useRef<HTMLDivElement>(null);
  const [collections, setCollections] = useState<Collection[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  useDismiss(panel, true, onClose);
  const base = "/api/v1/users/me/collections";

  useEffect(() => {
    let cancelled = false;
    void apiFetch<{ collections: Collection[] }>(`${base}?postId=${postId}`).then((result) => {
      if (!cancelled) setCollections("data" in result ? result.data.collections : []);
    });
    return () => {
      cancelled = true;
    };
  }, [postId]);

  async function toggle(collection: Collection) {
    setError(null);
    const result = await apiFetch<{ collections: Collection[] }>(`${base}/${collection.id}/posts/${postId}`, {
      method: collection.contains ? "DELETE" : "PUT",
    });
    if ("data" in result) setCollections(result.data.collections);
    else setError(t(`errors.${result.error === "NOT_FOUND" ? "NOT_FOUND" : "INTERNAL_ERROR"}`));
  }

  // Nouvelle collection : créée puis le récit y est rangé.
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const name = String(new FormData(form).get("name") ?? "").trim();
    if (!name) return;
    setPending(true);
    setError(null);
    const created = await apiFetch<{ collections: Collection[] }>(`${base}?postId=${postId}`, { method: "POST", body: { name } });
    if ("error" in created) {
      setPending(false);
      return setError(t(`errors.${["COLLECTION_EXISTS", "COLLECTION_LIMIT"].includes(created.error) ? created.error : "INTERNAL_ERROR"}`));
    }
    const collection = created.data.collections.find((item) => item.name === name);
    if (collection) await toggle(collection);
    else setCollections(created.data.collections);
    form.reset();
    setPending(false);
  }

  return (
    <div
      ref={panel}
      role="dialog"
      aria-label={t("title")}
      // Mobile : en bas de l'écran sur toute la largeur (ancré au bouton, il sortirait par la droite).
      className={`fixed inset-x-4 above-tab-bar z-30 flex flex-col gap-3 p-4 ${POPOVER_CLASS_NAME} sm:absolute sm:inset-x-auto sm:top-full sm:bottom-auto sm:left-0 sm:mt-2 sm:w-72`}
    >
      <p className="font-display text-label-lg text-ink">{t("title")}</p>
      {collections === null ? (
        <p className="text-body-sm text-ink-soft">{t("loading")}</p>
      ) : collections.length === 0 ? (
        <p className="text-body-sm text-ink-soft">{t("none")}</p>
      ) : (
        <ul className="flex max-h-56 flex-col gap-2 overflow-y-auto">
          {collections.map((collection) => (
            <li key={collection.id}>
              <Checkbox checked={collection.contains} onChange={() => void toggle(collection)}>
                {collection.name}
              </Checkbox>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={create} className="flex gap-2">
        <Input name="name" maxLength={COLLECTION_NAME_MAX} placeholder={t("newPlaceholder")} aria-label={t("newLabel")} className="h-9" />
        <Button type="submit" size="sm" disabled={pending}>
          {t("create")}
        </Button>
      </form>
      <FormError>{error}</FormError>
      <p className="text-label-sm text-ink-soft">{t("private")}</p>
    </div>
  );
}
