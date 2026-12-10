import { randomBytes } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";

// Tests de bout en bout : l'app est construite et lancée comme en production (next build + next start), sur une base
// Postgres jetable (compose.e2e.yaml) ; Gemini, le bucket, les taux de change et la météo sont simulés (mode test,
// src/server/config.ts). Lancement : npm run test:e2e:db (une fois), puis npm run test:e2e.

const PORT = 3100;
const BASE_URL = `http://localhost:${PORT}`;

// Secrets jetables tirés à chaque lancement (jamais de valeur de secret dans le dépôt) ; partagés avec les tests
// (variables d'environnement héritées par les workers) pour signer un faux token ou un faux paiement.
process.env.E2E_JWT_SECRET ??= randomBytes(32).toString("hex");
process.env.E2E_JWT_REFRESH_SECRET ??= randomBytes(32).toString("hex");
process.env.E2E_BMC_WEBHOOK_SECRET ??= randomBytes(24).toString("hex");
process.env.E2E_DATABASE_URL ??= "postgres://brb_app@127.0.0.1:5433/brb_e2e";
process.env.E2E_ADMIN_DATABASE_URL ??= "postgres://postgres@127.0.0.1:5433/postgres";

// Limites hautes : tous les tests viennent de la même adresse IP. Le compteur par email du login reste au défaut
// (10) : il est testé.
const RATE_LIMITS = [
  "ADMIN", "COMMENT", "DATA_EXPORT", "FEED", "FORGOT_PASSWORD", "FORGOT_PASSWORD_EMAIL", "LOCATIONS", "LOGIN", "POST_CREATE", "POST_EDIT",
  "POST_REACT", "POST_VIEW", "PROFILE_UPDATE", "PROFILE_VIEW", "REFRESH", "REGISTER", "REPORT", "RESET_PASSWORD", "TICKET", "TRIP_AI",
  "TRIP_CHAT", "TRIP_EXPENSE", "TRIP_EXPORT", "TRIP_SHARE", "TRIP_TRAVEL", "TRIP_WEATHER",
];

const CAMPAIGN_TESTS = /campaign\.spec\.ts/;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  timeout: 60_000,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: BASE_URL,
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "ordinateur", use: { ...devices["Desktop Chrome"] }, testIgnore: CAMPAIGN_TESTS },
    // Parcours d'interface seulement (tag @mobile) : les tests d'API ne dépendent pas de l'écran.
    { name: "mobile", use: { ...devices["Pixel 7"] }, grep: /@mobile/, testIgnore: CAMPAIGN_TESTS },
    // Une campagne en cours crédite tous les comptes créés : seule, après les autres projets.
    { name: "campagnes", use: { ...devices["Desktop Chrome"] }, testMatch: CAMPAIGN_TESTS, dependencies: ["ordinateur", "mobile"] },
  ],
  webServer: {
    command: "node e2e/setup-db.mjs && npm run build && npx next start -p 3100",
    url: `${BASE_URL}/login`,
    timeout: 300_000,
    reuseExistingServer: false,
    stdout: "pipe",
    env: {
      E2E_DATABASE_URL: process.env.E2E_DATABASE_URL,
      E2E_ADMIN_DATABASE_URL: process.env.E2E_ADMIN_DATABASE_URL,
      JWT_SECRET: process.env.E2E_JWT_SECRET,
      JWT_REFRESH_SECRET: process.env.E2E_JWT_REFRESH_SECRET,
      APP_URL: BASE_URL,
      BCRYPT_SALT_ROUNDS: "10",
      BMC_WEBHOOK_SECRET: process.env.E2E_BMC_WEBHOOK_SECRET,
      BMC_PAGE_URL: "https://buymeacoffee.com/biirb-e2e",
      BMC_TRIP_PASS_URL: "https://buymeacoffee.com/biirb-e2e/e/1",
      BMC_TRIP_PASS_EXTRA_ID: "1",
      BMC_TRIP_PASS_PACK_URL: "https://buymeacoffee.com/biirb-e2e/e/2",
      BMC_TRIP_PASS_PACK_EXTRA_ID: "2",
      BMC_TRANSACTION_URL: "https://studio.buymeacoffee.com/biirb-e2e/transactions/{id}",
      ...Object.fromEntries(RATE_LIMITS.map((name) => [`RATE_LIMIT_${name}_MAX`, "10000"])),
      AI_DAILY_LIMIT_PER_USER: "1000",
    },
  },
});
