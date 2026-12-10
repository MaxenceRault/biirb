import "server-only";
import { COLLECTIONS_MAX } from "@/schemas/collection.schema";
import {
  addPostToCollection,
  CollectionExistsError,
  countCollections,
  deleteCollection as deleteCollectionRow,
  findCollections,
  insertCollection,
  removePostFromCollection,
} from "@/server/repositories/collection.repository";

export class CollectionError extends Error {
  constructor(public readonly code: "NOT_FOUND" | "COLLECTION_EXISTS" | "COLLECTION_LIMIT") {
    super(code);
  }
}

// Collections du compte connecté (privées) ; postId : pour cocher celles qui contiennent ce récit.
export async function listCollections(userId: string, postId: number | null = null) {
  return { collections: await findCollections(userId, postId) };
}

// Pas de filtre de mots bannis : une collection n'est jamais montrée à quelqu'un d'autre que son titulaire.
export async function createCollection(userId: string, name: string, postId: number | null = null) {
  if ((await countCollections(userId)) >= COLLECTIONS_MAX) throw new CollectionError("COLLECTION_LIMIT");
  try {
    await insertCollection(userId, name);
  } catch (error) {
    if (error instanceof CollectionExistsError) throw new CollectionError("COLLECTION_EXISTS");
    throw error;
  }
  return listCollections(userId, postId);
}

// Les récits restent enregistrés.
export async function deleteCollection(userId: string, collectionId: number) {
  if (!(await deleteCollectionRow(userId, collectionId))) throw new CollectionError("NOT_FOUND");
  return listCollections(userId);
}

// Ranger un récit l'enregistre aussi ; retirer d'une collection le laisse enregistré.
export async function setPostInCollection(userId: string, collectionId: number, postId: number, inside: boolean) {
  if (inside) {
    if (!(await addPostToCollection(userId, collectionId, postId))) throw new CollectionError("NOT_FOUND");
  } else if (!(await removePostFromCollection(userId, collectionId, postId))) {
    throw new CollectionError("NOT_FOUND");
  }
  return listCollections(userId, postId);
}
