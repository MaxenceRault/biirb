import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { PostReactions } from "@/components/PostReactions";
import { ProfileAvatarLink, ProfileNameLink } from "@/components/ProfileLink";
import { RoleBadge } from "@/components/RoleBadge";
import { Avatar } from "@/components/ui/Avatar";
import { buttonClassName } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { countryName, flagEmoji } from "@/lib/country";
import type { FeedPost } from "@/lib/posts";

type TravelCardProps = {
  post: FeedPost;
  now: Date;
  preload?: boolean;
};

// Composant synchrone : rendu côté serveur comme dans FeedList (client).
export function TravelCard({ post, now, preload = false }: TravelCardProps) {
  const t = useTranslations("TravelCard");
  const format = useFormatter();
  const country = countryName(post.countryCode, useLocale());

  return (
    <Card className="p-4 shadow-xs transition hover:border-ink-soft/25 sm:p-6">
      <article>
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {/* Avatar et nom mènent au profil public de l'auteur. */}
            <ProfileAvatarLink username={post.author.username} name={post.author.displayName}>
              <Avatar src={post.author.avatarUrl} name={post.author.avatarSeed ?? post.author.id}
                backgroundColor={post.author.avatarBackgroundColor} alt="" size={40} />
            </ProfileAvatarLink>
            <div className="min-w-0">
              <p className="mb-1 flex flex-wrap items-center gap-2 font-display text-label-lg text-ink">
                <ProfileNameLink username={post.author.username}>{post.author.displayName}</ProfileNameLink>
                <RoleBadge role={post.author.role} />
              </p>
              <p className="flex items-center gap-1 text-body-sm text-ink-soft/70">
                <span className="truncate">{post.location ?? country}</span>
                <span role="img" aria-label={country} className="shrink-0">
                  {flagEmoji(post.countryCode)}
                </span>
                <span aria-hidden="true">•</span>
                <time className="shrink-0" dateTime={post.createdAt.toISOString()}>{format.relativeTime(post.createdAt, now)}</time>
              </p>
            </div>
          </div>
          <span className="hidden shrink-0 rounded-lg bg-canvas px-2 py-1 font-display text-label-md text-ink-soft/70 sm:block">
            {post.archetype.label}
          </span>
        </div>

        <div className="relative mb-5 h-64 overflow-hidden rounded-lg bg-surface-muted sm:h-105">
          <Image
            src={post.photoUrl}
            alt={post.photoAlt}
            fill
            preload={preload}
            sizes="(min-width: 808px) 712px, calc(100vw - 32px)"
            className="object-cover transition duration-500 ease-out hover:scale-[1.01]"
          />
        </div>

        <div className="mb-5">
          {/* Téléphone : type de récit ici, l'auteur et le lieu gardent toute la largeur de l'en-tête. */}
          <p className="mb-2 font-display text-label-md text-ink-soft/70 sm:hidden">{post.archetype.label}</p>
          <h2 className="mb-2 font-display text-headline-sm text-ink">{post.title}</h2>
          <p className="text-body-md text-ink-soft">{post.shortDescription}</p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          {/* État chargé pour toute la page par FeedList, pas d'appel par carte. */}
          <PostReactions postId={post.id} initialLikeCount={post.likeCount} loadViewer={false} compact />
          <Link href={`/post/${post.slug}`} className={buttonClassName("sm", "ml-auto")}>
            <Icon name="book" className="size-4" />
            {t("cta")}
          </Link>
        </div>
      </article>
    </Card>
  );
}
