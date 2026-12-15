// Browser file download helper (SDD §9): Blob + temporary <a download>.

/**
 * Offer text as a file download.
 * @param {string} fileName Suggested file name.
 * @param {string} text File contents.
 * @param {string} [mime] MIME type.
 * @returns {boolean} True if the download was triggered, false if there is no document.
 */
export function downloadText(fileName, text, mime = 'application/json') {
  if (typeof document === 'undefined') return false;
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
