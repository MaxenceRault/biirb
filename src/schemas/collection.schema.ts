import { z } from "zod";

// Mêmes limites que la table post_collection (db/migrations) ; nombre de collections vérifié par le serveur.
export const COLLECTION_NAME_MAX = 60;
export const COLLECTIONS_MAX = 20;

// POST /api/v1/users/me/collections : nouvelle collection (privée, visible par son titulaire seulement).
export const createCollectionSchema = z.strictObject({ name: z.string().trim().min(1).max(COLLECTION_NAME_MAX) });

// GET /api/v1/users/me/collections?postId= : collections, et pour chacune si elle contient ce récit.
export const collectionsQuerySchema = z.strictObject({ postId: z.coerce.number().int().positive().max(2_147_483_647).optional() });

export const collectionIdSchema = z.coerce.number().int().positive().max(2_147_483_647);

export type CreateCollectionInput = z.infer<typeof createCollectionSchema>;
