"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Trash2, X } from "lucide-react";
import RoomPhotosInput from "@/components/admin/RoomPhotosInput";
import {
  RoomFormField,
  parseFacilities,
  parsePrice,
  validateAllRoomFields,
  validateRoomField,
  type RoomFormErrors,
  type RoomFormFieldKey,
  type RoomFormValues,
} from "@/components/admin/roomForm";
import Notice from "@/components/ui/Notice";
import { useFocusTrap } from "@/components/ui/useFocusTrap";
import type { RoomManagementData } from "@/lib/data";
import { errorMessage, requestJson } from "@/lib/client/http";

type RoomUnit = RoomManagementData["units"][number];
type RawStatus = RoomUnit["rawStatus"];

export default function EditRoomDialog({
  unit,
  onClose,
}: {
  unit: RoomUnit;
  onClose: () => void;
}) {
  const router = useRouter();
  const panelRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState<RoomFormValues>({
    roomNumber: unit.number,
    name: unit.type,
    area: unit.area,
    price: String(unit.price),
    gender: unit.gender,
    roomSize: unit.roomSize,
    bathroom: unit.bathroom,
    description: unit.description,
    facilities: unit.facilities.join(", "),
  });
  const [status, setStatus] = useState<RawStatus>(unit.rawStatus);
  const [photos, setPhotos] = useState<string[]>(unit.photos);
  const [errors, setErrors] = useState<RoomFormErrors>({});
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);
  const [apiError, setApiError] = useState("");

  const close = () => {
    if (!busy) onClose();
  };
  useFocusTrap(panelRef, true, close);

  function set(field: RoomFormFieldKey, value: string) {
    setValues((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: validateRoomField(field, { ...values, [field]: value }) }));
    }
  }

  function blur(field: RoomFormFieldKey) {
    setErrors((prev) => ({ ...prev, [field]: validateRoomField(field, values) }));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const found = validateAllRoomFields(values);
    setErrors(found);
    const firstInvalid = (Object.keys(found) as RoomFormFieldKey[])[0];
    if (firstInvalid) {
      formRef.current?.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus();
      return;
    }

    setBusy("save");
    setApiError("");
    const t = (s: string) => s.trim() || undefined;
    try {
      await requestJson(`/api/admin/rooms/${unit.id}`, "PATCH", {
        roomNumber: values.roomNumber.trim(),
        name: values.name.trim(),
        area: values.area.trim(),
        price: parsePrice(values.price),
        gender: t(values.gender),
        roomSize: t(values.roomSize),
        bathroom: t(values.bathroom),
        description: t(values.description),
        facilities: parseFacilities(values.facilities),
        photos,
        status,
      });
      onClose();
      router.refresh();
    } catch (err) {
      setApiError(errorMessage(err, "Perubahan kamar gagal disimpan."));
      setBusy(null);
    }
  }

  async function handleDelete() {
    if (!window.confirm(`Hapus kamar ${unit.number}? Tindakan ini tidak dapat dibatalkan.`)) return;
    setBusy("delete");
    setApiError("");
    try {
      await requestJson(`/api/admin/rooms/${unit.id}`, "DELETE");
      onClose();
      router.refresh();
    } catch (err) {
      setApiError(errorMessage(err, "Kamar gagal dihapus."));
      setBusy(null);
    }
  }

  const fieldProps = (field: RoomFormFieldKey) => ({
    id: `edit-room-${field}`,
    name: field,
    value: values[field],
    onBlur: () => blur(field),
    "aria-invalid": errors[field] ? true : undefined,
    "aria-describedby": errors[field] ? `edit-room-${field}-error` : undefined,
    className: "field",
  });

  return (
    <div className="fixed inset-0 z-100 flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="animate-fade-in fixed inset-0 backdrop-blur-[2px]"
        style={{ background: "var(--backdrop)" }}
        onClick={close}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-room-title"
        className="surface-overlay animate-modal-in relative flex max-h-[92svh] w-full max-w-[620px] flex-col rounded-b-none rounded-t-[14px] sm:rounded-container"
      >
        <div className="flex shrink-0 items-start justify-between gap-4 px-5 pb-4 pt-5">
          <div>
            <h2 id="edit-room-title" className="text-title">
              Edit kamar {unit.number}
            </h2>
            <p className="mt-1 text-sm text-ink-11">
              Perbarui detail, foto, tarif, atau status ketersediaan kamar.
            </p>
          </div>
          <button
            type="button"
            onClick={close}
            disabled={busy !== null}
            className="btn btn-ghost btn-icon btn-sm -mr-1 -mt-1 max-sm:hidden"
            aria-label="Tutup"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <form ref={formRef} noValidate onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex flex-col gap-4 overflow-y-auto px-5 pb-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <RoomFormField idPrefix="edit-room" label="Nomor kamar" field="roomNumber" error={errors.roomNumber}>
                <input
                  {...fieldProps("roomNumber")}
                  data-autofocus
                  required
                  maxLength={20}
                  onChange={(e) => set("roomNumber", e.target.value)}
                />
              </RoomFormField>
              <RoomFormField idPrefix="edit-room" label="Harga per bulan (Rp)" field="price" error={errors.price}>
                <input
                  {...fieldProps("price")}
                  required
                  inputMode="numeric"
                  onChange={(e) => set("price", e.target.value)}
                />
              </RoomFormField>
              <RoomFormField idPrefix="edit-room" label="Status kamar" field="status">
                <select
                  id="edit-room-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as RawStatus)}
                  className="field"
                >
                  <option value="available">Siap huni</option>
                  <option value="occupied">Terisi</option>
                  <option value="maintenance">Perawatan</option>
                </select>
              </RoomFormField>
            </div>

            <RoomFormField idPrefix="edit-room" label="Nama atau tipe kamar" field="name" error={errors.name}>
              <input
                {...fieldProps("name")}
                required
                maxLength={80}
                onChange={(e) => set("name", e.target.value)}
              />
            </RoomFormField>

            <RoomFormField idPrefix="edit-room" label="Area atau lantai" field="area" error={errors.area}>
              <input
                {...fieldProps("area")}
                required
                maxLength={120}
                onChange={(e) => set("area", e.target.value)}
              />
            </RoomFormField>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <RoomFormField idPrefix="edit-room" label="Penghuni" field="gender" optional>
                <select {...fieldProps("gender")} onChange={(e) => set("gender", e.target.value)}>
                  <option value="">Tidak ditentukan</option>
                  <option value="Putra">Putra</option>
                  <option value="Putri">Putri</option>
                  <option value="Campur">Campur</option>
                </select>
              </RoomFormField>
              <RoomFormField idPrefix="edit-room" label="Ukuran" field="roomSize" error={errors.roomSize} optional>
                <input
                  {...fieldProps("roomSize")}
                  maxLength={20}
                  onChange={(e) => set("roomSize", e.target.value)}
                />
              </RoomFormField>
              <RoomFormField idPrefix="edit-room" label="Kamar mandi" field="bathroom" optional>
                <select {...fieldProps("bathroom")} onChange={(e) => set("bathroom", e.target.value)}>
                  <option value="">Tidak ditentukan</option>
                  <option value="Dalam">Dalam</option>
                  <option value="Luar">Luar</option>
                </select>
              </RoomFormField>
            </div>

            <RoomFormField
              idPrefix="edit-room"
              label="Fasilitas"
              field="facilities"
              error={errors.facilities}
              hint="Pisahkan dengan koma."
              optional
            >
              <input
                {...fieldProps("facilities")}
                onChange={(e) => set("facilities", e.target.value)}
              />
            </RoomFormField>

            <RoomFormField idPrefix="edit-room" label="Deskripsi" field="description" error={errors.description} optional>
              <textarea
                {...fieldProps("description")}
                rows={3}
                maxLength={2000}
                className="field resize-none"
                onChange={(e) => set("description", e.target.value)}
              />
            </RoomFormField>

            <RoomPhotosInput
              id="edit-room-photos"
              photos={photos}
              onChange={setPhotos}
              disabled={busy !== null}
            />

            {apiError && <Notice tone="red">{apiError}</Notice>}
          </div>

          <div className="hairline-t flex shrink-0 flex-col-reverse gap-2 px-5 py-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={handleDelete}
              disabled={busy !== null}
              className="btn btn-ghost text-red-11"
            >
              <Trash2 size={14} aria-hidden="true" />
              {busy === "delete" ? "Menghapus…" : "Hapus kamar"}
            </button>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <button type="button" onClick={close} disabled={busy !== null} className="btn btn-secondary">
                Batal
              </button>
              <button type="submit" disabled={busy !== null} className="btn btn-primary">
                {busy === "save" ? "Menyimpan…" : "Simpan perubahan"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
