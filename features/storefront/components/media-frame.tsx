"use client";

import * as React from "react";
import { Building2, ImageIcon, Package, Wrench } from "lucide-react";
import { cn } from "@/shared/lib/utils";

export type MediaAspect = "16/10" | "16/9" | "1/1" | "4/3";
export type MediaKind = "service" | "product" | "provider" | "evidence";

const ASPECT_CLASS: Record<MediaAspect, string> = {
  "16/10": "aspect-[16/10]",
  "16/9": "aspect-video",
  "1/1": "aspect-square",
  "4/3": "aspect-[4/3]",
};

function FallbackGlyph({ kind }: { kind: MediaKind }) {
  switch (kind) {
    case "service":
      return <Wrench className="size-7 text-muted-foreground/60" aria-hidden="true" />;
    case "product":
      return <Package className="size-7 text-muted-foreground/60" aria-hidden="true" />;
    case "provider":
      return <Building2 className="size-6 text-muted-foreground/60" aria-hidden="true" />;
    default:
      return <ImageIcon className="size-6 text-muted-foreground/60" aria-hidden="true" />;
  }
}

export function MediaFrame({
  src,
  alt,
  aspect = "16/10",
  fit = "cover",
  kind = "service",
  className,
  imgClassName,
  priority = false,
}: {
  src?: string | null;
  alt: string;
  aspect?: MediaAspect;
  fit?: "cover" | "contain";
  kind?: MediaKind;
  className?: string;
  imgClassName?: string;
  priority?: boolean;
}) {
  const [failedSrc, setFailedSrc] = React.useState<string | null>(null);

  const validSrc =
    src && src.trim().length > 0 && failedSrc !== src ? src : null;

  return (
    <div
      className={cn(
        "relative overflow-hidden",
        kind === "product" && fit === "contain"
          ? "bg-white dark:bg-[#1a221e]"
          : "bg-surface-secondary",
        ASPECT_CLASS[aspect],
        className
      )}
    >
      {validSrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={validSrc}
          alt={alt}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          onError={() => setFailedSrc(validSrc)}
          className={cn(
            "h-full w-full transition-transform duration-300",
            fit === "contain" ? "object-contain p-3" : "object-cover",
            imgClassName
          )}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center">
          <FallbackGlyph kind={kind} />
        </div>
      )}
    </div>
  );
}
