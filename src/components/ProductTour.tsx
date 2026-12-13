"use client";

import { IconButton } from "@/components/ui/IconButton";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { apiFetch } from "@/client/session";
import { Button } from "@/components/ui/Button";
import { Biirbou } from "@/components/ui/Biirbou";
import { Icon } from "@/components/ui/Icon";

// Visite guidée (#91) : la page s'assombrit, l'élément expliqué reste éclairé, Biirbou commente dans une bulle ;
// « Suivant » avance et change de page quand il le faut. Éléments repérés par leur attribut data-tour (le premier
// visible : barre de recherche desktop, sinon le menu mobile qui la contient). Élément introuvable (page vide) : bulle
// au centre. interactive : l'élément éclairé reste utilisable (démo du programme, des vues et de Biirbou), le reste
// de la page est bloqué.
// Gardée en mémoire seulement (provider du layout, conservé d'une page à l'autre) : rien dans le stockage du navigateur.
const STEPS = [
  { key: "welcome", path: "/explore", target: null },
  { key: "search", path: "/explore", target: "search", fallback: "nav-menu" },
  { key: "feed", path: "/explore", target: "feed" },
  // ?new=1 : carte « Nouveau voyage » ouverte (formulaire et import visibles), même pour qui a déjà des voyages.
  { key: "create", path: "/planner", href: "/planner?new=1", target: "planner-create" },
  { key: "plan", path: "/planner/demo", target: "demo-plan", interactive: true },
  { key: "views", path: "/planner/demo", target: "demo-views", interactive: true },
  { key: "copilot", path: "/planner/demo", target: "demo-copilot", interactive: true },
  { key: "bell", path: "/planner/demo", target: "nav-bell" },
  { key: "tutorial", path: "/planner/demo", target: "nav-tutorial" },
  { key: "done", path: "/planner/demo", target: null },
] as const;

// Attente maximale de l'élément après un changement de page (données chargées par la page).
const TARGET_WAIT_MS = 4000;
const PADDING = 8;
const BUBBLE_WIDTH = 360;
// Hauteur réservée à la bulle pour choisir dessous / dessus de l'élément.
const BUBBLE_ROOM = 240;

type Rect = { top: number; left: number; width: number; height: number };
type TourContext = { start: (returnTo: string) => void; active: boolean };

const Context = createContext<TourContext>({ start: () => {}, active: false });

export function useProductTour() {
  return useContext(Context);
}

export function ProductTourProvider({ children }: { children: ReactNode }) {
  const [step, setStep] = useState<number | null>(null);
  const [returnTo, setReturnTo] = useState("/explore");
  const start = useCallback((from: string) => {
    setReturnTo(from);
    setStep(0);
  }, []);
  const value = useMemo(() => ({ start, active: step !== null }), [start, step]);

  return (
    <Context.Provider value={value}>
      {children}
      {step !== null && <TourOverlay step={step} setStep={setStep} returnTo={returnTo} />}
    </Context.Provider>
  );
}

function TourOverlay({ step, setStep, returnTo }: { step: number; setStep: (step: number | null) => void; returnTo: string }) {
  const t = useTranslations("Tour");
  const router = useRouter();
  const pathname = usePathname();
  const reduce = useReducedMotion() ?? false;
  const current = STEPS[step];
  const [target, setTarget] = useState<{ step: number; element: HTMLElement | null } | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const bubble = useRef<HTMLDivElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const onPage = pathname === current.path;
  const found = target?.step === step ? target : null;

  // Page de l'étape : on y va (navigation du site, le provider reste monté).
  useEffect(() => {
    if (!onPage) router.push("href" in current ? current.href : current.path);
  }, [onPage, current, router]);

  // Élément de l'étape : cherché jusqu'à ce qu'il apparaisse (données de la page), puis amené au milieu de l'écran.
  useEffect(() => {
    if (!onPage) return;
    const started = Date.now();
    let timer: ReturnType<typeof setTimeout>;
    const fallback = "fallback" in current ? current.fallback : null;
    const look = () => {
      const element = current.target ? (visibleTarget(current.target) ?? (fallback && visibleTarget(fallback))) : null;
      // Présent mais caché par la mise en page (petit écran) : inutile d'attendre qu'il apparaisse.
      const hidden = current.target !== null && !element && document.querySelector(`[data-tour="${current.target}"]`) !== null;
      if (element || hidden || !current.target || Date.now() - started > TARGET_WAIT_MS) {
        element?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
        setTarget({ step, element });
        return;
      }
      timer = setTimeout(look, 100);
    };
    timer = setTimeout(look, 0);
    return () => clearTimeout(timer);
  }, [onPage, current, step, reduce]);

  // Position de l'élément suivie pendant le défilement, le redimensionnement et les changements de la page.
  useEffect(() => {
    const element = found?.element ?? null;
    const measure = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
      setRect(element ? toRect(element.getBoundingClientRect()) : null);
    };
    const frame = requestAnimationFrame(measure);
    const observer = element ? new ResizeObserver(measure) : null;
    if (element) observer?.observe(element);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [found]);

  useEffect(() => {
    if (found) nextButton.current?.focus();
  }, [found]);

  const end = useCallback(
    (destination: string | null) => {
      setStep(null);
      // Visite vue ou passée : plus proposée d'office (jamais bloquant pour la suite).
      void apiFetch("/api/v1/users/me/onboarding", { method: "POST" });
      if (destination) router.push(destination);
    },
    [router, setStep],
  );

  const go = useCallback(
    (offset: number) => {
      const next = step + offset;
      if (next >= STEPS.length) return end(returnTo);
      if (next >= 0) setStep(next);
    },
    [step, end, returnTo, setStep],
  );

  // Clavier : Échap quitte, flèches pour avancer / reculer, Tab reste dans la bulle.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") return end(null);
      if (event.key === "ArrowRight") return go(1);
      if (event.key === "ArrowLeft") return go(-1);
      if (event.key !== "Tab" || !bubble.current) return;
      const focusable = [...bubble.current.querySelectorAll<HTMLElement>("button, a[href]")];
      if (focusable.length === 0) return;
      const [first, last] = [focusable[0], focusable[focusable.length - 1]];
      if (!bubble.current.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [end, go]);

  const hole = rect && viewport.width > 0 ? clip(rect, viewport) : null;
  const place = found ? bubblePlacement(hole, viewport) : null;
  const last = current.key === "done";
  const transition = { duration: reduce ? 0 : 0.3, ease: "easeOut" } as const;

  return (
    // Conteneur transparent aux clics : seuls les bloqueurs et la bulle les reçoivent (trou utilisable si interactive).
    <div className="pointer-events-none fixed inset-0 z-70">
      {/* Bloque les clics sur la page pendant la visite ; étape interactive : tout sauf l'élément éclairé. */}
      {hole && "interactive" in current ? (
        <>
          <div aria-hidden="true" className="pointer-events-auto absolute inset-x-0 top-0" style={{ height: Math.max(0, hole.top) }} />
          <div aria-hidden="true" className="pointer-events-auto absolute inset-x-0 bottom-0" style={{ top: hole.top + hole.height }} />
          <div aria-hidden="true" className="pointer-events-auto absolute left-0" style={{ top: hole.top, height: hole.height, width: Math.max(0, hole.left) }} />
          <div aria-hidden="true" className="pointer-events-auto absolute right-0" style={{ top: hole.top, height: hole.height, left: hole.left + hole.width }} />
        </>
      ) : (
        <div aria-hidden="true" className="pointer-events-auto absolute inset-0" />
      )}
      {hole ? (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-xl shadow-scrim ring-2 ring-accent/70"
          initial={false}
          animate={{ top: hole.top, left: hole.left, width: hole.width, height: hole.height }}
          transition={transition}
        />
      ) : (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-ink/65" />
      )}

      {/* Une seule bulle à la fois (clé = étape) : elle apparaît, sans animation de sortie. */}
      {found && place && (
          <motion.div
            key={step}
            ref={bubble}
            role="dialog"
            aria-modal="true"
            aria-labelledby="tour-title"
            aria-describedby="tour-text"
            initial={reduce ? false : { opacity: 0, y: place.from }}
            animate={{ opacity: 1, y: 0 }}
            transition={transition}
            style={place.style}
            className="pointer-events-auto absolute flex flex-col gap-3 rounded-xl bg-surface p-5 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <Biirbou mood={last ? "happy" : "idle"} bounce={step} className="size-12 shrink-0" />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="font-display text-label-sm text-ink-soft uppercase">{t("counter", { current: step + 1, total: STEPS.length })}</p>
                <h2 id="tour-title" className="font-display text-headline-sm text-ink">
                  {t(`steps.${current.key}.title`)}
                </h2>
              </div>
              <IconButton icon="close" label={t("close")} className="-mt-1 -mr-1" onClick={() => end(null)} />
            </div>
            <p id="tour-text" className="text-body-md text-ink-soft">
              {t(`steps.${current.key}.text`)}
            </p>
            <Dots current={step} total={STEPS.length} />
            {last ? (
              <div className="flex flex-col gap-2 sm:flex-row-reverse">
                <Button
                  ref={nextButton}
                  size="sm"
                  onClick={() => end(`/welcome?${new URLSearchParams({ next: returnTo })}`)}
                  className="gap-1.5"
                >
                  <Icon name="sparkles" className="size-4" />
                  {t("personalize")}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => end(returnTo)}>
                  {t("finish")}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => go(-1)} className="sm:mr-auto">
                  {t("previous")}
                </Button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => end(null)}
                  className="rounded-lg px-1 py-1 font-display text-label-md text-ink-soft transition hover:text-ink focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none"
                >
                  {t("skip")}
                </button>
                <div className="flex gap-2">
                  {step > 0 && (
                    <Button size="sm" variant="secondary" onClick={() => go(-1)}>
                      {t("previous")}
                    </Button>
                  )}
                  <Button ref={nextButton} size="sm" onClick={() => go(1)} className="gap-1.5">
                    {t("next")}
                    <Icon name="arrowBack" className="size-4 rotate-180" />
                  </Button>
                </div>
              </div>
            )}
          </motion.div>
        )}
    </div>
  );
}

function Dots({ current, total }: { current: number; total: number }) {
  return (
    <div aria-hidden="true" className="flex gap-1">
      {Array.from({ length: total }, (_, index) => (
        <span
          key={index}
          className={`h-1.5 rounded-full transition-all duration-300 motion-reduce:transition-none ${index === current ? "w-5 bg-accent" : index < current ? "w-1.5 bg-accent/40" : "w-1.5 bg-surface-muted"}`}
        />
      ))}
    </div>
  );
}

function visibleTarget(name: string): HTMLElement | null {
  for (const element of document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)) {
    const box = element.getBoundingClientRect();
    if (box.width > 0 && box.height > 0) return element;
  }
  return null;
}

function toRect(box: DOMRect): Rect {
  return { top: box.top - PADDING, left: box.left - PADDING, width: box.width + PADDING * 2, height: box.height + PADDING * 2 };
}

// Élément plus grand que l'écran (fil des récits, programme) : seule sa partie visible est éclairée.
function clip(rect: Rect, viewport: { width: number; height: number }): Rect | null {
  const top = Math.max(rect.top, 4);
  const left = Math.max(rect.left, 4);
  const bottom = Math.min(rect.top + rect.height, viewport.height - 4);
  const right = Math.min(rect.left + rect.width, viewport.width - 4);
  return bottom > top && right > left ? { top, left, width: right - left, height: bottom - top } : null;
}

// Bulle sous l'élément s'il y a la place, sinon au-dessus, sinon en bas de l'écran ; au centre sans élément.
// Petit écran : toute la largeur.
function bubblePlacement(hole: Rect | null, viewport: { width: number; height: number }) {
  const width = Math.min(BUBBLE_WIDTH, viewport.width - 24);
  const narrow = viewport.width < 640;
  const centeredLeft = (viewport.width - width) / 2;
  if (!hole) {
    return { style: { width, left: centeredLeft, top: Math.max(16, viewport.height / 2 - 150) }, from: 12 };
  }
  const left = narrow ? centeredLeft : clamp(hole.left + hole.width / 2 - width / 2, 12, viewport.width - width - 12);
  const below = viewport.height - (hole.top + hole.height);
  if (below > BUBBLE_ROOM) return { style: { width, left, top: hole.top + hole.height + 12 }, from: -8 };
  if (hole.top > BUBBLE_ROOM) return { style: { width, left, bottom: viewport.height - hole.top + 12 }, from: 8 };
  return { style: { width, left: centeredLeft, bottom: 16 }, from: 8 };
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}
