// Profil créateur : statut calculé (jamais demandé ni accordé à la main) et liens acceptés. Partagé : le serveur vérifie,
// le formulaire du profil explique.

// Récits publiés et visibles (ni masqués ni en attente de validation) pour être créateur.
export const CREATOR_MIN_STORIES = 5;
// Mêmes limites que la table users (db/migrations).
export const CREATOR_BIO_MAX = 300;
export const CREATOR_LINKS_MAX = 4;
export const CREATOR_LINK_MAX = 200;

// Réseaux connus (sous-domaines compris : www., m.…) ; en plus, un seul autre site (le site personnel).
export const CREATOR_LINK_DOMAINS = [
  "instagram.com",
  "tiktok.com",
  "youtube.com",
  "youtu.be",
  "facebook.com",
  "x.com",
  "twitter.com",
  "threads.net",
  "strava.com",
  "komoot.com",
  "pinterest.com",
  "linkedin.com",
  "vimeo.com",
  "flickr.com",
] as const;

// Nom de domaine d'un lien https sans identifiants (« user:pass@ »), null sinon.
export function linkHost(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password || !parsed.hostname.includes(".")) return null;
    return parsed.hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function isKnownNetwork(host: string) {
  return CREATOR_LINK_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`));
}
