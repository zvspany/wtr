"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";

export function ServiceWorkerRegister() {
  const { t } = useI18n();
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [isApplyingUpdate, setIsApplyingUpdate] = useState(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;

    let activeRegistration: ServiceWorkerRegistration | null = null;
    let installingWorker: ServiceWorker | null = null;
    const handleWorkerStateChange = () => {
      if (installingWorker?.state === "installed" && navigator.serviceWorker.controller) {
        setUpdateAvailable(true);
      }
    };
    const handleUpdateFound = () => {
      if (!activeRegistration?.installing) return;
      installingWorker?.removeEventListener("statechange", handleWorkerStateChange);
      installingWorker = activeRegistration.installing;
      installingWorker.addEventListener("statechange", handleWorkerStateChange);
    };

    navigator.serviceWorker
      .register("/sw.js")
      .then((nextRegistration) => {
        activeRegistration = nextRegistration;
        setRegistration(nextRegistration);
        if (nextRegistration.waiting && navigator.serviceWorker.controller) setUpdateAvailable(true);
        nextRegistration.addEventListener("updatefound", handleUpdateFound);
        return nextRegistration.update();
      })
      .catch(() => undefined);

    return () => {
      activeRegistration?.removeEventListener("updatefound", handleUpdateFound);
      installingWorker?.removeEventListener("statechange", handleWorkerStateChange);
    };
  }, []);

  function applyUpdate() {
    const waitingWorker = registration?.waiting;
    if (!waitingWorker) {
      setUpdateAvailable(false);
      return;
    }

    setIsApplyingUpdate(true);
    navigator.serviceWorker.addEventListener("controllerchange", () => window.location.reload(), { once: true });
    waitingWorker.postMessage({ type: "SKIP_WAITING" });
  }

  if (!updateAvailable) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-4 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] z-[70] mx-auto flex max-w-md items-center gap-3 rounded-panel border border-border/70 bg-surface-raised p-3 shadow-card md:inset-x-auto md:bottom-6 md:right-6 md:mx-0"
    >
      <div className="rounded-control bg-accent/10 p-2 text-accent">
        <RefreshCw className="size-4" aria-hidden="true" />
      </div>
      <p className="min-w-0 flex-1 text-sm font-medium">{t("pwa.updateAvailable")}</p>
      <Button className="shrink-0 px-3 py-2" disabled={isApplyingUpdate} onClick={applyUpdate}>
        {isApplyingUpdate ? t("pwa.updating") : t("pwa.refresh")}
      </Button>
    </div>
  );
}
