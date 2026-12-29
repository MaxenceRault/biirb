"use client";

import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode, type RefObject } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Biirbou } from "@/components/ui/Biirbou";
import { buttonClassName } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";

// Relief : bruit de Perlin 3D (x, y, temps), dessiné en courbes de niveau à chaque image.
const PERMUTATION = (() => {
  const base = Array.from({ length: 256 }, (_, index) => index);
  // Mélange fixe (graine) : le même terrain à chaque visite.
  let seed = 7;
  for (let index = 255; index > 0; index--) {
    seed = (seed * 16807) % 2147483647;
    const other = seed % (index + 1);
    [base[index], base[other]] = [base[other], base[index]];
  }
  return Uint8Array.from([...base, ...base]);
})();

const fade = (value: number) => value * value * value * (value * (value * 6 - 15) + 10);
const lerp = (from: number, to: number, amount: number) => from + amount * (to - from);

function gradient(hash: number, x: number, y: number, z: number) {
  const h = hash & 15;
  const u = h < 8 ? x : y;
  const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
  return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
}

function noise(x: number, y: number, z: number) {
  const X = Math.floor(x) & 255;
  const Y = Math.floor(y) & 255;
  const Z = Math.floor(z) & 255;
  x -= Math.floor(x);
  y -= Math.floor(y);
  z -= Math.floor(z);
  const u = fade(x);
  const v = fade(y);
  const w = fade(z);
  const p = PERMUTATION;
  const A = p[X] + Y;
  const AA = p[A] + Z;
  const AB = p[A + 1] + Z;
  const B = p[X + 1] + Y;
  const BA = p[B] + Z;
  const BB = p[B + 1] + Z;
  return lerp(
    lerp(lerp(gradient(p[AA], x, y, z), gradient(p[BA], x - 1, y, z), u), lerp(gradient(p[AB], x, y - 1, z), gradient(p[BB], x - 1, y - 1, z), u), v),
    lerp(
      lerp(gradient(p[AA + 1], x, y, z - 1), gradient(p[BA + 1], x - 1, y, z - 1), u),
      lerp(gradient(p[AB + 1], x, y - 1, z - 1), gradient(p[BB + 1], x - 1, y - 1, z - 1), u),
      v,
    ),
    w,
  );
}

const CELL = 11; // pas de la grille (px CSS)
const SCALE = 1 / 380; // taille des reliefs
const LEVEL_STEP = 0.075; // écart entre deux courbes
const INDEX_EVERY = 5; // courbe maîtresse, plus épaisse, comme sur une carte
const DRIFT = 0.012; // survol : px par ms
const MORPH = 0.00004; // le relief change lentement
const PEAK_HEIGHT = 0.85;
const PEAK_RADIUS = 150;
const RIPPLE_SPEED = 0.45; // px par ms
const RIPPLE_LIFE = 2200; // ms
const MAX_RIPPLES = 4;
const RIPPLE_HEIGHT = 0.6;
const SUMMIT_ALPHA = [0.9, 0.55, 0.25];

type Point = readonly [number, number];
type Ripple = { x: number; y: number; start: number };
export type RippleTrigger = (x?: number, y?: number) => void;

// Courbes de niveau animées derrière le bandeau : le terrain défile et se déforme lentement ;
// la souris soulève un sommet (en corail), un clic ou le choix d'une destination lance une onde.
// Immobile si l'utilisateur réduit les animations ; en pause hors de l'écran ou onglet caché.
function TopoField({ rippleRef }: { rippleRef: RefObject<RippleTrigger | null> }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    const host = canvas?.closest<HTMLElement>("[data-topo-host]");
    if (!canvas || !context || !host) return;
    const styles = getComputedStyle(document.documentElement);
    const ink = styles.getPropertyValue("--color-ink").trim() || "#1a202c";
    const accent = styles.getPropertyValue("--color-accent").trim() || "#ff5a5f";
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = 0;
    let height = 0;
    let cols = 0;
    let rows = 0;
    let field = new Float32Array(0);
    const pointer = { x: 0, y: 0, targetX: 0, targetY: 0, height: 0, targetHeight: 0 };
    const ripples: Ripple[] = [];
    let drift = 0;
    let morph = 0;
    let last = performance.now();
    let frame = 0;
    let visible = true;

    function resize() {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas!.clientWidth;
      height = canvas!.clientHeight;
      canvas!.width = Math.round(width * ratio);
      canvas!.height = Math.round(height * ratio);
      context!.setTransform(ratio, 0, 0, ratio, 0, 0);
      cols = Math.ceil(width / CELL) + 1;
      rows = Math.ceil(height / CELL) + 1;
      field = new Float32Array(cols * rows);
    }

    function sample(now: number) {
      const radius2 = PEAK_RADIUS * PEAK_RADIUS;
      for (let row = 0; row < rows; row++) {
        const y = row * CELL;
        for (let col = 0; col < cols; col++) {
          const x = col * CELL;
          const nx = (x + drift) * SCALE;
          const ny = y * SCALE;
          let value = noise(nx, ny, morph) + 0.45 * noise(nx * 2.1, ny * 2.1, morph * 1.7 + 10);
          if (pointer.height > 0.001) {
            const dx = x - pointer.x;
            const dy = y - pointer.y;
            value += pointer.height * Math.exp(-(dx * dx + dy * dy) / radius2);
          }
          for (const ripple of ripples) {
            const age = now - ripple.start;
            const distance = Math.hypot(x - ripple.x, y - ripple.y) - age * RIPPLE_SPEED;
            value += RIPPLE_HEIGHT * (1 - age / RIPPLE_LIFE) * Math.exp(-(distance * distance) / 3600);
          }
          field[row * cols + col] = value;
        }
      }
    }

    function draw() {
      context!.clearRect(0, 0, width, height);
      const thin = new Path2D();
      const master = new Path2D();
      // Sommet sous la souris : corail de plus en plus pâle en s'éloignant du centre (trois paliers).
      const summit = [new Path2D(), new Path2D(), new Path2D()];
      const radius2 = PEAK_RADIUS * PEAK_RADIUS;
      const edge = (a: number, b: number, level: number) => (level - a) / (b - a || 1e-6);

      for (let row = 0; row < rows - 1; row++) {
        for (let col = 0; col < cols - 1; col++) {
          const tl = field[row * cols + col];
          const tr = field[row * cols + col + 1];
          const br = field[(row + 1) * cols + col + 1];
          const bl = field[(row + 1) * cols + col];
          const high = Math.max(tl, tr, br, bl);
          const first = Math.ceil(Math.min(tl, tr, br, bl) / LEVEL_STEP);
          const lastStep = Math.floor(high / LEVEL_STEP);
          if (first > lastStep) continue;
          const x = col * CELL;
          const y = row * CELL;
          const dx = x - pointer.x;
          const dy = y - pointer.y;
          const lift = pointer.height * Math.exp(-(dx * dx + dy * dy) / radius2);
          const tier = lift > 0.55 ? 0 : lift > 0.35 ? 1 : lift > 0.2 ? 2 : -1;
          for (let step = first; step <= lastStep; step++) {
            const level = step * LEVEL_STEP;
            const code = (tl > level ? 8 : 0) | (tr > level ? 4 : 0) | (br > level ? 2 : 0) | (bl > level ? 1 : 0);
            if (code === 0 || code === 15) continue;
            const top: Point = [x + CELL * edge(tl, tr, level), y];
            const right: Point = [x + CELL, y + CELL * edge(tr, br, level)];
            const bottom: Point = [x + CELL * edge(bl, br, level), y + CELL];
            const left: Point = [x, y + CELL * edge(tl, bl, level)];
            const path = tier >= 0 ? summit[tier] : step % INDEX_EVERY === 0 ? master : thin;
            const line = (from: Point, to: Point) => {
              path.moveTo(from[0], from[1]);
              path.lineTo(to[0], to[1]);
            };
            switch (code) {
              case 1: case 14: line(left, bottom); break;
              case 2: case 13: line(bottom, right); break;
              case 3: case 12: line(left, right); break;
              case 4: case 11: line(top, right); break;
              case 6: case 9: line(top, bottom); break;
              case 7: case 8: line(left, top); break;
              case 5: line(left, top); line(bottom, right); break;
              case 10: line(top, right); line(left, bottom); break;
            }
          }
        }
      }

      context!.lineCap = "round";
      // Courbes encre, qui virent au corail en traversant la lueur du dégradé.
      const tone = context!.createLinearGradient(0, 0, 0, height);
      tone.addColorStop(0, ink);
      tone.addColorStop(0.42, ink);
      tone.addColorStop(0.6, accent);
      tone.addColorStop(0.8, ink);
      context!.strokeStyle = tone;
      context!.globalAlpha = 0.12;
      context!.lineWidth = 1;
      context!.stroke(thin);
      context!.globalAlpha = 0.24;
      context!.lineWidth = 1.5;
      context!.stroke(master);
      context!.strokeStyle = accent;
      context!.lineWidth = 1.5;
      SUMMIT_ALPHA.forEach((alpha, tier) => {
        context!.globalAlpha = alpha;
        context!.stroke(summit[tier]);
      });
      context!.globalAlpha = 1;
    }

    function tick(now: number) {
      const elapsed = Math.min(now - last, 50);
      last = now;
      drift += elapsed * DRIFT;
      morph += elapsed * MORPH;
      // Le sommet suit la souris avec un peu de retard, monte et redescend en douceur.
      const follow = 1 - Math.exp(-elapsed / 140);
      pointer.x += (pointer.targetX - pointer.x) * follow;
      pointer.y += (pointer.targetY - pointer.y) * follow;
      pointer.height += (pointer.targetHeight - pointer.height) * (1 - Math.exp(-elapsed / 380));
      while (ripples.length > 0 && now - ripples[0].start > RIPPLE_LIFE) ripples.shift();
      sample(now);
      draw();
      frame = visible && !document.hidden ? requestAnimationFrame(tick) : 0;
    }

    function start() {
      if (still || frame || !visible || document.hidden) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }

    function move(event: PointerEvent) {
      if (event.pointerType !== "mouse") return;
      const rect = canvas!.getBoundingClientRect();
      pointer.targetX = event.clientX - rect.left;
      pointer.targetY = event.clientY - rect.top;
      if (pointer.height < 0.01) {
        pointer.x = pointer.targetX;
        pointer.y = pointer.targetY;
      }
      pointer.targetHeight = PEAK_HEIGHT;
    }

    function leave() {
      pointer.targetHeight = 0;
    }

    function ripple(x = width * 0.72, y = height * 0.5) {
      if (still) return;
      ripples.push({ x, y, start: performance.now() });
      if (ripples.length > MAX_RIPPLES) ripples.shift();
    }

    function press(event: PointerEvent) {
      // Un clic sur un champ ou un lien garde son action ; ailleurs, une onde.
      if ((event.target as Element).closest("a, button, input, label, [role=listbox]")) return;
      const rect = canvas!.getBoundingClientRect();
      ripple(event.clientX - rect.left, event.clientY - rect.top);
    }

    rippleRef.current = ripple;
    resize();
    sample(performance.now());
    draw();

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      start();
    });
    observer.observe(host);
    const resizer = new ResizeObserver(() => {
      resize();
      sample(performance.now());
      draw();
    });
    resizer.observe(canvas);
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerleave", leave);
    host.addEventListener("pointerdown", press);
    document.addEventListener("visibilitychange", start);
    start();

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      resizer.disconnect();
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerleave", leave);
      host.removeEventListener("pointerdown", press);
      document.removeEventListener("visibilitychange", start);
      rippleRef.current = null;
    };
  }, [rippleRef]);

  return <canvas ref={canvasRef} className="size-full" />;
}

// Dégradé du bandeau, tokens de la charte : fond clair des pages, lueur corail douce en arc sous la carte, fond clair.
const HERO_GRADIENT: CSSProperties = {
  background: [
    // Dôme du fond clair : la lueur dessine un arc, plus vive sur les côtés.
    "radial-gradient(ellipse 72% 64% at 50% 8%, var(--color-canvas) 66%, transparent 100%)",
    "linear-gradient(to bottom, var(--color-canvas) 0%, var(--color-canvas) 30%, color-mix(in oklab, var(--color-accent) 42%, var(--color-canvas)) 62%, color-mix(in oklab, var(--color-accent) 12%, var(--color-canvas)) 80%, var(--color-canvas) 95%)",
  ].join(", "),
};

// Carte « en direct » posée sur la lueur : une proposition de Biirbou tirée du voyage d'exemple ; Accepter ne fait que l'afficher, rien n'est envoyé.
function HeroDemoCard({ onAccept }: { onAccept: (event: MouseEvent<HTMLButtonElement>) => void }) {
  const t = useTranslations("Landing.hero.card");
  const [accepted, setAccepted] = useState(false);

  return (
    <figure
      aria-label={t("label")}
      className="w-full max-w-2xl rounded-lg bg-surface/90 p-4 text-left shadow-2xl ring-1 shadow-ink/25 ring-surface/70 backdrop-blur-md md:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-label-sm">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span aria-hidden="true" className="size-2 rounded-full bg-accent" />
          <span className="font-display text-ink">{t("status")}</span>
          <span className="text-ink-soft max-sm:w-full max-sm:pl-4">{t("day")}</span>
        </span>
        <span className="flex items-center gap-1.5 text-ink-soft">
          <Biirbou animated={false} mood={accepted ? "happy" : "idle"} className="size-5" />
          {t("example")}
        </span>
      </div>
      <blockquote className="mt-3 text-body-xl text-pretty text-ink">
        {t.rich("message", { mark: (chunks) => <mark className="rounded-sm bg-accent/15 px-1 text-ink">{chunks}</mark> })}
      </blockquote>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        {accepted ? (
          <p role="status" className="flex h-9 items-center gap-1.5 font-display text-label-md text-ink">
            <Icon name="check" className="size-4 text-accent motion-safe:animate-icon-draw" />
            {t("accepted")}
          </p>
        ) : (
          <button
            type="button"
            onClick={(event) => {
              setAccepted(true);
              onAccept(event);
            }}
            // Encre, pas corail : le seul bouton corail du bandeau reste « Créer mon voyage ».
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-ink px-3.5 font-display text-label-md text-surface transition hover:opacity-90 focus-visible:ring-4 focus-visible:ring-accent/25 focus-visible:outline-none active:scale-[0.99]"
          >
            <Icon name="check" className="size-4" />
            {t("accept")}
          </button>
        )}
        <Link href="/planner/demo" className={buttonClassName("sm", "", "secondary")}>
          {t("open")}
          <Icon name="arrowBack" className="size-4 rotate-180" />
        </Link>
      </div>
    </figure>
  );
}

// Bandeau de l'accueil : dégradé clair avec une lueur corail, courbes de niveau animées (TopoField) par-dessus,
// accroche au centre, carte d'exemple de Biirbou sur la lueur, points clés en bas.
export function HomeHero({ intro, points }: { intro: ReactNode; points: ReactNode }) {
  const rippleRef = useRef<RippleTrigger | null>(null);
  const host = useRef<HTMLDivElement>(null);

  // « Accepter » dans la carte : une onde part du bouton.
  function rippleFrom(event: MouseEvent<HTMLButtonElement>) {
    const box = host.current?.getBoundingClientRect();
    const button = event.currentTarget.getBoundingClientRect();
    if (box) rippleRef.current?.(button.left + button.width / 2 - box.left, button.top + button.height / 2 - box.top);
  }

  return (
    <div ref={host} data-topo-host className="relative isolate">
      {/* Pleine largeur, sans cadre : le dégradé s'efface en bas et laisse reparaître les courbes fixes du fond,
          qui continuent sous la section suivante ; les courbes animées s'effacent juste avant (fondu enchaîné). */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,#000_76%,transparent)]"
        style={HERO_GRADIENT}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,#000_60%,transparent_84%)]"
      >
        <TopoField rippleRef={rippleRef} />
      </div>
      {/* Voile clair derrière l'accroche : les courbes s'y estompent, le texte reste net. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[62%] bg-[radial-gradient(ellipse_42%_52%_at_50%_48%,var(--color-canvas)_45%,transparent_100%)] opacity-90"
      />
      <div className="mx-auto flex max-w-300 flex-col items-center gap-10 px-4 pt-20 pb-24 text-center md:gap-14 md:px-6 md:pt-28 md:pb-32">
        <div className="flex max-w-4xl flex-col items-center gap-5">{intro}</div>
        <HeroDemoCard onAccept={rippleFrom} />
        {points}
      </div>
    </div>
  );
}
