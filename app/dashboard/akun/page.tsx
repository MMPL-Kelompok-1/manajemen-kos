import { Suspense } from "react";
import ChangePasswordForm from "@/components/auth/ChangePasswordForm";
import DashboardSkeleton from "@/components/dashboard/DashboardSkeleton";
import { DefinitionList } from "@/components/ui/DefinitionList";
import { requireUserDashboard } from "@/lib/user-dashboard";

export default function DashboardAkunPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const { account } = await requireUserDashboard();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-section">Akun</h1>
        <p className="mt-1.5 text-sm text-ink-11">Informasi profil dan keamanan akun Anda.</p>
      </div>

      <section aria-labelledby="profil-penghuni" className="surface-raised p-5 sm:p-6">
        <h2 id="profil-penghuni" className="text-title">
          Profil penghuni
        </h2>
        <DefinitionList
          className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3"
          items={[
            { label: "Nama lengkap", value: account.name },
            { label: "Email", value: account.email },
            { label: "Nomor HP", value: account.phone },
          ]}
        />
      </section>

      <ChangePasswordForm />
    </div>
  );
}
