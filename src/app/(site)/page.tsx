import type { Metadata } from "next";
import { Landing } from "@/components/landing/Landing";
import { publishedContent } from "@/lib/site/published";

// Static, rebuilt when an admin publishes. The interval only catches a publish whose rebuild failed.
export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  return (await publishedContent()).meta;
}

export default async function Home() {
  return <Landing content={await publishedContent()} />;
}
