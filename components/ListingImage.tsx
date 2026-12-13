"use client";

import { useEffect, useRef, useState } from "react";

function ListingImageInner({
  src,
  alt,
  className = "",
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  // onError bisa terlewat bila gambar gagal sebelum hydration, jadi cek ulang setelah mount.
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth === 0) setFailed(true);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex h-full w-full items-center justify-center bg-well px-3 text-center text-sm text-ink-10 ${className}`}
      >
        {alt}
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={imgRef}
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      className={`h-full w-full object-cover ${className}`}
    />
  );
}

// Menampilkan foto properti. Jika file belum ada, tampilkan placeholder abu-abu.
// key={src} memastikan state error di-reset saat URL gambar berubah (misal setelah upload baru).
export default function ListingImage({
  src,
  alt,
  className = "",
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  return <ListingImageInner key={src} src={src} alt={alt} className={className} />;
}
