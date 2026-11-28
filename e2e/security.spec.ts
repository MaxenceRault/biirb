import { expect, test } from "@playwright/test";
import { auth, createUser } from "./support";

test.describe("Durcissement du serveur", () => {
  test("en-têtes de sécurité sur les pages", async ({ request }) => {
    const headers = (await request.get("/")).headers();
    expect(headers["content-security-policy"]).toContain("default-src");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBeTruthy();
    expect(headers["referrer-policy"]).toBeTruthy();
    expect(headers["x-powered-by"]).toBeUndefined();
  });

  test("CORS : une autre origine n'est jamais autorisée", async ({ request }) => {
    const response = await request.get("/api/v1/posts", { headers: { Origin: "https://attaquant.example" } });
    expect(response.headers()["access-control-allow-origin"]).not.toBe("*");
    expect(response.headers()["access-control-allow-origin"]).not.toBe("https://attaquant.example");
  });

  test("injection SQL dans une recherche : traitée comme du texte", async ({ request }) => {
    const response = await request.get(`/api/v1/locations?q=${encodeURIComponent("'; drop table users; --")}`);
    expect(response.status()).toBeLessThan(500);
    expect((await request.get("/api/v1/posts")).status()).toBe(200);
  });

  test("erreurs génériques : jamais de détail technique", async ({ request }) => {
    const user = await createUser(request);
    const response = await request.patch("/api/v1/users/me", { headers: auth(user), data: "{pas du json" });
    const text = await response.text();
    expect(response.status()).toBe(400);
    expect(text).not.toMatch(/stack|at .*\.ts|SyntaxError|pg_|SELECT/i);
  });
});
