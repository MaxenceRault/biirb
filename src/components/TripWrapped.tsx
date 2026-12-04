"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useFormatter, useTranslations } from "next-intl";
import { useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { exportFileName } from "@/lib/fileName";
import { tripWrapped, type TripWrapped as Wrapped, type WrappedInput } from "@/lib/tripWrapped";

// Une couleur par diapo : fond pastel et chiffres dans la teinte forte (tokens cell-* de globals.css).
const TONES = ["sky", "mint", "sun", "lavender", "coral", "sand", "rose"] as const;
type Tone = (typeof TONES)[number];
const SLIDES = ["intro", "journey", "program", "pace", "hours", "table", "profile"] as const;
type Slide = (typeof SLIDES)[number];

// « Mon bilan » (onglet Après) : le voyage en chiffres, diapo par diapo, puis une image à partager générée dans le
// navigateur (rien n'est envoyé ni gardé). Jamais d'argent.
export function TripWrapped({ title, input }: { title: string; input: WrappedInput }) {
  const t = useTranslations("Planner.wrapped");
  const format = useFormatter();
  const reduceMotion = useReducedMotion();
  const stats = useMemo(() => tripWrapped(input), [input]);
  const [index, setIndex] = useState(0);
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState(false);
  const slide = SLIDES[index];
  const tone = TONES[index % TONES.length];
  const day = (value: string) => format.dateTime(new Date(`${value}T12:00:00`), { weekday: "long", day: "numeric", month: "long" });

  const go = (step: number) => setIndex((current) => Math.min(SLIDES.length - 1, Math.max(0, current + step)));

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowRight") go(1);
    if (event.key === "ArrowLeft") go(-1);
  }

  async function share() {
    setSharing(true);
    setShareError(false);
    const lines = summaryLines(stats, t, format.number);
    const blob = await drawSummary(title, t(`profiles.${stats.profile}.title`), lines, t("footer")).catch(() => null);
    setSharing(false);
    if (!blob) return setShareError(true);
    const file = new File([blob], `${exportFileName(title)}-bilan.png`, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      // Partage annulé par le voyageur : rien à signaler.
      await navigator.share({ files: [file], title }).catch(() => undefined);
      return;
    }
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <div
        role="group"
        aria-roledescription={t("carousel")}
        aria-label={t("slideLabel", { number: index + 1, total: SLIDES.length })}
        tabIndex={0}
        onKeyDown={onKeyDown}
        className={`relative flex aspect-4/5 w-full max-w-md flex-col overflow-hidden rounded-2xl p-6 shadow-sm focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none sm:p-8 ${TONE_CLASSES[tone].background}`}
      >
        <div className="flex gap-1.5" aria-hidden="true">
          {SLIDES.map((name, position) => (
            <span key={name} className={`h-1 flex-1 rounded-full ${position <= index ? TONE_CLASSES[tone].bar : "bg-ink/10"}`} />
          ))}
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={slide}
            initial={reduceMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -16 }}
            transition={{ duration: 0.25 }}
            aria-live="polite"
            className="flex flex-1 flex-col justify-center gap-5"
          >
            <SlideContent slide={slide} stats={stats} title={title} tone={tone} day={day} />
          </motion.div>
        </AnimatePresence>

        {/* Toucher la moitié gauche ou droite, comme une story ; boutons en dessous pour le clavier. */}
        <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => go(-1)} className="absolute inset-y-0 left-0 w-1/3" />
        <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => go(1)} className="absolute inset-y-0 right-0 w-2/3" />
      </div>

      <div className="flex w-full max-w-md items-center justify-between gap-3">
        <Button variant="secondary" size="sm" disabled={index === 0} onClick={() => go(-1)} className="gap-1.5">
          <Icon name="arrowBack" className="size-4" />
          {t("previous")}
        </Button>
        {index < SLIDES.length - 1 ? (
          <Button size="sm" onClick={() => go(1)} className="gap-1.5">
            {t("next")}
            <Icon name="arrowBack" className="size-4 rotate-180" />
          </Button>
        ) : (
          <Button size="sm" disabled={sharing} onClick={() => void share()} className="gap-1.5">
            <Icon name="share" className="size-4" />
            {sharing ? t("sharing") : t("share")}
          </Button>
        )}
      </div>
      {shareError && (
        <p role="alert" className="text-body-sm text-error">
          {t("shareError")}
        </p>
      )}
    </div>
  );
}

function SlideContent({ slide, stats, title, tone, day }: { slide: Slide; stats: Wrapped; title: string; tone: Tone; day: (value: string) => string }) {
  const t = useTranslations("Planner.wrapped");
  const format = useFormatter();
  const strong = TONE_CLASSES[tone].text;
  switch (slide) {
    case "intro":
      return (
        <>
          <p className="font-display text-label-lg text-ink-soft uppercase">{t("intro.kicker")}</p>
          <h3 className="font-display text-headline-xl-mobile text-ink md:text-headline-xl">{title}</h3>
          <p className="text-body-md text-ink-soft">{t("intro.text")}</p>
        </>
      );
    case "journey":
      return (
        <StatGrid
          heading={t("journey.title")}
          className={strong}
          stats={[
            [stats.days, t("journey.days", { count: stats.days })],
            [stats.cities, t("journey.cities", { count: stats.cities })],
            [stats.countries, t("journey.countries", { count: stats.countries })],
            [stats.kilometers, t("journey.kilometers", { count: stats.kilometers })],
          ]}
        />
      );
    case "program":
      return (
        <>
          <Heading>{t("program.title")}</Heading>
          <Big className={strong}>{stats.done}</Big>
          <p className="text-body-lg text-ink">{t("program.done", { done: stats.done, planned: stats.planned })}</p>
          <p className="text-body-md text-ink-soft">{t("program.details", { skipped: stats.skipped, added: stats.added })}</p>
        </>
      );
    case "pace":
      return (
        <>
          <Heading>{t("pace.title")}</Heading>
          <Big className={strong}>{format.number(stats.perDay)}</Big>
          <p className="text-body-lg text-ink">{t("pace.perDay")}</p>
          {stats.busiestDay && (
            <p className="text-body-md text-ink-soft">{t("pace.busiest", { day: day(stats.busiestDay.day), count: stats.busiestDay.count })}</p>
          )}
        </>
      );
    case "hours":
      return (
        <>
          <Heading>{t("hours.title")}</Heading>
          {stats.earliest ? (
            <Moment label={t("hours.earliest")} time={stats.earliest.time} title={stats.earliest.title} day={day(stats.earliest.day)} className={strong} />
          ) : (
            <p className="text-body-md text-ink-soft">{t("hours.none")}</p>
          )}
          {stats.latest && <Moment label={t("hours.latest")} time={stats.latest.time} title={stats.latest.title} day={day(stats.latest.day)} className={strong} />}
        </>
      );
    case "table":
      return (
        <>
          <Heading>{t("table.title")}</Heading>
          <Big className={strong}>{stats.meals}</Big>
          <p className="text-body-lg text-ink">{t("table.meals", { count: stats.meals })}</p>
          <p className="text-body-md text-ink-soft">{t("table.share", { share: stats.foodShare })}</p>
        </>
      );
    case "profile":
      return (
        <>
          <p className="font-display text-label-lg text-ink-soft uppercase">{t("profileKicker")}</p>
          <h3 className={`font-display text-headline-xl-mobile md:text-headline-xl ${strong}`}>{t(`profiles.${stats.profile}.title`)}</h3>
          <p className="text-body-lg text-ink">{t(`profiles.${stats.profile}.text`)}</p>
          {stats.trait && (
            <p className="flex items-center gap-2 text-body-md text-ink-soft">
              <Icon name={stats.trait === "earlyBird" ? "sun" : "bedtime"} className="size-5" />
              {t(`traits.${stats.trait}`)}
            </p>
          )}
        </>
      );
  }
}

function Heading({ children }: { children: ReactNode }) {
  return <h3 className="font-display text-label-lg text-ink-soft uppercase">{children}</h3>;
}

function Big({ children, className }: { children: ReactNode; className: string }) {
  return <p className={`font-display text-[4.5rem] leading-none font-bold ${className}`}>{children}</p>;
}

function StatGrid({ heading, stats, className }: { heading: string; stats: [number, string][]; className: string }) {
  const format = useFormatter();
  return (
    <>
      <Heading>{heading}</Heading>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-6">
        {stats.map(([value, label]) => (
          <div key={label} className="flex flex-col gap-1">
            <dt className="order-2 text-body-md text-ink">{label}</dt>
            <dd className={`order-1 font-display text-headline-xl-mobile md:text-headline-xl ${className}`}>{format.number(value)}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function Moment({ label, time, title, day, className }: { label: string; time: string; title: string; day: string; className: string }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="text-body-md text-ink-soft">{label}</p>
      <p className={`font-display text-headline-xl-mobile md:text-headline-xl ${className}`}>{time}</p>
      <p className="text-body-md text-ink">
        {title} · {day}
      </p>
    </div>
  );
}

const TONE_CLASSES: Record<Tone, { background: string; text: string; bar: string }> = {
  sky: { background: "bg-cell-sky", text: "text-cell-sky-strong", bar: "bg-cell-sky-strong" },
  mint: { background: "bg-cell-mint", text: "text-cell-mint-strong", bar: "bg-cell-mint-strong" },
  sun: { background: "bg-cell-sun", text: "text-cell-sun-strong", bar: "bg-cell-sun-strong" },
  lavender: { background: "bg-cell-lavender", text: "text-cell-lavender-strong", bar: "bg-cell-lavender-strong" },
  coral: { background: "bg-cell-coral", text: "text-cell-coral-strong", bar: "bg-cell-coral-strong" },
  sand: { background: "bg-cell-sand", text: "text-cell-sand-strong", bar: "bg-cell-sand-strong" },
  rose: { background: "bg-cell-rose", text: "text-cell-rose-strong", bar: "bg-cell-rose-strong" },
};

type Translate = ReturnType<typeof useTranslations<"Planner.wrapped">>;

function summaryLines(stats: Wrapped, t: Translate, number: (value: number) => string): [string, string][] {
  return [
    [number(stats.days), t("journey.days", { count: stats.days })],
    [number(stats.cities), t("journey.cities", { count: stats.cities })],
    [number(stats.kilometers), t("journey.kilometers", { count: stats.kilometers })],
    [number(stats.done), t("summary.done", { count: stats.done })],
  ];
}

// Image 1080 × 1350 (format des publications) dessinée dans un canvas : couleurs et polices du site, rien d'envoyé.
async function drawSummary(title: string, profile: string, lines: [string, string][], footer: string): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  const css = getComputedStyle(document.documentElement);
  const color = (name: string) => css.getPropertyValue(`--color-${name}`).trim();
  const display = getComputedStyle(document.querySelector(".font-display") ?? document.body).fontFamily;
  const body = getComputedStyle(document.body).fontFamily;
  await document.fonts.ready;

  context.fillStyle = color("cell-sky");
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = color("ink");
  context.font = `700 76px ${display}`;
  wrapText(context, title, 90, 200, 900, 90, 2);
  context.fillStyle = color("cell-sky-strong");
  context.font = `700 56px ${display}`;
  context.fillText(profile, 90, 420);

  lines.forEach(([value, label], position) => {
    const x = 90 + (position % 2) * 470;
    const y = 640 + Math.floor(position / 2) * 260;
    context.fillStyle = color("cell-sky-strong");
    context.font = `700 110px ${display}`;
    context.fillText(value, x, y);
    context.fillStyle = color("ink");
    context.font = `400 40px ${body}`;
    context.fillText(label, x, y + 64);
  });

  context.fillStyle = color("ink-soft");
  context.font = `600 36px ${display}`;
  context.fillText(footer, 90, 1260);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("blob"))), "image/png"));
}

function wrapText(context: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number, maxLines: number) {
  const words = text.split(/\s+/);
  let line = "";
  let row = 0;
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (context.measureText(candidate).width > maxWidth && line) {
      context.fillText(row === maxLines - 1 ? `${line}…` : line, x, y + row * lineHeight);
      if (row === maxLines - 1) return;
      row++;
      line = word;
    } else line = candidate;
  }
  context.fillText(line, x, y + row * lineHeight);
}

