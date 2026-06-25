import { apiBaseUrl } from "@/lib/data/http/http";
import { getToken } from "@/lib/auth/token";
import { csvFilename } from "./export";

// Trigger a browser download for a stored export. The server returns one of:
//  - an absolute presigned URL (MinIO) — self-authorising, download directly;
//  - a blob: URL (mock mode) — download directly;
//  - a relative /files/<key> URL (local-disk storage behind the JWT guard) —
//    fetch with the bearer token, then download the resulting blob.
export async function downloadExport(url: string, filename?: string): Promise<void> {
  const name = filename ?? deriveName(url);
  if (/^(https?:|blob:)/.test(url)) {
    triggerDownload(url, name);
    return;
  }
  const base = apiBaseUrl() ?? "";
  const token = getToken();
  const res = await fetch(`${base}${url}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error(`Téléchargement échoué: ${res.status}`);
  const objectUrl = URL.createObjectURL(await res.blob());
  try {
    triggerDownload(objectUrl, name);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function deriveName(url: string): string {
  if (url.startsWith("blob:")) return csvFilename();
  const last = url.split("?")[0].split("/").pop();
  return last && last.length > 0 ? last : csvFilename();
}

function triggerDownload(href: string, name: string): void {
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  a.click();
}
