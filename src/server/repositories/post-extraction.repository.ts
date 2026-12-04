import "server-only";
import type { AppLocale } from "@/lib/locales";
import type { TripItemCategory } from "@/schemas/trip.schema";
import { getDb } from "@/server/infra/db";

// Lieu ou activité tiré d'un récit (#86), déjà revalidé par le service.
export type ExtractedItem = {
  title: string;
  category: TripItemCategory;
  // Nom du lieu sur une carte ; null : pas de lieu précis.
  place_name: string | null;
  // Le récit hésite, déconseille ou reste vague : à vérifier par le voyageur.
  uncertain: boolean;
  // Même lieu ou même activité qu'un élément précédent de la liste.
  duplicate: boolean;
};

// Une extraction par langue : les titres sont écrits dans la langue de l'interface.
export async function findPostExtraction(postId: number, locale: AppLocale): Promise<ExtractedItem[] | null> {
  const db = await getDb();
  const { rows } = await db.query<{ items: ExtractedItem[] }>("select items from post_extraction where post_id = $1 and locale = $2", [postId, locale]);
  return rows[0]?.items ?? null;
}

// Deux extractions simultanées du même récit : la première enregistrée fait foi pour tout le monde.
export async function insertPostExtraction(postId: number, locale: AppLocale, items: ExtractedItem[]): Promise<ExtractedItem[]> {
  const db = await getDb();
  await db.query("insert into post_extraction (post_id, locale, items) values ($1, $2, $3) on conflict (post_id, locale) do nothing", [
    postId,
    locale,
    JSON.stringify(items),
  ]);
  return (await findPostExtraction(postId, locale)) ?? items;
}
