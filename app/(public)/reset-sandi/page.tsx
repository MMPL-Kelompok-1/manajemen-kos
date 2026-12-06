import { Suspense } from "react";
import ResetPasswordForm from "@/components/auth/ResetPasswordForm";

type Props = { searchParams: Promise<{ token?: string }> };

export default function ResetSandiPage(props: Props) {
  return (
    <Suspense fallback={<div className="min-h-[70svh]" />}>
      <ResetContent {...props} />
    </Suspense>
  );
}

async function ResetContent({ searchParams }: Props) {
  const { token } = await searchParams;
  return <ResetPasswordForm token={token ?? ""} />;
}
