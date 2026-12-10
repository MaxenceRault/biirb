"use client";

import type { ReactNode } from "react";
import { Link, usePathname } from "@/i18n/navigation";

// « Se connecter » depuis une page : on y revient après la connexion (?next=, revérifié par nextPathAfterLogin).
export function LoginLink({ className, children }: { className?: string; children: ReactNode }) {
  const pathname = usePathname();
  return (
    <Link href={pathname === "/login" ? "/login" : { pathname: "/login", query: { next: pathname } }} className={className}>
      {children}
    </Link>
  );
}
