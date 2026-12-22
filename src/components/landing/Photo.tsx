import Image from "next/image";
import type { SiteImage } from "@/lib/site/content";

type Props = { image: SiteImage; sizes: string; className?: string; eager?: boolean };

/** A landing image. Those that come with their own sizes are served as they are; the rest go through next/image. */
export function Photo({ image: { src, srcSet, avif, width, height }, sizes, className, eager }: Props) {
  const loading = eager ? "eager" : "lazy";
  if (!srcSet) return <Image className={className} src={src} alt="" width={width} height={height} sizes={sizes} loading={loading} />;
  return (
    <picture>
      {avif && <source type="image/avif" srcSet={avif} sizes={sizes} />}
      <img className={className} src={src} srcSet={srcSet} sizes={sizes} alt="" width={width} height={height} loading={loading} decoding="async" fetchPriority="low" draggable={false} />
    </picture>
  );
}
