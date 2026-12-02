/**
 * Control characters other than newline and tab: noise that only makes the
 * stored text harder to read and to highlight.
 */
// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]/g;

/**
 * Cleans extracted text before it is stored (spec section 10.4).
 *
 * The first step is not cosmetic: PDFs regularly carry NUL bytes, and
 * PostgreSQL rejects them outright in a `text` column with
 * `invalid byte sequence for encoding "UTF8": 0x00`, failing the whole
 * extraction for a document that is otherwise perfectly readable.
 */
export function normalizeExtractedText(raw: string, maxChars: number): string {
  // eslint-disable-next-line no-control-regex
  const withoutNulls = raw.replace(/\x00/g, '');

  const withoutControls = withoutNulls.replace(CONTROL_CHARACTERS, '');

  const tidied = withoutControls
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\r?\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return tidied.length > maxChars ? tidied.slice(0, maxChars) : tidied;
}
