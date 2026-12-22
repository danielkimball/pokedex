/**
 * Hand a file to the user: the share sheet where supported (iOS), otherwise a
 * regular browser download. Resolves false if they closed the share sheet.
 */
export async function shareOrDownload(data: BlobPart, filename: string, title: string): Promise<boolean> {
  const file = new File([data], filename, { type: 'application/octet-stream' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return true;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return false;
      // Refused (for example outside a tap): fall through to a plain download.
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}
