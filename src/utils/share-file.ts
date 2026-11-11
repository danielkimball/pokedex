/**
 * Hand a file to the user: the share sheet where supported (iOS), otherwise a
 * regular browser download.
 */
export async function shareOrDownload(data: BlobPart, filename: string, title: string): Promise<void> {
  const file = new File([data], filename, { type: 'application/octet-stream' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return;
    } catch {
      // Cancelled or refused — fall through to a plain download.
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
