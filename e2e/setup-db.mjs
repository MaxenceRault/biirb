// Recrée la base de test (brb_e2e) et y applique toutes les migrations de db/migrations, dans l'ordre, comme en
// production ; l'app s'y connecte ensuite en brb_app (mêmes droits minimaux). Lancé avant l'app par Playwright.
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

const adminUrl = process.env.E2E_ADMIN_DATABASE_URL ?? "postgres://postgres@127.0.0.1:5433/postgres";
const DATABASE = "brb_e2e";
const MIGRATIONS = "db/migrations";

const server = new pg.Client({ connectionString: adminUrl });
await server.connect();
await server.query(`drop database if exists ${DATABASE} with (force)`);
// Rôles communs à toute l'instance : recréés par la première migration.
await server.query("drop role if exists brb_app");
await server.query("drop role if exists brb_admin");
await server.query(`create database ${DATABASE}`);
await server.end();

const url = new URL(adminUrl);
url.pathname = `/${DATABASE}`;
const db = new pg.Client({ connectionString: url.toString() });
await db.connect();
const files = fs.readdirSync(MIGRATIONS).filter((file) => file.endsWith(".sql")).sort();
for (const [index, file] of files.entries()) {
  try {
    await db.query("begin");
    await db.query(fs.readFileSync(path.join(MIGRATIONS, file), "utf8"));
    await db.query("commit");
    // Une migration qui oublie « reset role; » laisserait la session en brb_admin pour les suivantes.
    await db.query("reset role");
  } catch (error) {
    await db.query("rollback");
    console.error(`[${index + 1}/${files.length}] ÉCHEC ${file} : ${error.message}`);
    process.exit(1);
  }
}
// En production, brb_app est attribué au compte de service (IAM) ; ici, connexion directe sans mot de passe (local).
await db.query("alter role brb_app login");
await db.end();
console.log(`Base ${DATABASE} prête : ${files.length} migrations appliquées.`);
