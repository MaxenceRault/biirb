import "server-only";
import { getDb } from "@/server/infra/db";

// Collections de récits enregistrés : privées, lues et modifiées par leur titulaire seulement (user_id dans chaque requête).

const UNIQUE_VIOLATION = "23505";

export class CollectionExistsError extends Error {
  constructor() {
    super("collection_exists");
  }
}

export type CollectionRow = { id: number; name: string; count: number; contains: boolean };

// count : récits encore visibles ; contains : ce récit y est (false sans postId).
export async function findCollections(userId: string, postId: number | null): Promise<CollectionRow[]> {
  const db = await getDb();
  const { rows } = await db.query<CollectionRow>(
    `select c.id, c.name,
       (select count(*)::int from post_collection_item i join post p on p.id = i.post_id and not p.is_hidden
        where i.collection_id = c.id) as count,
       exists (select 1 from post_collection_item i where i.collection_id = c.id and i.post_id = $2) as contains
     from post_collection c where c.user_id = $1 order by c.created_at`,
    [userId, postId],
  );
  return rows;
}

// Profil : collections et ids des récits qu'elles contiennent, pour filtrer les enregistrés.
export async function findCollectionPostIds(userId: string): Promise<{ id: number; name: string; post_ids: number[] }[]> {
  const db = await getDb();
  const { rows } = await db.query<{ id: number; name: string; post_ids: number[] }>(
    `select c.id, c.name, coalesce(array_agg(i.post_id order by i.added_at desc) filter (where i.post_id is not null), '{}') as post_ids
     from post_collection c left join post_collection_item i on i.collection_id = c.id
     where c.user_id = $1 group by c.id order by c.created_at`,
    [userId],
  );
  return rows;
}

export async function countCollections(userId: string): Promise<number> {
  const db = await getDb();
  const { rows } = await db.query<{ total: number }>("select count(*)::int as total from post_collection where user_id = $1", [userId]);
  return rows[0].total;
}

export async function insertCollection(userId: string, name: string): Promise<number> {
  const db = await getDb();
  try {
    const { rows } = await db.query<{ id: number }>("insert into post_collection (user_id, name) values ($1, $2) returning id", [userId, name]);
    return rows[0].id;
  } catch (error) {
    if ((error as { code?: string }).code === UNIQUE_VIOLATION) throw new CollectionExistsError();
    throw error;
  }
}

// Les récits restent enregistrés : seule la collection disparaît.
export async function deleteCollection(userId: string, collectionId: number): Promise<boolean> {
  const db = await getDb();
  const { rowCount } = await db.query("delete from post_collection where id = $1 and user_id = $2", [collectionId, userId]);
  return rowCount === 1;
}

// Ranger un récit, c'est aussi l'enregistrer. false : collection d'un autre utilisateur ou récit masqué ou supprimé.
export async function addPostToCollection(userId: string, collectionId: number, postId: number): Promise<boolean> {
  const client = await (await getDb()).connect();
  try {
    await client.query("begin");
    const { rowCount } = await client.query(
      `insert into post_collection_item (collection_id, post_id)
       select c.id, p.id from post_collection c, post p
       where c.id = $1 and c.user_id = $2 and p.id = $3 and not p.is_hidden
       on conflict do nothing`,
      [collectionId, userId, postId],
    );
    const owned = await client.query(
      "select 1 from post_collection c, post p where c.id = $1 and c.user_id = $2 and p.id = $3 and not p.is_hidden",
      [collectionId, userId, postId],
    );
    if (owned.rowCount === 0) {
      await client.query("rollback");
      return false;
    }
    if (rowCount === 1) {
      await client.query("insert into post_save (user_id, post_id) values ($1, $2) on conflict do nothing", [userId, postId]);
    }
    await client.query("commit");
    return true;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function removePostFromCollection(userId: string, collectionId: number, postId: number): Promise<boolean> {
  const db = await getDb();
  const { rowCount } = await db.query(
    `delete from post_collection_item i using post_collection c
     where i.collection_id = c.id and c.id = $1 and c.user_id = $2 and i.post_id = $3`,
    [collectionId, userId, postId],
  );
  return rowCount === 1;
}

// Récit retiré des enregistrés : retiré aussi de toutes les collections de l'utilisateur.
export async function removePostFromAllCollections(userId: string, postId: number) {
  const db = await getDb();
  await db.query(
    `delete from post_collection_item i using post_collection c where i.collection_id = c.id and c.user_id = $1 and i.post_id = $2`,
    [userId, postId],
  );
}
