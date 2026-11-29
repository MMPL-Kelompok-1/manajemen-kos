import type { ReactNode } from "react";

export type RoomFormValues = {
  roomNumber: string;
  name: string;
  area: string;
  price: string;
  gender: string;
  roomSize: string;
  bathroom: string;
  description: string;
  facilities: string;
};

export type RoomFormFieldKey = keyof RoomFormValues;
export type RoomFormErrors = Partial<Record<RoomFormFieldKey, string>>;

export const HARGA_MAKS = 100_000_000;

export function parsePrice(text: string): number | null {
  const digits = text.replace(/[^\d]/g, "");
  return digits ? Number(digits) : null;
}

export function parseFacilities(text: string): string[] {
  return [...new Set(text.split(",").map((item) => item.trim()).filter(Boolean))];
}

export function validateRoomField(field: RoomFormFieldKey, values: RoomFormValues): string | undefined {
  const v = values[field].trim();
  switch (field) {
    case "roomNumber":
      if (!v) return "Isi nomor kamar.";
      if (v.length > 20) return "Maksimal 20 karakter.";
      return;
    case "name":
      if (!v) return "Isi nama atau tipe kamar.";
      if (v.length > 80) return "Maksimal 80 karakter.";
      return;
    case "area":
      if (!v) return "Isi area atau lantai.";
      if (v.length > 120) return "Maksimal 120 karakter.";
      return;
    case "price": {
      const price = parsePrice(v);
      if (!v) return "Isi harga per bulan.";
      if (price === null || price <= 0) return "Harga harus angka lebih dari 0.";
      if (price > HARGA_MAKS) return "Maksimal Rp 100.000.000.";
      return;
    }
    case "roomSize":
      if (v.length > 20) return "Maksimal 20 karakter.";
      return;
    case "description":
      if (v.length > 2000) return "Maksimal 2000 karakter.";
      return;
    case "facilities": {
      const list = parseFacilities(v);
      if (list.length > 30) return "Maksimal 30 fasilitas.";
      if (list.some((item) => item.length > 40)) return "Setiap fasilitas maksimal 40 karakter.";
      return;
    }
    default:
      return;
  }
}

export function validateAllRoomFields(values: RoomFormValues): RoomFormErrors {
  const errors: RoomFormErrors = {};
  for (const field of Object.keys(values) as RoomFormFieldKey[]) {
    const message = validateRoomField(field, values);
    if (message) errors[field] = message;
  }
  return errors;
}

export function RoomFormField({
  idPrefix,
  label,
  field,
  error,
  hint,
  optional = false,
  children,
}: {
  idPrefix: string;
  label: string;
  field: string;
  error?: string;
  hint?: string;
  optional?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={`${idPrefix}-${field}`} className="field-label">
        {label}
        {optional && <span className="text-meta"> (opsional)</span>}
      </label>
      {children}
      {error ? (
        <p id={`${idPrefix}-${field}-error`} className="field-error">
          {error}
        </p>
      ) : (
        hint && <p className="field-hint">{hint}</p>
      )}
    </div>
  );
}
