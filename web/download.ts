import { configTrailer } from "./exe-config";
import { normalizePackageConfig } from "./package-config";

export type Manifest = {
  version: string;
  format?: string;
  name?: string;
  bytes: number;
  sha256: string;
  parts: { name: string; bytes: number; sha256: string }[];
};

const locationOf = (file: string) => new URL("./downloads/" + file, document.baseURI).href;
const hex = (bytes: ArrayBuffer) =>
  Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, "0")).join("");

export async function getManifest(): Promise<Manifest> {
  const r = await fetch(locationOf("manifest.json"), { cache: "no-store" });
  if (!r.ok) throw Error("Download not ready");
  const m = (await r.json()) as Manifest;
  if (!m.parts?.length || m.bytes > 250_000_000) throw Error("Invalid package");
  return m;
}

async function assembleCoreExe(progress: (n: number) => void): Promise<{ manifest: Manifest; core: Blob }> {
  const manifest = await getManifest();
  const buffers: ArrayBuffer[] = [];
  let total = 0;

  for (const part of manifest.parts) {
    if (!/^(?:MailAI|YosMailAI)\.part[0-9]+$/.test(part.name)) {
      throw Error("Invalid package part");
    }
    const r = await fetch(locationOf(part.name) + "?sha=" + part.sha256, { cache: "force-cache" });
    if (!r.ok) throw Error("Download failed");
    const bytes = await r.arrayBuffer();
    if (
      bytes.byteLength !== part.bytes ||
      hex(await crypto.subtle.digest("SHA-256", bytes)) !== part.sha256
    ) {
      throw Error("Integrity check failed");
    }
    buffers.push(bytes);
    total += bytes.byteLength;
    progress(Math.round((total / manifest.bytes) * 100));
  }

  if (total !== manifest.bytes) throw Error("Incomplete package");
  const core = new Blob(buffers);
  if (hex(await crypto.subtle.digest("SHA-256", await core.arrayBuffer())) !== manifest.sha256) {
    throw Error("Integrity check failed");
  }
  return { manifest, core };
}

function triggerBlobDownload(blob: Blob, filename: string): string {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 180000);
  return url;
}

/**
 * Option 1: Downloads YosMailAI! pre-configured with website email/code/allowed-sender settings
 * and returns the blob URL so Safari/Edge fallback anchors can trigger on tap.
 */
export async function downloadPersonalBot(
  input: unknown,
  progress: (n: number) => void
): Promise<string> {
  const config = normalizePackageConfig(input);
  const { core } = await assembleCoreExe(progress);
  const data = configTrailer(config);
  const blob = new Blob([core, data as BlobPart], {
    type: "application/vnd.microsoft.portable-executable",
  });
  const filename =
    config.activation_mode === "sender"
      ? "YosMailAI-Personal.exe"
      : `YosMailAI-${config.trigger_code}.exe`;
  return triggerBlobDownload(blob, filename);
}

/**
 * Option 2: Downloads the clean standalone YosMailAI-Setup.exe wizard directly,
 * allowing users to enter their email, trigger code, and token right inside the desktop wizard.
 */
export async function downloadStandaloneWizard(progress: (n: number) => void) {
  const { core } = await assembleCoreExe(progress);
  const blob = new Blob([core], {
    type: "application/vnd.microsoft.portable-executable",
  });
  triggerBlobDownload(blob, "YosMailAI-Setup.exe");
}
