// Sites OFFICIELS des transporteurs et des pass, choisis à la main : un lien n'est jamais écrit par l'IA (elle peut en
// inventer). Biirbou ne cite que ces noms ; le planning affiche ces liens selon les pays du voyage. Pages d'accueil
// seulement (les liens profonds changent souvent). Ajouter un pays = vérifier le domaine sur le site du transporteur.

// name : marque, seul nom que Biirbou peut citer ; ce qu'elle propose est traduit (messages, Planner.transport.links.<key>).
export type TransportLink = { key: string; name: string; url: string; kind: "pass" | "rail" | "bus" };

// Pays couverts par Interrail / Eurail (33 pays).
const INTERRAIL_COUNTRIES = new Set(
  "AT BE BA BG HR CZ DK EE FI FR DE GB GR HU IE IT LV LT LU ME NL MK NO PL PT RO RS SK SI ES SE CH TR".split(" "),
);

const EUROPE_PASSES: TransportLink[] = [
  { key: "interrail", name: "Interrail", url: "https://www.interrail.eu", kind: "pass" },
  { key: "eurail", name: "Eurail", url: "https://www.eurail.com", kind: "pass" },
];

// FlixBus : réseau de bus longue distance dans toute l'Europe.
const FLIXBUS: TransportLink = { key: "flixbus", name: "FlixBus", url: "https://www.flixbus.com", kind: "bus" };

const BY_COUNTRY: Record<string, TransportLink[]> = {
  FR: [{ key: "sncf", name: "SNCF Connect", url: "https://www.sncf-connect.com", kind: "rail" }],
  DE: [{ key: "db", name: "Deutsche Bahn", url: "https://www.bahn.com", kind: "rail" }],
  IT: [{ key: "trenitalia", name: "Trenitalia", url: "https://www.trenitalia.com", kind: "rail" }],
  ES: [{ key: "renfe", name: "Renfe", url: "https://www.renfe.com", kind: "rail" }],
  PT: [{ key: "cp", name: "CP – Comboios de Portugal", url: "https://www.cp.pt", kind: "rail" }],
  BE: [{ key: "sncb", name: "SNCB", url: "https://www.belgiantrain.be", kind: "rail" }],
  NL: [{ key: "ns", name: "NS", url: "https://www.ns.nl", kind: "rail" }],
  LU: [{ key: "cfl", name: "CFL", url: "https://www.cfl.lu", kind: "rail" }],
  CH: [{ key: "sbb", name: "CFF / SBB", url: "https://www.sbb.ch", kind: "rail" }],
  AT: [{ key: "oebb", name: "ÖBB", url: "https://www.oebb.at", kind: "rail" }],
  GB: [{ key: "nationalrail", name: "National Rail", url: "https://www.nationalrail.co.uk", kind: "rail" }],
  IE: [{ key: "irishrail", name: "Iarnród Éireann", url: "https://www.irishrail.ie", kind: "rail" }],
  CZ: [{ key: "cd", name: "České dráhy", url: "https://www.cd.cz", kind: "rail" }],
  PL: [{ key: "pkp", name: "PKP Intercity", url: "https://www.intercity.pl", kind: "rail" }],
  DK: [{ key: "dsb", name: "DSB", url: "https://www.dsb.dk", kind: "rail" }],
  SE: [{ key: "sj", name: "SJ", url: "https://www.sj.se", kind: "rail" }],
  NO: [{ key: "vy", name: "Vy", url: "https://www.vy.no", kind: "rail" }],
  FI: [{ key: "vr", name: "VR", url: "https://www.vr.fi", kind: "rail" }],
  GR: [{ key: "hellenictrain", name: "Hellenic Train", url: "https://www.hellenictrain.gr", kind: "rail" }],
  JP: [{ key: "jrpass", name: "Japan Rail Pass", url: "https://japanrailpass.net", kind: "pass" }],
  KR: [{ key: "korail", name: "Korail", url: "https://www.letskorail.com", kind: "rail" }],
  TW: [{ key: "thsr", name: "THSR", url: "https://en.thsrc.com.tw", kind: "rail" }],
  CN: [{ key: "12306", name: "China Railway 12306", url: "https://www.12306.cn", kind: "rail" }],
  IN: [{ key: "irctc", name: "IRCTC", url: "https://www.irctc.co.in", kind: "rail" }],
  US: [{ key: "amtrak", name: "Amtrak", url: "https://www.amtrak.com", kind: "rail" }],
  CA: [{ key: "viarail", name: "VIA Rail", url: "https://www.viarail.ca", kind: "rail" }],
  MA: [{ key: "oncf", name: "ONCF", url: "https://www.oncf.ma", kind: "rail" }],
};

// Liens utiles pour les pays d'un voyage (codes ISO), sans doublon, dans l'ordre des pays.
export function transportLinks(countryCodes: string[]): TransportLink[] {
  const links = new Map<string, TransportLink>();
  for (const code of countryCodes) for (const link of BY_COUNTRY[code] ?? []) links.set(link.key, link);
  if (countryCodes.some((code) => INTERRAIL_COUNTRIES.has(code))) {
    for (const link of [...EUROPE_PASSES, FLIXBUS]) links.set(link.key, link);
  }
  return [...links.values()];
}
