"use client";

import RouteError from "@/components/ui/RouteError";

export default function RootError({ error, reset }: { error: unknown; reset: () => void }) {
  return (
    <main className="flex min-h-[70svh] items-center justify-center">
      <RouteError error={error} retry={reset} />
    </main>
  );
}
