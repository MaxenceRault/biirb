import "server-only";
import { getDb } from "@/server/infra/db";

// Un message bloqué par un filtre sans IA, compté par jour (Paris) et par motif : jamais le texte du message.
export async function recordAiFilterBlock(filter: string) {
  const db = await getDb();
  await db.query(
    `insert into ai_filter_block (day, filter, count) values ((now() at time zone 'Europe/Paris')::date, $1, 1)
     on conflict (day, filter) do update set count = ai_filter_block.count + 1`,
    [filter],
  );
}

// Messages bloqués par motif sur les `days` derniers jours, le plus fréquent d'abord.
export async function findAiFilterBlocks(days: number): Promise<{ filter: string; count: number }[]> {
  const db = await getDb();
  const { rows } = await db.query<{ filter: string; count: number }>(
    `select filter, sum(count)::int as count from ai_filter_block
     where day > (now() at time zone 'Europe/Paris')::date - $1::int
     group by filter order by count desc, filter`,
    [days],
  );
  return rows;
}
