"use client";

import { Select } from "@/components/ui/Select";
import { useState, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { apiDownload, apiFetch, logout } from "@/client/session";
import { downloadFile } from "@/client/tripExport";
import { useSwitchLocale } from "@/client/hooks/useSwitchLocale";
import { DeleteAccountSection } from "@/components/DeleteAccountSection";
import { TravelProfileSection } from "@/components/TravelProfileForm";
import type { EditableProfile } from "@/components/ProfileEditForm";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Checkbox } from "@/components/ui/Checkbox";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { Field } from "@/components/ui/Field";
import { FormError } from "@/components/ui/FormError";
import { Icon } from "@/components/ui/Icon";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { LOCALES, type AppLocale } from "@/lib/locales";

type SettingKey = "is_private" | "show_saved" | "ai_inspiration";
const PASSWORD_ERRORS = ["INVALID_CREDENTIALS", "INVALID_INPUT", "TOO_MANY_REQUESTS"];

// Onglet « Paramètres » du profil (le sien seulement) : confidentialité, Biirbou, langue, profil voyageur, sécurité,
// mes données, suppression du compte. Le profil (nom, pseudo, photo…) reste dans « Modifier mon profil ».
export function ProfileSettings({ user, onUserChange }: { user: EditableProfile; onUserChange: (user: EditableProfile) => void }) {
  const t = useTranslations("Settings");
  const tp = useTranslations("Profile");
  const [pending, setPending] = useState<SettingKey | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Enregistré dès qu'on coche ou décoche : appliqué par le serveur au profil public.
  async function save(key: SettingKey, value: boolean) {
    setPending(key);
    setError(null);
    const result = await apiFetch<{ user: EditableProfile }>("/api/v1/users/me/settings", { method: "PATCH", body: { [key]: value } });
    setPending(null);
    if ("error" in result) return setError(t(result.error === "TOO_MANY_REQUESTS" ? "errors.TOO_MANY_REQUESTS" : "errors.save"));
    onUserChange(result.data.user);
  }

  const toggle = (key: SettingKey, label: string, hint: ReactNode) => (
    <div className="flex flex-col gap-1">
      <Checkbox checked={user[key]} disabled={pending !== null} onChange={(event) => void save(key, event.target.checked)} aria-describedby={`settings-${key}-hint`}>
        {label}
      </Checkbox>
      <p id={`settings-${key}-hint`} className="pl-6.5 text-body-sm text-ink-soft/70">
        {hint}
      </p>
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <SettingsCard title={tp("form.privacy")}>
        {toggle("is_private", tp("form.isPrivate"), tp("form.isPrivateHint"))}
        {toggle("show_saved", tp("form.showSaved"), tp("form.showSavedHint"))}
        <FormError>{error}</FormError>
      </SettingsCard>

      <SettingsCard title={t("biirbou")}>
        {toggle(
          "ai_inspiration",
          tp("form.aiInspiration"),
          tp.rich("form.aiInspirationHint", {
            link: (chunks) => (
              <Link href="/legal/privacy" className="text-accent hover:underline">
                {chunks}
              </Link>
            ),
          }),
        )}
      </SettingsCard>

      <LanguageCard />

      <TravelProfileSection />

      <SecurityCard />

      <SettingsCard title={t("data.title")}>
        <DataExport />
        <ul className="flex flex-col gap-1 text-body-sm">
          <li>
            <Link href="/passes" className="text-accent hover:underline">
              {t("data.passes")}
            </Link>
          </li>
          <li>
            <Link href="/support" className="text-accent hover:underline">
              {t("data.support")}
            </Link>
          </li>
        </ul>
      </SettingsCard>

      <DeleteAccountSection />
    </div>
  );
}

function SettingsCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="flex flex-col gap-4 p-4 sm:p-6">
      <h2 className="font-display text-headline-sm text-ink">{title}</h2>
      {children}
    </Card>
  );
}

// Langue de l'interface, gardée sur le compte : emails, notifications, exports et réponses de Biirbou.
function LanguageCard() {
  const t = useTranslations("Settings");
  const tn = useTranslations("Navbar");
  const { current, pending, choose } = useSwitchLocale();
  return (
    <SettingsCard title={t("language.title")}>
      <Field id="settings-language" label={t("language.label")}>
        <Select
          id="settings-language"
          value={current}
          disabled={pending}
          onChange={(event) => choose(event.target.value as AppLocale)}

        >
          {LOCALES.map((locale) => (
            <option key={locale} value={locale} lang={locale}>
              {tn(`languages.${locale}`)}
            </option>
          ))}
        </Select>
      </Field>
      <p className="text-body-sm text-ink-soft">{t("language.hint")}</p>
    </SettingsCard>
  );
}

// Mot de passe et sessions : chaque appareil devra se reconnecter, celui-ci compris.
function SecurityCard() {
  const t = useTranslations("Settings.security");
  const router = useRouter();
  const confirm = useConfirm();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // notice : message affiché sur la page de connexion (mot de passe changé, déconnecté partout).
  async function leave(notice: "password" | "signedOut") {
    await logout();
    router.replace(`/login?notice=${notice}`);
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    const result = await apiFetch("/api/v1/users/me/password", {
      method: "PUT",
      body: { currentPassword: form.get("currentPassword"), newPassword: form.get("newPassword") },
    });
    setPending(false);
    if ("error" in result) return setError(t(`errors.${PASSWORD_ERRORS.includes(result.error) ? result.error : "INTERNAL_ERROR"}`));
    await leave("password");
  }

  async function signOutEverywhere() {
    const confirmed = await confirm({
      title: t("everywhereConfirm.title"),
      message: t("everywhereConfirm.message"),
      confirmLabel: t("everywhereConfirm.action"),
      icon: "logout",
      // Toutes les sessions fermées : version rouge, « Retour » sélectionné d'office.
      danger: true,
    });
    if (!confirmed) return;
    setPending(true);
    setError(null);
    const result = await apiFetch("/api/v1/users/me/sessions", { method: "DELETE" });
    setPending(false);
    if ("error" in result) return setError(t("errors.INTERNAL_ERROR"));
    await leave("signedOut");
  }

  return (
    <SettingsCard title={t("title")}>
      <form onSubmit={changePassword} className="flex flex-col gap-3">
        <h3 className="font-display text-label-lg text-ink">{t("password")}</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="settings-current-password" label={t("current")}>
            <PasswordInput id="settings-current-password" name="currentPassword" autoComplete="current-password" maxLength={200} required />
          </Field>
          <Field id="settings-new-password" label={t("new")}>
            <PasswordInput id="settings-new-password" name="newPassword" autoComplete="new-password" minLength={8} maxLength={200} required />
          </Field>
        </div>
        <p className="text-body-sm text-ink-soft">{t("passwordHint")}</p>
        <Button type="submit" size="sm" disabled={pending} className="w-fit">
          {t("change")}
        </Button>
      </form>
      <div className="flex flex-col gap-2 border-t border-line pt-4">
        <h3 className="font-display text-label-lg text-ink">{t("everywhere")}</h3>
        <p className="text-body-sm text-ink-soft">{t("everywhereHint")}</p>
        {/* En rouge comme « Se déconnecter » du menu du compte (fond gris des boutons secondaires gardé). */}
        <Button variant="secondary" size="sm" disabled={pending} onClick={() => void signOutEverywhere()} className="w-fit gap-1.5 text-error!">
          <Icon name="logout" className="size-4" />
          {t("everywhereAction")}
        </Button>
      </div>
      <FormError>{error}</FormError>
    </SettingsCard>
  );
}

// « Télécharger mes données » : un fichier JSON (portabilité).
function DataExport() {
  const t = useTranslations("Settings.data");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    setPending(true);
    setError(null);
    const result = await apiDownload("/api/v1/users/me/export");
    setPending(false);
    if ("error" in result) return setError(t(result.error === "TOO_MANY_REQUESTS" ? "tooMany" : "error"));
    downloadFile(`biirb-${new Date().toISOString().slice(0, 10)}.json`, result.data, "application/json");
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-body-sm text-ink-soft">{t("hint")}</p>
      <Button variant="secondary" size="sm" disabled={pending} onClick={() => void download()} className="w-fit gap-1.5">
        <Icon name="download" className="size-4" />
        {t(pending ? "downloading" : "download")}
      </Button>
      <FormError>{error}</FormError>
    </div>
  );
}
