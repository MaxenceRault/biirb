"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { apiFetch, getSessionSnapshot } from "@/client/session";
import { buttonClassName } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { StoryCarousel, type CarouselStory } from "@/components/StoryCarousel";
import type { FeedPost } from "@/lib/posts";

type ForYou = { posts: FeedPost[]; onboardingDone: boolean };

// « Pour vous » en tête d'Explorer (#91), connectés seulement : récits choisis d'après les envies de voyage ;
// parcours d'accueil ni fait ni passé : invitation. Rien pour un visiteur ni en cas d'erreur (le fil reste là).
export function ForYouPosts() {
  const t = useTranslations("TravelProfile.forYou");
  const [data, setData] = useState<ForYou | null>(null);

  useEffect(() => {
    if (!getSessionSnapshot()) return;
    let active = true;
    apiFetch<ForYou>("/api/v1/users/me/for-you").then((result) => {
      if (active && "data" in result) setData(result.data);
    });
    return () => {
      active = false;
    };
  }, []);

  if (!data) return null;
  if (!data.onboardingDone) {
    return (
      <Card className="mb-8 flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <p className="font-display text-label-lg text-ink">{t("inviteTitle")}</p>
          <p className="text-body-sm text-ink-soft">{t("inviteText")}</p>
        </div>
        <Link href={`/welcome?${new URLSearchParams({ next: "/explore" })}`} className={buttonClassName("sm", "shrink-0 gap-1.5")}>
          <Icon name="sparkles" className="size-4" />
          {t("inviteAction")}
        </Link>
      </Card>
    );
  }
  if (data.posts.length === 0) return null;

  const stories: CarouselStory[] = data.posts.map((post) => ({
    slug: post.slug,
    title: post.title,
    photoUrl: post.photoUrl,
    photoAlt: post.photoAlt,
    countryCode: post.countryCode,
    location: post.location,
    author: post.author.displayName,
  }));
  return (
    <section aria-labelledby="for-you-title" className="mb-10 flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="for-you-title" className="font-display text-headline-sm text-ink">
          {t("title")}
        </h2>
        <Link href={`/welcome?${new URLSearchParams({ next: "/explore" })}`} className="text-label-md text-ink-soft hover:text-ink hover:underline">
          {t("edit")}
        </Link>
      </div>
      <StoryCarousel stories={stories} compact />
    </section>
  );
}
