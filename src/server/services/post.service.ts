import "server-only";
import { serverLocale } from "@/server/locale";
import { trackServerEvent } from "@/server/services/analytics.service";
import { detectImage } from "@/server/images";
import { randomUUID } from "node:crypto";
import { DEFAULT_FEED_SORT, type Archetype, type FeedPage, type FeedPost, type FeedSort, type TrendingDestination } from "@/lib/posts";
import type { UserRole } from "@/lib/roles";
import { findSelectableArchetype } from "@/server/services/archetype.service";
import { moderatePost, type ModerationReason } from "@/server/services/moderation.service";
import { insertSystemReport } from "@/server/repositories/report.repository";
import {
  deleteAuthorPost,
  deletePost,
  deletePostPhoto,
  findFeedPosts,
  findRecommendedPosts,
  findPostOwnership,
  findPostDetail,
  findRandomCoverPhotos,
  findTrendingCountries,
  findPostSlugById,
  findPostIdsByPlace,
  findPostSummariesByIds,
  findVisiblePostPlaces,
  insertPost,
  insertPostTags,
  photoPathFromUrl,
  updatePostVisibility,
  uploadPostPhoto,
  upsertTags,
  type FeedPostRow,
  type PlaceFilter,
  type PostSummaryWithAuthor,
  searchFeedPosts,
} from "@/server/repositories/post.repository";
import {
  BODY_UPLOAD_PREFIX,
  LONG_DESCRIPTION_MAX,
  type CreatePostInput,
  type PostBody,
} from "@/schemas/post.schema";
import {
  countryPlace,
  describePlace,
  destinationCandidates,
  destinationPath,
  findDestination,
  findPlace,
  getPlace,
  placeScope,
  searchPlaces,
  withPlaceName,
  type Place,
  type PlaceNames,
} from "@/server/services/location.service";

export const FEED_PAGE_SIZE = 10;

export class PostError extends Error {
  constructor(
    public readonly code: "INVALID_INPUT" | "NOT_FOUND" | "CONTENT_REJECTED" | "PENDING_REVIEW",
    public readonly reasons: ModerationReason[] = [],
  ) {
    super(code);
  }
}

// Deux posts du même titre au même instant : même slug calculé.
const SLUG_ATTEMPTS = 3;

// pendingReview : IA de modération indisponible, publié masqué jusqu'à validation par un admin.
export async function createPost(
  authorId: string,
  input: CreatePostInput,
): Promise<{ id: number; slug: string; pendingReview: boolean }> {
  const destination = getPlace(input.destinationPlaceId);
  const tags = [...new Set(input.tags)].map(getPlace);
  if (!destination || tags.some((tag) => !tag)) throw new PostError("INVALID_INPUT");

  const image = await detectImage(input.photo);
  if (!image) throw new PostError("INVALID_INPUT");
  const bodyImages = await Promise.all(input.bodyPhotos.map(detectImage));
  if (bodyImages.some((detected) => !detected)) throw new PostError("INVALID_INPUT");

  // Texte brut tiré du récit mis en page : recherche, IA du planificateur, temps de lecture.
  const longDescription = bodyToText(input.body);
  if (longDescription.length < 1 || longDescription.length > LONG_DESCRIPTION_MAX) throw new PostError("INVALID_INPUT");

  const archetype = await findSelectableArchetype(input.archetype);
  if (!archetype) throw new PostError("INVALID_INPUT");

  // Vérifié avant tout enregistrement : un contenu refusé n'atteint ni le bucket ni la base.
  const moderation = await moderatePost({
    texts: [input.title, input.shortDescription, longDescription, input.photoAlt, ...bodyImageAlts(input.body)],
    photos: [input.photo, ...input.bodyPhotos],
  });
  if (moderation.status === "rejected") throw new PostError("CONTENT_REJECTED", moderation.reasons);
  const pendingReview = moderation.status === "unavailable";

  // Jamais le nom de fichier envoyé par le client.
  const photoPath = `${authorId}/${randomUUID()}.${image.extension}`;
  const bodyPhotoPaths = bodyImages.map((detected) => `${authorId}/${randomUUID()}.${detected!.extension}`);
  const uploadedPaths: string[] = [];

  // Bucket et base ne partagent pas de transaction : on défait ce qui a été créé.
  try {
    const photoUrl = await uploadPostPhoto(photoPath, input.photo, image.contentType);
    uploadedPaths.push(photoPath);
    const bodyPhotoUrls: string[] = [];
    for (const [index, path] of bodyPhotoPaths.entries()) {
      bodyPhotoUrls.push(await uploadPostPhoto(path, input.bodyPhotos[index], bodyImages[index]!.contentType));
      uploadedPaths.push(path);
    }

    const fields = {
      author_id: authorId,
      title: input.title,
      photo_url: photoUrl,
      photo_alt: input.photoAlt,
      short_description: input.shortDescription,
      long_description: longDescription,
      body: withPhotoUrls(input.body, bodyPhotoUrls),
      body_photo_urls: bodyPhotoUrls,
      destination_country_code: destination.country,
      destination_place_id: destination.id,
      start_date: input.startDate,
      end_date: input.endDate,
      archetype_id: archetype.id,
      is_hidden: pendingReview,
      pending_review: pendingReview,
    };

    let created: { id: number; slug: string } | null = null;
    for (let attempt = 0; attempt < SLUG_ATTEMPTS && !created; attempt++) {
      created = await insertPost(fields);
    }
    if (!created) throw new Error("slug libre introuvable");
    const postId = created.id;

    try {
      if (tags.length > 0) {
        const tagIds = await upsertTags((tags as Place[]).map((tag) => ({ country_code: tag.country, place_id: tag.id })));
        await insertPostTags(postId, tagIds);
      }
      if (pendingReview) await insertSystemReport(postId, "Modération automatique indisponible : à vérifier avant publication.");
    } catch (error) {
      await deletePost(postId).catch(() => {});
      throw error;
    }

    await trackServerEvent("story_created", {
      archetype: archetype.slug,
      country: destination.country,
      photos: 1 + bodyPhotoUrls.length,
      pendingReview,
    });
    return { ...created, pendingReview };
  } catch (error) {
    await Promise.all(uploadedPaths.map((path) => deletePostPhoto(path).catch(() => {})));
    throw error;
  }
}

// Paragraphes séparés par une ligne vide, puces en « • ».
function bodyToText(body: PostBody): string {
  const inlineText = (content: { type: string; text?: string }[] = []) =>
    content.map((node) => (node.type === "text" ? node.text : "\n")).join("");
  return body.content
    .flatMap((block) => {
      if (block.type === "paragraph") return [inlineText(block.content)];
      if (block.type === "bulletList") {
        return [block.content.map((item) => `• ${item.content.map((p) => inlineText(p.content)).join(" ")}`).join("\n")];
      }
      return [];
    })
    .map((text) => text.trim())
    .filter(Boolean)
    .join("\n\n");
}

function bodyImageAlts(body: PostBody): string[] {
  return body.content.flatMap((block) => (block.type === "image" && block.attrs.alt ? [block.attrs.alt] : []));
}

// « upload:N » → URL de la N-ième photo envoyée dans le bucket.
function withPhotoUrls(body: PostBody, urls: string[]): PostBody {
  return {
    ...body,
    content: body.content.map((block) =>
      block.type === "image"
        ? { ...block, attrs: { src: urls[Number(block.attrs.src.slice(BODY_UPLOAD_PREFIX.length))], alt: block.attrs.alt } }
        : block,
    ),
  };
}

export async function getFeedPage({
  archetype,
  sort = DEFAULT_FEED_SORT,
  cursor,
  limit = FEED_PAGE_SIZE,
}: {
  archetype?: string;
  sort?: FeedSort;
  cursor?: number;
  limit?: number;
}): Promise<FeedPage> {
  // Un post de plus que demandé : s'il existe, il y a une suite.
  const rows = await findFeedPosts({ archetype, sort, cursor, limit: limit + 1 });
  const page = rows.slice(0, limit);
  const byId = sort === "recent" || sort === "oldest";

  return {
    posts: page.map(toFeedPost),
    nextCursor: rows.length > limit ? (byId ? page[page.length - 1].id : (cursor ?? 0) + limit) : null,
  };
}

function toFeedPost(row: FeedPostRow): FeedPost {
  const place = row.destination_place_id !== null ? getPlace(row.destination_place_id) : null;

  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    shortDescription: row.short_description,
    // Ville ou région ; null pour un pays entier (le drapeau et le pays sont déjà affichés).
    location: place && place.kind !== "country" ? place.name : null,
    countryCode: row.destination_country_code,
    archetype: row.archetype,
    photoUrl: row.photo_url,
    photoAlt: row.photo_alt,
    createdAt: new Date(row.created_at),
    likeCount: row.like_count,
    author: {
      id: row.author.id,
      username: row.author.username,
      displayName: row.author.display_name,
      avatarUrl: row.author.avatar_url,
      avatarSeed: row.author.avatar_seed,
      avatarBackgroundColor: row.author.avatar_background_color,
      role: row.author.role,
    },
  };
}

// Post d'un autre auteur : même erreur que s'il n'existait pas.
async function requireOwnPost(postId: number, userId: string) {
  const post = await findPostOwnership(postId);
  if (!post || post.author_id !== userId) throw new PostError("NOT_FOUND");
  return post;
}

export async function setPostHidden(userId: string, postId: number, hidden: boolean) {
  const post = await requireOwnPost(postId, userId);
  // En attente de modération : seul un admin peut le publier.
  if (!hidden && post.pending_review) throw new PostError("PENDING_REVIEW");
  if (!(await updatePostVisibility(postId, userId, hidden))) throw new PostError("NOT_FOUND");
  return { id: postId, hidden };
}

export async function deleteOwnPost(userId: string, postId: number) {
  const post = await requireOwnPost(postId, userId);
  if (!(await deleteAuthorPost(postId, userId))) throw new PostError("NOT_FOUND");

  // Le post est supprimé : un échec sur une photo ne doit pas faire échouer la requête.
  await Promise.all(
    [post.photo_url, ...post.body_photo_urls].map((url) => {
      const path = photoPathFromUrl(url);
      return path ? deletePostPhoto(path).catch(() => {}) : null;
    }),
  );
}

export type PostDetail = {
  id: number;
  title: string;
  slug: string;
  photoUrl: string;
  photoAlt: string;
  shortDescription: string;
  // Récit mis en page, rendu en éléments React (jamais en HTML) ; null : ancien récit, affiché par paragraphes.
  body: PostBody | null;
  // Affiché en texte brut, jamais en HTML.
  paragraphs: string[];
  destination: PlaceNames & { countryCode: string; placeId: number | null };
  startDate: string;
  endDate: string;
  durationDays: number;
  readingMinutes: number;
  createdAt: string;
  archetype: Archetype;
  author: { id: string; username: string; displayName: string; avatarUrl: string | null; avatarSeed: string | null; avatarBackgroundColor: string | null; role: UserRole };
  // « Reprendre ce voyage » proposé seulement si l'auteur l'accepte (#114).
  reusable: boolean;
  tags: { label: string; countryCode: string; placeId: number | null }[];
};

const WORDS_PER_MINUTE = 200;
const DAY_MS = 86_400_000;

export async function getPostDetail(slug: string): Promise<PostDetail | null> {
  const row = await findPostDetail({ slug });
  if (!row) return null;

  const words = `${row.short_description} ${row.long_description}`.split(/\s+/).filter(Boolean).length;
  const destination = (row.destination_place_id !== null ? describePlace(row.destination_place_id) : null) ?? {
    name: countryLabel(row.destination_country_code),
    region: null,
    country: countryLabel(row.destination_country_code),
    kind: "country" as const,
  };

  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    photoUrl: row.photo_url,
    photoAlt: row.photo_alt,
    shortDescription: row.short_description,
    body: row.body,
    paragraphs: row.long_description.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean),
    destination: { ...destination, countryCode: row.destination_country_code, placeId: row.destination_place_id },
    startDate: row.start_date,
    endDate: row.end_date,
    // Dates incluses : du 14 au 18 = 5 jours.
    durationDays: Math.round((Date.parse(row.end_date) - Date.parse(row.start_date)) / DAY_MS) + 1,
    readingMinutes: Math.max(1, Math.round(words / WORDS_PER_MINUTE)),
    createdAt: row.created_at,
    archetype: row.archetype,
    reusable: row.reusable,
    author: {
      id: row.author.id,
      username: row.author.username,
      displayName: row.author.display_name,
      avatarUrl: row.author.avatar_url,
      avatarSeed: row.author.avatar_seed,
      avatarBackgroundColor: row.author.avatar_background_color,
      role: row.author.role,
    },
    tags: row.post_tag.map(({ tag }) => ({
      label: (tag.place_id !== null ? getPlace(tag.place_id)?.name : null) ?? countryLabel(tag.country_code),
      countryCode: tag.country_code,
      placeId: tag.place_id,
    })),
  };
}

const PLACE_POSTS_LIMIT = 48;

export type PlacePosts = { place: PlaceNames & { id: number; countryCode: string }; posts: (PostSummaryWithAuthor & { destination_name: string | null })[] };

// Page d'un pays (/tags?country=FR) : le lieu GeoNames de ce pays.
export function countryPlaceId(country: string): number | null {
  return countryPlace(country)?.id ?? null;
}

// Ancien lien de lieu (avant GeoNames) : la ville du même nom dans ce pays, sinon le pays.
export function legacyPlaceId(country: string, city: string | null): number | null {
  return (city ? findPlace(country, [city])?.id : null) ?? countryPlaceId(country);
}

// Page d'un lieu : récits dont la destination ou un tag est ce lieu (une région : aussi ses villes ; un pays : tout).
export async function getPostsByPlace(placeId: number): Promise<PlacePosts | null> {
  const place = getPlace(placeId);
  const scope = placeScope(placeId);
  if (!place || !scope) return null;

  const ids = await findPostIdsByPlace(scope);
  return {
    place: { ...describePlace(placeId)!, id: place.id, countryCode: place.country },
    posts: (await findPostSummariesByIds(ids, PLACE_POSTS_LIMIT)).map(withPlaceName),
  };
}

// Page destination (#97) : moins de récits que ce seuil, la page reste visible mais n'est pas indexée (contenu trop maigre)
// ni proposée dans le plan du site.
export const DESTINATION_MIN_STORIES = 3;

export type Destination = PlacePosts & { path: string };

// /destinations/<pays>[/<lieu>] : null si l'URL ne désigne aucun lieu.
export async function getDestination(countrySlug: string, placeSlug: string | null): Promise<Destination | null> {
  const placeId = findDestination(countrySlug, placeSlug);
  const path = placeId === null ? null : destinationPath(placeId);
  const result = placeId === null ? null : await getPostsByPlace(placeId);
  return result && path ? { ...result, path } : null;
}

// Adresse /destinations/… connue (proxy : sans base de données).
export function destinationExists(countrySlug: string, placeSlug: string | null): boolean {
  return findDestination(countrySlug, placeSlug) !== null;
}

// Chemin canonique de la page d'un lieu (liens /tags?place=…, redirigés par le proxy).
export function destinationPathOf(placeId: number): string | null {
  return destinationPath(placeId);
}

// Plan du site : pages destinations assez fournies, avec la date du récit le plus récent.
export async function listIndexableDestinations(): Promise<{ path: string; lastModified: string }[]> {
  const rows = await findVisiblePostPlaces();
  const candidates = destinationCandidates(
    rows.flatMap((row) => (row.place_id === null ? [] : [row.place_id])),
    rows.map((row) => row.country_code),
  );
  return candidates.flatMap((id) => {
    const scope = placeScope(id);
    const path = destinationPath(id);
    if (!scope || !path) return [];
    const ids = scope.ids ? new Set(scope.ids) : null;
    const posts = new Map<number, string>();
    for (const row of rows) {
      if (row.country_code !== scope.country || (ids && (row.place_id === null || !ids.has(row.place_id)))) continue;
      posts.set(row.post_id, row.created_at);
    }
    if (posts.size < DESTINATION_MIN_STORIES) return [];
    const lastModified = [...posts.values()].map((date) => new Date(date).toISOString()).sort().at(-1)!;
    return [{ path, lastModified }];
  });
}

const SEARCH_LIMIT = 30;

// Les lieux viennent de GeoNames : « Japon » trouve les posts du Japon même sans le mot, « Kyoto » ceux de Kyoto.
export async function searchPosts(query: string): Promise<FeedPost[]> {
  const places: PlaceFilter[] = searchPlaces(query).flatMap((place) => placeScope(place.id) ?? []);
  const rows = await searchFeedPosts({ text: query, places, limit: SEARCH_LIMIT });
  return rows.map(toFeedPost);
}

const RECOMMENDED_LIMIT = 6;

// « Pour vous » (#91) : lieux du profil de voyage élargis comme une page de lieu (région → ses villes).
export async function getRecommendedPosts(userId: string, { placeIds, archetypeIds }: { placeIds: number[]; archetypeIds: number[] }): Promise<FeedPost[]> {
  const places: PlaceFilter[] = placeIds.flatMap((id) => placeScope(id) ?? []);
  if (places.length === 0 && archetypeIds.length === 0) return [];
  const rows = await findRecommendedPosts({ places, archetypeIds, excludeAuthorId: userId, limit: RECOMMENDED_LIMIT });
  return rows.map(toFeedPost);
}

export function getPostSlug(id: number): Promise<string | null> {
  return findPostSlugById(id);
}

const HERO_PHOTOS = 6;

export function getHeroPhotos() {
  return findRandomCoverPhotos(HERO_PHOTOS);
}

const TRENDING_DESTINATIONS = 5;

export async function getTrendingDestinations(): Promise<TrendingDestination[]> {
  const rows = await findTrendingCountries(TRENDING_DESTINATIONS);
  return rows.map((row) => ({ countryCode: row.country_code, postCount: row.post_count }));
}

function countryLabel(code: string) {
  return new Intl.DisplayNames([serverLocale()], { type: "region" }).of(code) ?? code;
}
