import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Preview } from "@/components/landing/Preview";
import { authHelpers, getCurrentUser } from "@/lib/auth/server";
import { api } from "../../../../convex/_generated/api";

export const metadata: Metadata = { title: "Landing page preview", robots: { index: false } };

/** The landing page as the draft has it, framed by Settings > Site Assets. */
export default async function SitePreview() {
  const permissions = (await getCurrentUser())?.permissions ?? [];
  if (!permissions.includes("site:edit") && !permissions.includes("site:publish")) notFound();
  const { draft } = await authHelpers().fetchAuthQuery(api.site.editor, {});
  return <Preview draft={draft} />;
}
