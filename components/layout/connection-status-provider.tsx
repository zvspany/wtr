"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getConnectionFailureStatus, isConnectionUnverified, type ConnectionStatus } from "@/lib/connection-status";

const HEALTH_TIMEOUT_MS = 5_000;
const RETRY_INTERVAL_MS = 30_000;

interface ConnectionStatusContextValue {
  status: ConnectionStatus;
  isUnverified: boolean;
  retryConnection: () => Promise<boolean>;
}

const ConnectionStatusContext = createContext<ConnectionStatusContextValue | null>(null);

export function ConnectionStatusProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<ConnectionStatus>("online");
  const statusRef = useRef<ConnectionStatus>("online");
  const activeCheckRef = useRef<Promise<boolean> | null>(null);

  const checkConnection = useCallback(
    (refreshData: boolean) => {
      if (activeCheckRef.current) return activeCheckRef.current;

      const check = (async () => {
        if (!navigator.onLine) {
          setStatus("offline");
          return false;
        }

        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);
        try {
          const response = await fetch(`/api/health?time=${Date.now()}`, {
            cache: "no-store",
            signal: controller.signal,
          });
          if (!response.ok) throw new Error("Health check failed.");

          if (refreshData) {
            setStatus("reconnecting");
            await queryClient.invalidateQueries({ refetchType: "none" });
            await queryClient.refetchQueries({ type: "active" });
          }
          setStatus("online");
          return true;
        } catch {
          setStatus(getConnectionFailureStatus(navigator.onLine));
          return false;
        } finally {
          window.clearTimeout(timeout);
        }
      })().finally(() => {
        activeCheckRef.current = null;
      });

      activeCheckRef.current = check;
      return check;
    },
    [queryClient],
  );

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    const handleOffline = () => setStatus("offline");
    const handleOnline = () => void checkConnection(true);
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible" && statusRef.current !== "online") void checkConnection(true);
    };

    void checkConnection(false);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [checkConnection]);

  useEffect(() => {
    if (status === "online") return;
    const interval = window.setInterval(() => void checkConnection(true), RETRY_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [checkConnection, status]);

  const value = useMemo(
    () => ({ status, isUnverified: isConnectionUnverified(status), retryConnection: () => checkConnection(true) }),
    [checkConnection, status],
  );

  return <ConnectionStatusContext.Provider value={value}>{children}</ConnectionStatusContext.Provider>;
}

export function useConnectionStatus() {
  const context = useContext(ConnectionStatusContext);
  if (!context) throw new Error("useConnectionStatus must be used within ConnectionStatusProvider.");
  return context;
}
