import "server-only";

// Banque de petits dessins du carnet PDF, au trait encre comme le logo et Biirbou, avec une touche de corail.
// Tracés SVG dans un carré de 100 × 100 (y vers le bas), dessinés à la main pour Biirb : motifs génériques d'une région
// du monde, jamais un monument ou une marque reconnaissable.

export type DrawingPart = { d: string; tone: "ink" | "accent"; fill?: boolean };
export type Drawing = DrawingPart[];

export const DRAWING_REGIONS = [
  "eastAsia",
  "southeastAsia",
  "southAsia",
  "middleEast",
  "africa",
  "northernEurope",
  "westernEurope",
  "southernEurope",
  "northAmerica",
  "latinAmerica",
  "oceania",
  "world",
] as const;
export type DrawingRegion = (typeof DRAWING_REGIONS)[number];

const ink = (d: string): DrawingPart => ({ d, tone: "ink" });
const accent = (d: string): DrawingPart => ({ d, tone: "accent" });
const accentFill = (d: string): DrawingPart => ({ d, tone: "accent", fill: true });

const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;

// Feuille en amande, de sa base vers sa pointe (angle en degrés, 0 = vers la droite).
function leaf(x: number, y: number, angle: number, length: number, width = length * 0.35) {
  const rad = (angle * Math.PI) / 180;
  const tx = x + Math.cos(rad) * length;
  const ty = y + Math.sin(rad) * length;
  const mx = (x + tx) / 2;
  const my = (y + ty) / 2;
  const nx = -Math.sin(rad) * width;
  const ny = Math.cos(rad) * width;
  const f = (value: number) => value.toFixed(1);
  return `M${f(x)} ${f(y)}Q${f(mx + nx)} ${f(my + ny)} ${f(tx)} ${f(ty)}Q${f(mx - nx)} ${f(my - ny)} ${f(x)} ${f(y)}Z`;
}

// Fleur à cinq pétales (cerisier, hibiscus).
function flower(cx: number, cy: number, size: number) {
  return Array.from({ length: 5 }, (_, index) => leaf(cx, cy, index * 72 - 90, size, size * 0.45)).join("");
}

function rays(cx: number, cy: number, inner: number, outer: number, count: number) {
  return Array.from({ length: count }, (_, index) => {
    const angle = (index * 2 * Math.PI) / count;
    const f = (value: number) => value.toFixed(1);
    return `M${f(cx + Math.cos(angle) * inner)} ${f(cy + Math.sin(angle) * inner)}L${f(cx + Math.cos(angle) * outer)} ${f(cy + Math.sin(angle) * outer)}`;
  }).join("");
}

const WAVES = "M6 92Q16 86 26 92T46 92T66 92T86 92";

const DRAWINGS = {
  torii: [
    accentFill("M6 20Q50 11 94 20L92 27Q50 19 8 27Z"),
    ink("M6 20Q50 11 94 20L92 27Q50 19 8 27Z"),
    ink("M16 37L84 37M16 43L84 43M16 37L16 43M84 37L84 43M46 27L46 37M54 27L54 37"),
    ink("M25 27L23 92M32 27L33 92M68 27L67 92M75 27L77 92M12 92L88 92"),
  ],
  lantern: [
    { d: "M50 20C78 20 80 80 50 80C20 80 22 20 50 20Z", tone: "accent", fill: true },
    ink("M50 20C78 20 80 80 50 80C20 80 22 20 50 20Z"),
    ink("M30 35Q50 31 70 35M26 50Q50 46 74 50M30 65Q50 61 70 65"),
    ink("M40 14L60 14L60 20L40 20ZM40 80L60 80L60 86L40 86ZM50 4L50 14M50 86L50 96M45 96L55 96"),
  ],
  blossom: [
    ink("M4 84Q40 64 96 30M48 60Q60 72 78 76M70 44Q76 32 74 20"),
    accent(flower(30, 66, 9) + flower(62, 46, 10) + flower(80, 76, 8) + flower(74, 18, 7)),
    ink(circle(30, 66, 1.5) + circle(62, 46, 1.5) + circle(80, 76, 1.5) + circle(74, 18, 1.2)),
  ],
  pagoda: [
    ink("M50 4L50 16M46 10L54 10"),
    accent("M26 30Q50 18 74 30"),
    ink("M32 30L32 38L68 38L68 30M20 48Q50 34 80 48M28 48L28 58L72 58L72 48M14 68Q50 52 86 68M24 68L24 90L76 90L76 68"),
    ink("M44 90L44 76Q50 70 56 76L56 90M8 90L92 90"),
  ],
  palm: [
    ink("M46 92Q42 62 54 36M54 92Q50 62 60 38"),
    ink("M57 35Q40 22 18 32M57 35Q40 36 26 52M57 35Q72 18 90 26M57 35Q74 34 86 50M57 35Q60 20 50 8"),
    accentFill(circle(52, 41, 3.5) + circle(61, 42, 3.5)),
    ink("M16 92Q50 84 84 92"),
  ],
  sun: [accentFill(circle(50, 50, 17)), ink(circle(50, 50, 17)), ink(rays(50, 50, 24, 36, 12))],
  sailboat: [
    accentFill("M53 16L53 66L82 66Z"),
    ink("M53 16L53 66L82 66ZM48 26L48 66L24 66ZM50 10L50 70"),
    ink("M18 70L82 70L72 82L28 82Z"),
    ink(WAVES),
  ],
  olive: [
    ink("M8 88Q48 58 94 16"),
    ink(leaf(22, 78, -150, 16) + leaf(30, 72, 20, 16) + leaf(46, 62, -140, 16) + leaf(52, 57, 30, 16) + leaf(68, 44, -130, 15) + leaf(74, 38, 40, 15) + leaf(88, 24, -110, 12)),
    accentFill(circle(40, 76, 4.5) + circle(62, 66, 4.5) + circle(80, 50, 4)),
  ],
  pine: [
    ink("M50 8L30 36L40 36L24 58L36 58L18 80L82 80L64 58L76 58L60 36L70 36Z"),
    ink("M46 80L46 92L54 92L54 80M10 92L90 92"),
    accentFill(circle(50, 8, 3)),
  ],
  mountains: [
    ink("M4 88L34 36L50 62L66 28L96 88Z"),
    ink("M27 48L34 36L41 48L37 45L34 49L30 45ZM59 40L66 28L73 40L69 37L66 41L62 37Z"),
    accentFill(circle(84, 18, 7)),
  ],
  lighthouse: [
    ink("M40 88L44 34L56 34L60 88Z"),
    accentFill("M42.6 52L57.4 52L58.2 64L41.8 64Z"),
    ink("M42 34L42 24L58 24L58 34M38 24L62 24L50 12Z"),
    accent("M64 26L90 18M64 30L90 38"),
    ink("M20 88L80 88"),
    ink(WAVES),
  ],
  cabin: [
    ink("M22 88L22 52L50 28L78 52L78 88Z"),
    accentFill("M44 88L44 68L56 68L56 88Z"),
    ink("M44 88L44 68L56 68L56 88ZM28 58L40 58L40 68L28 68ZM34 58L34 68M60 58L72 58L72 68L60 68ZM66 58L66 68M64 36L64 22L72 22L72 42"),
    ink("M66 16Q62 10 68 6"),
  ],
  timberHouse: [
    ink("M20 90L20 44L50 14L80 44L80 90Z"),
    ink("M20 62L80 62M20 44L80 44M20 44L36 62M36 44L20 62M64 44L80 62M80 44L64 62M50 14L50 44"),
    ink("M42 52L58 52L58 60L42 60Z"),
    accentFill("M44 90L44 72Q50 66 56 72L56 90Z"),
    ink("M44 90L44 72Q50 66 56 72L56 90ZM26 72L36 72L36 82L26 82ZM64 72L74 72L74 82L64 82Z"),
  ],
  coffee: [
    ink("M24 46L28 82Q50 90 72 82L76 46Z"),
    ink("M76 54Q90 54 88 66Q86 74 74 72M12 88Q50 98 88 88"),
    accent("M40 38Q34 30 40 22Q46 14 40 6M56 38Q50 30 56 22Q62 14 56 6"),
  ],
  bicycle: [
    ink(circle(26, 66, 17) + circle(76, 66, 17)),
    ink("M26 66L44 42L66 42L76 66M44 42L52 66L26 66M52 66L66 42M42 34L44 42M36 34L48 34M66 42L64 30L74 28"),
    accentFill(circle(52, 66, 3)),
  ],
  balloon: [
    accentFill("M50 8C80 8 82 44 58 60L42 60C18 44 20 8 50 8Z"),
    ink("M50 8C80 8 82 44 58 60L42 60C18 44 20 8 50 8ZM50 8Q40 34 44 60M50 8Q60 34 56 60"),
    ink("M42 60L44 74M58 60L56 74M43 74L57 74L56 86L44 86Z"),
  ],
  dome: [
    accentFill("M30 50Q30 22 50 16Q70 22 70 50Z"),
    ink("M30 50Q30 22 50 16Q70 22 70 50ZM50 16L50 8"),
    ink(circle(50, 6, 2)),
    ink("M20 50L80 50L80 90L20 90ZM42 90L42 72Q42 62 50 62Q58 62 58 72L58 90M27 62L35 62L35 74L27 74ZM65 62L73 62L73 74L65 74"),
    ink("M84 90L84 32L92 32L92 90M82 32L94 32L88 20Z"),
  ],
  pyramids: [
    ink("M4 88L36 38L68 88ZM50 88L72 56L96 88"),
    ink("M36 38L44 88M72 56L76 88"),
    accentFill(circle(80, 20, 8)),
    ink("M2 88L98 88"),
  ],
  baobab: [
    ink("M38 90Q44 62 42 42L58 42Q56 62 62 90Z"),
    ink("M42 42L28 28M46 42L42 22M54 42L58 22M58 42L74 28"),
    accentFill(circle(26, 24, 7) + circle(42, 16, 7) + circle(60, 16, 7) + circle(76, 24, 7)),
    ink("M10 90L90 90"),
  ],
  acacia: [
    accentFill("M10 44Q28 28 50 34Q74 26 90 42Q70 50 50 46Q28 52 10 44Z"),
    ink("M10 44Q28 28 50 34Q74 26 90 42Q70 50 50 46Q28 52 10 44Z"),
    ink("M50 90L50 62Q50 54 38 48M50 62Q52 52 64 47M8 90Q50 84 92 90"),
  ],
  cactus: [
    ink("M42 90L42 28Q50 18 58 28L58 90M42 62L32 62Q26 62 26 56L26 42Q30 34 36 42L36 54L42 54M58 54L66 54L66 36Q70 28 76 36L76 50Q76 58 68 58L58 58"),
    accent("M50 34L50 40M50 50L50 56M50 68L50 74"),
    accentFill(flower(50, 20, 5)),
    ink("M10 90L90 90"),
  ],
  hibiscus: [accentFill(flower(50, 50, 32)), ink(flower(50, 50, 32)), ink("M50 50L62 30M62 30L66 26M62 30L58 26"), ink("M50 50L40 92")],
  canoe: [
    ink("M8 60Q50 80 92 60Q50 70 8 60Z"),
    accentFill("M8 60Q50 80 92 60Q50 70 8 60Z"),
    ink("M62 26L44 74M40 70L46 82L50 76Z"),
    ink(WAVES),
  ],
  skyline: [
    ink("M8 90L8 52L22 52L22 90M22 90L22 30L38 30L38 90M38 90L38 60L52 60L52 90M52 90L52 18L66 18L66 90M66 90L66 44L80 44L80 90M80 90L80 56L92 56L92 90M4 90L96 90"),
    accent("M59 18L59 8"),
    ink("M27 38L33 38M27 46L33 46M27 54L33 54M57 26L61 26M57 34L61 34M57 42L61 42M71 52L75 52M71 60L75 60"),
  ],
  compass: [
    ink(circle(50, 50, 32)),
    accentFill("M50 12L56 44L44 44Z"),
    ink("M50 12L56 44L88 50L56 56L50 88L44 56L12 50L44 44Z"),
    ink(circle(50, 50, 3)),
  ],
  suitcase: [
    ink("M20 36L80 36L80 84L20 84ZM40 36L40 26L60 26L60 36M32 36L32 84M68 36L68 84M28 88L28 84M72 88L72 84"),
    accentFill(circle(50, 58, 7)),
  ],
  plane: [
    accentFill("M50 8Q55 8 55 20L55 40L90 58L90 64L55 54L55 78L66 86L66 90L50 86L34 90L34 86L45 78L45 54L10 64L10 58L45 40L45 20Q45 8 50 8Z"),
    ink("M50 8Q55 8 55 20L55 40L90 58L90 64L55 54L55 78L66 86L66 90L50 86L34 90L34 86L45 78L45 54L10 64L10 58L45 40L45 20Q45 8 50 8Z"),
  ],
  wave: [
    accent("M8 70Q18 38 50 38Q76 38 78 58Q78 70 66 70Q56 70 58 60Q60 54 66 56"),
    ink("M8 70Q30 64 50 70T92 70M6 82Q28 76 50 82T94 82M14 94Q32 88 50 94T86 94"),
  ],
  fern: [
    ink("M24 94Q34 50 82 10"),
    ink(leaf(32, 74, 190, 18) + leaf(34, 68, -20, 18) + leaf(40, 56, 175, 17) + leaf(44, 50, -35, 17) + leaf(52, 40, 160, 15) + leaf(56, 34, -50, 15) + leaf(64, 26, 150, 12) + leaf(68, 22, -60, 12)),
    accentFill(circle(82, 10, 3)),
  ],
  lotus: [
    accentFill("M50 36Q62 58 50 80Q38 58 50 36Z"),
    ink("M50 36Q62 58 50 80Q38 58 50 36ZM50 80Q30 68 26 44Q44 52 50 80M50 80Q70 68 74 44Q56 52 50 80M50 80Q20 80 8 62Q30 60 47 78M50 80Q80 80 92 62Q70 60 53 78"),
    ink("M10 90Q30 86 50 90T90 90"),
  ],
  stupa: [
    ink("M18 90L82 90L78 80L22 80Z"),
    ink("M30 80Q30 54 50 50Q70 54 70 80M46 50L50 14L54 50M44 40L56 40M45 32L55 32"),
    accentFill(circle(50, 12, 3.5)),
  ],
  prayerFlags: [
    ink("M6 86L30 44L46 66L64 32L94 86M6 22Q50 44 94 18"),
    accentFill("M16 26L24 29L18 36ZM38 33L46 35L41 42ZM60 33L68 31L65 39ZM80 25L88 22L86 30Z"),
  ],
} satisfies Record<string, Drawing>;

type DrawingName = keyof typeof DRAWINGS;

const REGION_DRAWINGS: Record<DrawingRegion, DrawingName[]> = {
  eastAsia: ["torii", "lantern", "blossom", "pagoda"],
  southeastAsia: ["palm", "lotus", "stupa", "sun"],
  southAsia: ["lotus", "prayerFlags", "stupa", "sun"],
  middleEast: ["dome", "pyramids", "palm", "balloon"],
  africa: ["baobab", "acacia", "sun", "mountains"],
  northernEurope: ["pine", "lighthouse", "cabin", "mountains"],
  westernEurope: ["timberHouse", "coffee", "bicycle", "balloon"],
  southernEurope: ["olive", "sailboat", "sun", "coffee"],
  northAmerica: ["pine", "mountains", "canoe", "skyline"],
  latinAmerica: ["cactus", "hibiscus", "palm", "sun"],
  oceania: ["wave", "palm", "fern", "sailboat"],
  world: ["compass", "suitcase", "plane", "mountains"],
};

const COUNTRY_REGIONS: Partial<Record<DrawingRegion, string>> = {
  eastAsia: "JP KR KP CN TW HK MO MN",
  southeastAsia: "TH VN LA KH MM MY SG ID PH BN TL",
  southAsia: "IN LK NP BT BD MV PK AF",
  middleEast: "MA DZ TN LY EG JO LB SY IQ IR SA AE OM QA BH KW YE TR PS",
  africa:
    "SN ML MR NE TD SD SS ER ET DJ SO KE UG RW BI TZ MZ MW ZM ZW BW NA ZA LS SZ MG MU SC KM AO CD CG GA GQ CM CF NG BJ TG GH CI LR SL GN GW GM BF CV ST RE YT",
  northernEurope: "IS NO SE FI DK EE LV LT IE GB FO GL AX SJ",
  westernEurope: "FR BE NL LU DE CH AT LI PL CZ SK HU SI RO BG MD UA BY RU RS BA ME MK AL XK GE AM AZ KZ UZ KG TJ TM",
  southernEurope: "ES PT IT GR MT CY HR SM VA MC AD GI",
  northAmerica: "US CA PM BM",
  latinAmerica:
    "MX GT BZ SV HN NI CR PA CU JM HT DO PR BS BB TT AG DM GD KN LC VC AW CW BQ SX MF BL GP MQ KY TC VG VI AI MS CO VE GY SR GF EC PE BO BR PY UY AR CL FK",
  oceania: "AU NZ FJ PG SB VU NC PF WS TO KI TV NR MH FM PW CK NU WF GU MP AS",
};

const REGION_OF = new Map(
  Object.entries(COUNTRY_REGIONS).flatMap(([region, codes]) => codes.split(" ").map((code) => [code, region as DrawingRegion] as const)),
);

export function regionOf(countryCode: string | null | undefined): DrawingRegion {
  return (countryCode && REGION_OF.get(countryCode.toUpperCase())) || "world";
}

// index : rang du dessin voulu (couverture, chapitre, jour…), pris en boucle dans les motifs de la région.
export function drawingFor(region: DrawingRegion, index: number): Drawing {
  const names = REGION_DRAWINGS[region];
  return DRAWINGS[names[((index % names.length) + names.length) % names.length]];
}
