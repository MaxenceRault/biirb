export function flagEmoji(countryCode: string) {
  return String.fromCodePoint(...[...countryCode].map((char) => 0x1f1e6 + char.charCodeAt(0) - 65));
}

export function countryName(countryCode: string, locale: string) {
  return new Intl.DisplayNames([locale], { type: "region" }).of(countryCode) ?? countryCode;
}

// Page d'un lieu : un lieu GeoNames précis (/tags?place=…), sinon tout le pays (/tags?country=FR) ; redirigé (308) par le
// proxy vers /destinations/<pays>/<lieu> (#97), dont les slugs ne sont connus que du serveur.
export function placeHref({ country, placeId }: { country: string; placeId?: number | null }) {
  return placeId ? `/tags?place=${placeId}` : `/tags?${new URLSearchParams({ country })}`;
}
