import Link from "next/link";
import { Compass } from "lucide-react";
import EmptyState from "@/components/ui/EmptyState";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70svh] w-full max-w-[800px] items-center justify-center px-5 py-12 md:px-6">
      <div className="w-full">
        <EmptyState
          icon={Compass}
          headingLevel="h1"
          title="Halaman tidak ditemukan"
          description="Tautan yang kamu buka mungkin sudah berubah atau tidak tersedia."
          action={
            <Link href="/" className="btn btn-primary">
              Kembali ke beranda
            </Link>
          }
        />
      </div>
    </main>
  );
}
