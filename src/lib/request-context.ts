import { headers } from "next/headers";

export interface ClientContext {
  isMobile: boolean;
  isLocalhost: boolean;
  host: string;
}

const MOBILE_UA_REGEX =
  /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i;

export function detectMobileFromUserAgent(ua: string): boolean {
  return MOBILE_UA_REGEX.test(ua);
}

export function isLoopbackAddress(value: string | null): boolean {
  if (!value) return false;
  const cleaned = value.split(",")[0].trim().toLowerCase();
  const hostOnly = cleaned.replace(/:\d+$/, "");
  return (
    hostOnly === "localhost" ||
    hostOnly === "127.0.0.1" ||
    hostOnly === "::1" ||
    hostOnly === "[::1]" ||
    hostOnly === "::ffff:127.0.0.1"
  );
}

export async function getClientContext(): Promise<ClientContext> {
  const h = await headers();
  const ua = h.get("user-agent") || "";
  const host = h.get("host") || "";
  const forwardedFor = h.get("x-forwarded-for");
  const realIp = h.get("x-real-ip");

  const isMobile = detectMobileFromUserAgent(ua);

  // Must be accessed via localhost / 127.0.0.1 AND not forwarded from a remote LAN/WAN IP
  const hostIsLoopback = isLoopbackAddress(host);
  const ipIsRemote =
    (forwardedFor && !isLoopbackAddress(forwardedFor)) ||
    (realIp && !isLoopbackAddress(realIp));

  const isLocalhost = hostIsLoopback && !ipIsRemote && !isMobile;

  return { isMobile, isLocalhost, host };
}
