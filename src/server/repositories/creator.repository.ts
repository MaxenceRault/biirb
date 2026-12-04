import "server-only";
import { getDb } from "@/server/infra/db";

// Statut créateur : accordé par un admin sur demande (users.creator_since), demandes dans creator_request.

const UNIQUE_VIOLATION = "23505";

export class CreatorRequestPendingError extends Error {
  constructor() {
    super("creator_request_pending");
  }
}

export type CreatorRequestStatus = "pending" | "approved" | "rejected";

// creator : statut accordé ; request : dernière demande (null : jamais demandé).
export async function findCreatorState(userId: string): Promise<{ creator: boolean; request: CreatorRequestStatus | null }> {
  const db = await getDb();
  const { rows } = await db.query<{ creator: boolean; request: CreatorRequestStatus | null }>(
    `select u.creator_since is not null as creator,
       (select r.status from creator_request r where r.user_id = u.id order by r.created_at desc limit 1) as request
     from users u where u.id = $1`,
    [userId],
  );
  return rows[0] ?? { creator: false, request: null };
}

export async function insertCreatorRequest(userId: string) {
  const db = await getDb();
  try {
    await db.query("insert into creator_request (user_id) values ($1)", [userId]);
  } catch (error) {
    if ((error as { code?: string }).code === UNIQUE_VIOLATION) throw new CreatorRequestPendingError();
    throw error;
  }
}

const VISIBLE_STORIES = "(select count(*)::int from post p where p.author_id = u.id and not p.is_hidden and not p.pending_review)";

export type CreatorRequestRow = {
  id: number;
  created_at: string;
  user: { id: string; username: string; display_name: string; stories: number };
};

// Admin : demandes en attente, les plus anciennes d'abord ; comptes bannis exclus.
export async function findPendingCreatorRequests(): Promise<CreatorRequestRow[]> {
  const db = await getDb();
  const { rows } = await db.query<CreatorRequestRow>(
    `select r.id, r.created_at,
       json_build_object('id', u.id, 'username', u.username, 'display_name', u.display_name, 'stories', ${VISIBLE_STORIES}) as user
     from creator_request r join users u on u.id = r.user_id
     where r.status = 'pending' and u.banned_at is null
     order by r.created_at`,
  );
  return rows;
}

export type CreatorRow = { id: string; username: string; display_name: string; creator_since: string; stories: number };

export async function findCreators(): Promise<CreatorRow[]> {
  const db = await getDb();
  const { rows } = await db.query<CreatorRow>(
    `select u.id, u.username, u.display_name, u.creator_since, ${VISIBLE_STORIES} as stories
     from users u where u.creator_since is not null order by u.creator_since desc`,
  );
  return rows;
}

// Décision sur une demande en attente, dans une transaction : acceptée, le compte devient créateur. null : demande
// introuvable ou déjà traitée.
export async function decideCreatorRequest(requestId: number, adminId: string, approved: boolean): Promise<{ user_id: string } | null> {
  const client = await (await getDb()).connect();
  try {
    await client.query("begin");
    const { rows } = await client.query<{ user_id: string }>(
      `update creator_request set status = $2, decided_at = now(), decided_by = $3
       where id = $1 and status = 'pending' returning user_id`,
      [requestId, approved ? "approved" : "rejected", adminId],
    );
    if (rows.length === 0) {
      await client.query("rollback");
      return null;
    }
    if (approved) await client.query("update users set creator_since = coalesce(creator_since, now()) where id = $1", [rows[0].user_id]);
    await client.query("commit");
    return rows[0];
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

// Retrait par un admin : biographie et liens restent en base, mais ne sont plus montrés.
export async function revokeCreator(userId: string): Promise<boolean> {
  const db = await getDb();
  const { rowCount } = await db.query("update users set creator_since = null where id = $1 and creator_since is not null", [userId]);
  return rowCount === 1;
}
