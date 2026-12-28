"use client";

import Link, { useLinkStatus } from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

function TabProgress() {
  const { pending } = useLinkStatus();
  return pending ? <span className="tab-progress" aria-hidden="true" /> : null;
}

export function WorkspaceTab({ href, active, className, children }: {
  href: string; active: boolean; className: string; children: ReactNode;
}) {
  const router = useRouter();
  function prepare() {
    if (!active && href !== "/") router.prefetch(href);
  }
  return <Link href={href} aria-current={active ? "page" : undefined}
    onPointerEnter={prepare} onFocus={prepare} className={`workspace-tab ${className}`}>
    {children}
    <TabProgress />
  </Link>;
}
