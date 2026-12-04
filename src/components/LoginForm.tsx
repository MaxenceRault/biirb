"use client";

import { Link, useRouter } from "@/i18n/navigation";
import { useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { FormError } from "@/components/ui/FormError";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { useProductTour } from "@/components/ProductTour";
import { apiFetch, authErrorCode, nextPathAfterLogin, postAuth, saveSession } from "@/client/session";

export function LoginForm() {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const router = useRouter();
  const tour = useProductTour();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const remember = form.get("remember") === "on";

    setPending(true);
    setError(null);
    const result = await postAuth("/api/v1/auth/login", {
      email: form.get("email"),
      password: form.get("password"),
      remember,
    });
    setPending(false);

    if ("error" in result) return setError(t(`errors.${authErrorCode(result.error)}`));
    saveSession(result.token, result.user, remember);
    // Langue de la page gardée sur le compte (emails, exports, Biirbou), sans attendre.
    void apiFetch("/api/v1/users/me/locale", { method: "PUT", body: { locale } });
    // Visite guidée ni faite ni passée (#91) : proposée avant la page demandée, qui suit.
    const onboarding = await apiFetch<{ done: boolean }>("/api/v1/users/me/onboarding");
    const next = nextPathAfterLogin();
    if ("data" in onboarding && !onboarding.data.done) return tour.start(next);
    router.push(next);
  }

  return (
    // method="post" : sans JS chargé, le mot de passe ne part jamais dans l'URL.
    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
      <Field id="login-email" label={t("fields.email")}>
        <Input
          id="login-email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder={t("fields.emailPlaceholder")}
          required
        />
      </Field>

      <Field
        id="login-password"
        label={t("fields.password")}
        aside={
          <Link
            href="/login?view=forgot"
            className="font-display text-label-md text-ink-soft transition hover:text-ink"
          >
            {t("login.forgot")}
          </Link>
        }
      >
        <PasswordInput
          id="login-password"
          name="password"
          autoComplete="current-password"
          placeholder={t("fields.passwordPlaceholder")}
          required
        />
      </Field>

      <Checkbox name="remember" className="pt-1">
        {t("login.remember")}
      </Checkbox>

      <FormError>{error}</FormError>

      <Button type="submit" disabled={pending} className="mt-1 w-full">
        {t("login.submit")}
      </Button>
    </form>
  );
}
