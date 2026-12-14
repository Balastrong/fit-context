import { Toaster } from "@/components/ui/sonner";

import { AppHeader } from "./components/AppHeader.tsx";
import { useRunStatsApp } from "./hooks/useRunStatsApp.ts";
import { RunActionsCard } from "./components/RunActionsCard.tsx";
import { RunResultPanel } from "./components/RunResultPanel.tsx";

export function App() {
  const app = useRunStatsApp();

  return (
    <div className="relative min-h-svh">
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-96 bg-linear-to-b from-primary/10 to-transparent" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-[max(2rem,env(safe-area-inset-top))]">
        <AppHeader />

        <RunActionsCard
          selection={app.selection}
          fetching={app.fetching}
          onSelect={app.selectRun}
        />
        <RunResultPanel
          selection={app.selection}
          result={app.result}
          fetching={app.fetching}
          error={app.hasRunError}
          onSelect={app.selectRun}
          onCopy={app.copyText}
        />
      </main>
      <Toaster position="bottom-right" richColors closeButton />
    </div>
  );
}
