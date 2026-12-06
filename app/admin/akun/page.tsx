import { Suspense } from "react";
import { redirect } from "next/navigation";
import ChangePasswordForm from "@/components/auth/ChangePasswordForm";
import { DefinitionList } from "@/components/ui/DefinitionList";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export default function AdminAkunPage() {
  return (
    <Suspense fallback={<AdminAkunSkeleton />}>
      <AdminAkunContent />
    </Suspense>
  );
}

async function AdminAkunContent() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "owner") redirect("/dashboard");

  const owner = await prisma.user.findUnique({
    where: { id: session.id },
    select: { name: true, email: true, phone: true },
  });
  if (!owner) redirect("/login");

  return (
    <div className="mx-auto max-w-[900px] space-y-6 px-5 py-6 pb-12 md:px-6 md:py-8">
      <div>
        <h1 className="text-section">Akun pemilik</h1>
        <p className="mt-1.5 text-sm text-ink-11">Informasi profil pemilik dan pengaturan kata sandi.</p>
      </div>

      <section aria-labelledby="profil-pemilik" className="surface-raised p-5 sm:p-6">
        <h2 id="profil-pemilik" className="text-title">
          Profil pemilik
        </h2>
        <DefinitionList
          className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3"
          items={[
            { label: "Nama", value: owner.name },
            { label: "Email", value: owner.email },
            { label: "Nomor HP", value: owner.phone },
          ]}
        />
      </section>

      <ChangePasswordForm />
    </div>
  );
}

function AdminAkunSkeleton() {
  return (
    <div role="status" className="mx-auto max-w-[900px] space-y-6 px-5 py-6 pb-12 md:px-6 md:py-8">
      <span className="sr-only">Memuat…</span>
      <span className="skeleton h-7 w-40" />
      <div className="surface-raised space-y-3 p-6">
        <span className="skeleton h-6 w-36" />
        <span className="skeleton h-16 w-full" />
      </div>
      <div className="surface-raised space-y-3 p-6">
        <span className="skeleton h-6 w-36" />
        <span className="skeleton h-40 w-full" />
      </div>
    </div>
  );
}
