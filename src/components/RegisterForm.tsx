"use client";

import { Link } from "@/i18n/navigation";
import { useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { FormError } from "@/components/ui/FormError";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { useProductTour } from "@/components/ProductTour";
import { authErrorCode, nextPathAfterLogin, postAuth, saveSession } from "@/client/session";

export function RegisterForm() {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const tour = useProductTour();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);

    if (form.get("password") !== form.get("confirmPassword")) {
      return setError(t("errors.PASSWORD_MISMATCH"));
    }

    setPending(true);
    setError(null);
    const result = await postAuth("/api/v1/auth/register", {
      name: form.get("name"),
      email: form.get("email"),
      password: form.get("password"),
      acceptTerms: form.get("acceptTerms") === "on",
      locale,
    });
    setPending(false);

    if ("error" in result) return setError(t(`errors.${authErrorCode(result.error)}`));
    saveSession(result.token, result.user, false);
    // Visite guidée (#91) avant la page où l'inscription menait.
    tour.start(nextPathAfterLogin("/explore"));
  }

  return (
    // method="post" : sans JS chargé, le mot de passe ne part jamais dans l'URL.
    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
      <Field id="register-name" label={t("fields.name")}>
        <Input
          id="register-name"
          name="name"
          type="text"
          autoComplete="name"
          placeholder={t("fields.namePlaceholder")}
          required
        />
      </Field>

      <Field id="register-email" label={t("fields.email")}>
        <Input
          id="register-email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder={t("fields.emailPlaceholder")}
          required
        />
      </Field>

      <Field id="register-password" label={t("fields.password")}>
        <PasswordInput
          id="register-password"
          name="password"
          autoComplete="new-password"
          placeholder={t("fields.passwordPlaceholder")}
          minLength={8}
          maxLength={72}
          required
          aria-describedby="register-password-rule"
        />
        <p id="register-password-rule" className="text-label-sm text-ink-soft">
          {t("fields.passwordRule")}
        </p>
      </Field>

      <Field id="register-confirm-password" label={t("fields.confirmPassword")}>
        <PasswordInput
          id="register-confirm-password"
          name="confirmPassword"
          autoComplete="new-password"
          placeholder={t("fields.passwordPlaceholder")}
          required
        />
      </Field>

      {/* Non pré-cochée : le consentement doit être un geste de l'utilisateur. Revérifiée par l'API. */}
      <Checkbox name="acceptTerms" required className="items-start">
        {t.rich("register.acceptTerms", {
          terms: (chunks) => (
            <Link href="/legal/terms" target="_blank" className="font-medium text-accent hover:underline">
              {chunks}
            </Link>
          ),
          privacy: (chunks) => (
            <Link href="/legal/privacy" target="_blank" className="font-medium text-accent hover:underline">
              {chunks}
            </Link>
          ),
        })}
      </Checkbox>

      <FormError>{error}</FormError>

      <Button type="submit" disabled={pending} className="mt-1 w-full">
        {t("register.submit")}
      </Button>
    </form>
  );
}
