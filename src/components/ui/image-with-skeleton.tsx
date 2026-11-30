import { useEffect, useRef, useState } from "react";
import { Loader2, ImageOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { LiquidImage } from "@/components/webgl/LiquidImage";

interface ImageWithSkeletonProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  wrapperClassName?: string;
  skeletonHeight?: string;
  /** Render interactive WebGL water/liquid ripple effect (true for showcase listings, false on detail pages). */
  liquid?: boolean;
}

export function ImageWithSkeleton({
  src,
  alt,
  className,
  wrapperClassName,
  skeletonHeight = "min-h-[180px] sm:min-h-[260px]",
  liquid = true,
  ...props
}: ImageWithSkeletonProps) {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setError(false);
    if (!liquid && imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [src, liquid]);

  if (!src) return null;

  return (
    <div className={cn("relative overflow-hidden w-full", wrapperClassName)}>
      {/* Shimmer Loading Skeleton */}
      {!loaded && !error && (
        <div
          className={cn(
            "absolute inset-0 z-10 flex flex-col items-center justify-center rounded-[inherit] overflow-hidden",
            "bg-zinc-200 dark:bg-zinc-700/80",
            skeletonHeight
          )}
        >
          {/* Shimmer sweep */}
          <div className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/50 dark:via-white/10 to-transparent animate-[skeletonShimmer_1.6s_ease-in-out_infinite]" />
          {/* Spinner */}
          <div className="relative z-10 flex flex-col items-center gap-3">
            <div className="relative flex items-center justify-center">
              <span className="absolute size-12 rounded-full bg-indigo-400/30 dark:bg-indigo-500/20 animate-ping" />
              <span className="absolute size-8 rounded-full border-2 border-indigo-400/50 dark:border-indigo-500/40 animate-[spin_2s_linear_infinite]" />
              <Loader2 className="size-5 text-indigo-500 dark:text-indigo-400 animate-spin" />
            </div>
            <span className="font-mono text-[0.62rem] uppercase tracking-[0.18em] text-zinc-500 dark:text-zinc-400">
              Loading…
            </span>
          </div>
        </div>
      )}

      {/* Image Error Fallback */}
      {error && (
        <div className={cn("flex flex-col items-center justify-center rounded-[inherit] bg-paper-tint/80 p-8 text-center text-ink-soft border border-ink/10", skeletonHeight)}>
          <ImageOff className="size-8 text-ink-soft/60" />
          <span className="mt-2 font-mono text-[0.68rem] uppercase tracking-[0.14em]">Preview unavailable</span>
        </div>
      )}

      {liquid ? (
        /* Interactive WebGL Liquid / Water Image for Home & Listing pages */
        <LiquidImage
          src={src}
          alt={alt || ""}
          className={className ?? ""}
          skeletonHeight={skeletonHeight}
          onLoad={() => setLoaded(true)}
          onError={() => {
            setLoaded(true);
            setError(true);
          }}
        />
      ) : (
        /* Crisp static image without WebGL distortion for clicked detail pages */
        <img
          ref={imgRef}
          src={src}
          alt={alt || ""}
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => {
            setLoaded(true);
            setError(true);
          }}
          className={cn(
            "block w-full h-auto object-contain transition-opacity duration-300",
            loaded && !error ? "opacity-100" : "opacity-0",
            className
          )}
          {...props}
        />
      )}
    </div>
  );
}
