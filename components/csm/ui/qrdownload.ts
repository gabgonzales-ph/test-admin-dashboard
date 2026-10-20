import type { Office } from "../shared";

// Public bucket: media/csm/qr/<office slug>.png
const QR_BASE = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/media/csm/qr`;

/**
 * Fetches the QR PNG for each office and downloads it:
 * one office -> <slug>.png, several -> one ZIP.
 * Offices with no file are returned in `missing`. Throws if none were found.
 */
export async function downloadQrs(offices: Office[]): Promise<{ missing: string[] }> {
  const chosen = [...offices].sort((a, b) => a.slug.localeCompare(b.slug));

  const results = await Promise.all(
    chosen.map(async (o) => {
      try {
        const res = await fetch(`${QR_BASE}/${encodeURIComponent(o.slug)}.png`);
        const blob = res.ok ? await res.blob() : null;
        if (!blob || !blob.type.startsWith("image/")) return { o, blob: null };
        return { o, blob };
      } catch {
        return { o, blob: null };
      }
    })
  );

  const found = results.filter((r): r is { o: Office; blob: Blob } => r.blob !== null);
  const missing = results.filter((r) => r.blob === null).map((r) => r.o.name);

  if (found.length === 0) throw new Error("No QR files found for the selected offices.");

  let blob: Blob;
  let filename: string;
  if (found.length === 1) {
    blob = found[0].blob;
    filename = `${found[0].o.slug}.png`;
  } else {
    const { default: JSZip } = await import("jszip");
    const zip = new JSZip();
    found.forEach((r) => zip.file(`${r.o.slug}.png`, r.blob));
    blob = await zip.generateAsync({ type: "blob" });
    filename = `CSM_QR_${found.length}_offices.zip`;
  }

  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(a.href);

  return { missing };
}