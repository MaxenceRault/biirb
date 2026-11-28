"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";

type DateRangePickerProps = {
  startName: string;
  endName: string;
  disablePast?: boolean;
  maxDays?: number;
  id?: string;
  className?: string;
  // Valeurs de départ (voyage importé d'un document) ; à changer, remonter le composant (key).
  initialStart?: string | null;
  initialEnd?: string | null;
};

// Dates « AAAA-MM-JJ » calculées en UTC : aucun décalage de fuseau.
function toDay(date: Date) {
  return date.toISOString().slice(0, 10);
}

function addDays(day: string, days: number) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return toDay(date);
}

function daysBetween(start: string, end: string) {
  return Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000);
}

function todayDay() {
  const now = new Date();
  return toDay(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

function monthStart(year: number, month: number, offset = 0) {
  return new Date(Date.UTC(year, month + offset, 1));
}

// Saisie au clavier : « 05/11/2026 » ⇄ « 2026-11-05 ».
function toTyped(day: string | null) {
  return day ? `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}` : "";
}

// Chiffres seulement, barres ajoutées au fil de la frappe (JJ/MM/AAAA).
function maskTyped(text: string) {
  const digits = text.replace(/\D/g, "").slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join("/");
}

// null : date incomplète ou inexistante (ex. 31/02).
function parseTyped(text: string) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!match) return null;
  const [, day, month, year] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const valid = year >= 1900 && year <= 2100 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return valid ? toDay(date) : null;
}

// Semaines commençant le lundi.
function monthCells(month: Date) {
  const year = month.getUTCFullYear();
  const index = month.getUTCMonth();
  const leading = (month.getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(year, index + 1, 0)).getUTCDate();
  return [
    ...Array.from({ length: leading }, () => null),
    ...Array.from({ length: count }, (_, day) => toDay(new Date(Date.UTC(year, index, day + 1)))),
  ];
}

export function DateRangePicker({
  startName,
  endName,
  disablePast = false,
  maxDays,
  id,
  className = "",
  initialStart = null,
  initialEnd = null,
}: DateRangePickerProps) {
  const t = useTranslations("DateRangePicker");
  const format = useFormatter();
  const popoverId = useId();
  const root = useRef<HTMLDivElement>(null);
  const validity = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState<string | null>(initialStart);
  const [end, setEnd] = useState<string | null>(initialStart ? initialEnd : null);
  const [hovered, setHovered] = useState<string | null>(null);
  // Calculés à l'ouverture, côté navigateur (pas au pré-rendu serveur).
  const [view, setView] = useState<Date | null>(null);
  const [today, setToday] = useState<string | null>(null);
  // Champs à taper (en plus du calendrier) et erreur de saisie.
  const [typed, setTyped] = useState({ start: toTyped(initialStart), end: initialStart ? toTyped(initialEnd) : "" });
  const [typedError, setTypedError] = useState<string | null>(null);

  const minDay = disablePast ? today : null;
  const maxDay = start && !end && maxDays ? addDays(start, maxDays - 1) : null;
  const complete = Boolean(start && end);

  // Période incomplète : le navigateur bloque l'envoi du formulaire.
  useEffect(() => {
    validity.current?.setCustomValidity(complete ? "" : t("required"));
  }, [complete, t]);

  useEffect(() => {
    if (!open) return;
    function handlePointer(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", handlePointer);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  function toggle() {
    if (!open) {
      const now = todayDay();
      setToday(now);
      const focus = start ?? now;
      setView(monthStart(Number(focus.slice(0, 4)), Number(focus.slice(5, 7)) - 1));
    }
    setOpen((value) => !value);
  }

  function isDisabled(day: string) {
    return Boolean((minDay && day < minDay) || (maxDay && day > maxDay));
  }

  function select(day: string) {
    if (isDisabled(day)) return;
    setTypedError(null);
    if (!start || end || day < start) {
      setStart(day);
      setEnd(null);
      setTyped({ start: toTyped(day), end: "" });
      return;
    }
    setEnd(day);
    setTyped({ start: toTyped(start), end: toTyped(day) });
    setOpen(false);
  }

  function clear() {
    setStart(null);
    setEnd(null);
    setTyped({ start: "", end: "" });
    setTypedError(null);
  }

  // Même règles qu'au clic : date réelle, pas dans le passé si interdit, retour après le départ, durée maximale.
  function type(field: "start" | "end", text: string) {
    const value = maskTyped(text);
    setTyped((current) => ({ ...current, [field]: value }));
    setTypedError(null);
    if (value.length < 10) return;

    const day = parseTyped(value);
    if (!day) return setTypedError(t("typedInvalid"));
    const now = today ?? todayDay();
    if (disablePast && day < now) return setTypedError(t("typedPast"));

    if (field === "start") {
      setStart(day);
      // Retour déjà saisi mais devenu incohérent : effacé plutôt que gardé faux.
      const keepEnd = end && end >= day && (!maxDays || daysBetween(day, end) < maxDays);
      if (!keepEnd) {
        setEnd(null);
        setTyped({ start: value, end: "" });
      }
    } else {
      if (!start) return setTypedError(t("typedStartFirst"));
      if (day < start) return setTypedError(t("typedBeforeStart"));
      if (maxDays && daysBetween(start, day) >= maxDays) {
        return setTypedError(t("tooLong", { max: maxDays, last: shortDate(addDays(start, maxDays - 1)) }));
      }
      setEnd(day);
    }
    setView(monthStart(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1));
  }

  const previewEnd = end ?? (start && hovered && hovered >= start && !isDisabled(hovered) ? hovered : null);
  const tooFar = Boolean(maxDay && hovered && hovered > maxDay);
  const selectedDays = start && end ? daysBetween(start, end) + 1 : null;

  const shortDate = (day: string) =>
    format.dateTime(new Date(`${day}T12:00:00`), { weekday: "short", day: "numeric", month: "short" });

  const months = view ? [view, monthStart(view.getUTCFullYear(), view.getUTCMonth(), 1)] : [];
  const canGoBack = Boolean(view && (!minDay || toDay(view) > minDay.slice(0, 8) + "01"));

  function moveView(offset: number) {
    if (view) setView(monthStart(view.getUTCFullYear(), view.getUTCMonth(), offset));
  }

  return (
    <div ref={root} className={`relative ${className}`}>
      <button
        id={id}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={popoverId}
        className="flex w-full min-w-0 items-center gap-1 text-left text-body-md font-medium text-ink focus:outline-none"
      >
        <span className={start ? "truncate" : "truncate text-ink-soft/50"}>{start ? shortDate(start) : t("start")}</span>
        <span aria-hidden="true" className="text-ink-soft">
          →
        </span>
        <span className={end ? "truncate" : "truncate text-ink-soft/50"}>{end ? shortDate(end) : t("end")}</span>
      </button>

      <input
        ref={validity}
        tabIndex={-1}
        aria-hidden="true"
        value={complete ? `${start}/${end}` : ""}
        onChange={() => {}}
        required
        className="pointer-events-none absolute inset-0 opacity-0"
      />
      {start && <input type="hidden" name={startName} value={start} />}
      {end && <input type="hidden" name={endName} value={end} />}

      {open && view && (
        <div
          id={popoverId}
          role="dialog"
          aria-label={t("dialog")}
          className="absolute top-full left-0 z-50 mt-3 w-[min(92vw,640px)] rounded-lg border border-line bg-surface p-4 shadow-lg"
        >
          <div className="mb-3 grid grid-cols-2 gap-3">
            {(["start", "end"] as const).map((field) => (
              <label key={field} className="flex flex-col gap-1">
                <span className="font-display text-label-sm text-ink-soft">{t(field)}</span>
                <Input
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder={t("typedPlaceholder")}
                  value={typed[field]}
                  onChange={(event) => type(field, event.currentTarget.value)}
                  maxLength={10}
                  aria-invalid={typedError !== null}
                  aria-describedby={typedError ? `${popoverId}-error` : undefined}
                  className="tabular-nums"
                />
              </label>
            ))}
            {typedError && (
              <p id={`${popoverId}-error`} role="alert" className="col-span-2 text-body-sm text-error">
                {typedError}
              </p>
            )}
          </div>

          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => moveView(-1)}
              disabled={!canGoBack}
              aria-label={t("previous")}
              className="rounded-lg p-1.5 text-ink-soft transition hover:bg-surface-muted hover:text-ink disabled:invisible"
            >
              <Icon name="chevronDown" className="size-5 rotate-90" />
            </button>
            <button
              type="button"
              onClick={() => moveView(1)}
              aria-label={t("next")}
              className="rounded-lg p-1.5 text-ink-soft transition hover:bg-surface-muted hover:text-ink"
            >
              <Icon name="chevronDown" className="size-5 -rotate-90" />
            </button>
          </div>

          <div className="grid gap-6 md:grid-cols-2" onPointerLeave={() => setHovered(null)}>
            {months.map((month, index) => (
              <MonthGrid
                key={toDay(month)}
                month={month}
                className={index === 1 ? "hidden md:block" : ""}
                start={start}
                end={previewEnd}
                today={today}
                isDisabled={isDisabled}
                onSelect={select}
                onHover={setHovered}
              />
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
            <p
              role={tooFar ? "alert" : "status"}
              className={`text-body-sm ${tooFar ? "text-error" : "text-ink-soft"}`}
            >
              {tooFar && maxDays && maxDay
                ? t("tooLong", { max: maxDays, last: shortDate(maxDay) })
                : selectedDays
                  ? t("selected", { count: selectedDays })
                  : start
                    ? maxDays && maxDay
                      ? t("pickEndMax", { max: maxDays, last: shortDate(maxDay) })
                      : t("pickEnd")
                    : t("pickStart")}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={clear}
                className="rounded-lg px-3 py-1.5 font-display text-label-md text-ink-soft transition hover:bg-surface-muted hover:text-ink"
              >
                {t("clear")}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg bg-ink px-3 py-1.5 font-display text-label-md text-surface transition hover:opacity-90"
              >
                {t("done")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MonthGrid({
  month,
  className,
  start,
  end,
  today,
  isDisabled,
  onSelect,
  onHover,
}: {
  month: Date;
  className: string;
  start: string | null;
  end: string | null;
  today: string | null;
  isDisabled: (day: string) => boolean;
  onSelect: (day: string) => void;
  onHover: (day: string | null) => void;
}) {
  const format = useFormatter();
  // Lundi 5 janvier 1970 : sert à générer les libellés des jours.
  const weekdays = Array.from({ length: 7 }, (_, index) =>
    format.dateTime(new Date(Date.UTC(1970, 0, 5 + index, 12)), { weekday: "narrow" }),
  );

  return (
    <div className={className}>
      <p className="mb-2 text-center font-display text-label-lg text-ink capitalize">
        {format.dateTime(new Date(month.getTime() + 12 * 3_600_000), { month: "long", year: "numeric" })}
      </p>
      <div className="grid grid-cols-7 text-center">
        {weekdays.map((weekday, index) => (
          <span key={index} aria-hidden="true" className="py-1 text-label-sm text-ink-soft">
            {weekday}
          </span>
        ))}
        {monthCells(month).map((day, index) => {
          if (!day) return <span key={`empty-${index}`} />;

          const disabled = isDisabled(day);
          const isStart = day === start;
          const isEnd = day === end;
          const inRange = Boolean(start && end && day > start && day < end);
          const edge = isStart || isEnd;

          return (
            <div
              key={day}
              className={`py-0.5 ${inRange ? "bg-surface-muted" : ""} ${
                isStart && end && end !== start ? "rounded-l-full bg-surface-muted" : ""
              } ${isEnd && start && end !== start ? "rounded-r-full bg-surface-muted" : ""}`}
            >
              <button
                type="button"
                // aria-disabled plutôt que disabled : le survol explique pourquoi le jour est grisé.
                aria-disabled={disabled}
                onClick={() => onSelect(day)}
                onPointerEnter={() => onHover(day)}
                aria-pressed={edge}
                aria-label={format.dateTime(new Date(`${day}T12:00:00`), { dateStyle: "full" })}
                className={`mx-auto flex size-9 items-center justify-center rounded-full text-body-sm transition focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none ${
                  edge
                    ? "bg-ink font-semibold text-surface"
                    : disabled
                      ? "cursor-not-allowed text-ink-soft/30 line-through"
                      : "text-ink hover:bg-line/60"
                } ${day === today && !edge ? "font-semibold underline underline-offset-4" : ""}`}
              >
                {Number(day.slice(8))}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
