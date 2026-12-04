import { createNavigation } from "next-intl/navigation";
import { routing } from "@/i18n/routing";

// Liens et navigation qui gardent la langue de la page (/en/…) : à utiliser à la place de next/link et next/navigation.
export const { Link, redirect, permanentRedirect, usePathname, useRouter, getPathname } = createNavigation(routing);
