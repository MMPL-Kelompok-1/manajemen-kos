"use client";

import { useState, type ChangeEvent } from "react";
import { Upload, X } from "lucide-react";
import { errorMessage, postFormData } from "@/lib/client/http";

const MAX_PHOTOS = 10;

export default function RoomPhotosInput({
  id,
  photos,
  onChange,
  disabled = false,
}: {
  id: string;
  photos: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;

    if (photos.length + files.length > MAX_PHOTOS) {
      setError(`Maksimal ${MAX_PHOTOS} foto per kamar.`);
      return;
    }

    setUploading(true);
    setError("");
    try {
      const uploaded: string[] = [];
      for (const file of files) {
        const formData = new FormData();
        formData.append("file", file);
        const res = await postFormData<{ url: string }>("/api/admin/uploads/room-photo", formData);
        if (res.url) uploaded.push(res.url);
      }
      onChange([...new Set([...photos, ...uploaded])]);
    } catch (err) {
      setError(errorMessage(err, "Gagal mengunggah foto kamar."));
    } finally {
      setUploading(false);
    }
  }

  function removePhoto(index: number) {
    onChange(photos.filter((_, i) => i !== index));
  }

  return (
    <div className="min-w-0">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="field-label">
          Foto kamar <span className="text-meta">(opsional, maks. {MAX_PHOTOS} foto)</span>
        </label>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <label
          htmlFor={id}
          className={`btn btn-secondary btn-sm ${disabled || uploading || photos.length >= MAX_PHOTOS ? "pointer-events-none opacity-60" : "cursor-pointer"}`}
        >
          <Upload size={14} aria-hidden="true" />
          {uploading ? "Mengunggah…" : "Tambah foto"}
        </label>
        <input
          id={id}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          disabled={disabled || uploading || photos.length >= MAX_PHOTOS}
          onChange={handleFiles}
          className="sr-only"
        />
        <span className="text-meta">{photos.length} / {MAX_PHOTOS} foto</span>
      </div>

      {photos.length > 0 && (
        <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {photos.map((url, index) => (
            <li
              key={`${url}-${index}`}
              className="group relative aspect-[4/3] overflow-hidden rounded-control border border-line bg-well"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={`Foto kamar ${index + 1}`} className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => removePhoto(index)}
                disabled={disabled || uploading}
                aria-label={`Hapus foto ${index + 1}`}
                className="btn btn-secondary btn-icon btn-sm absolute right-1 top-1 size-6"
              >
                <X size={12} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {error && <p className="field-error">{error}</p>}
    </div>
  );
}
