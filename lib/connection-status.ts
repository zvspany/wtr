export type ConnectionStatus = "online" | "offline" | "reconnecting" | "server-unreachable";

export function getConnectionFailureStatus(browserOnline: boolean): ConnectionStatus {
  return browserOnline ? "server-unreachable" : "offline";
}

export function isConnectionUnverified(status: ConnectionStatus) {
  return status !== "online";
}
