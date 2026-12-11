// Splits long text into pages for embeds with Previous/Next buttons.
// Used by /5v and /hadith.

/** Characters per page: about one screen. (Discord allows up to 4096.) */
export const defaultPageSize = 1500

/**
 * Splits text into pages of at most pageSize characters, at paragraph
 * boundaries where possible, then at sentence boundaries, then between words.
 */
export default function paginate(text: string, pageSize = defaultPageSize) {
  const pages = [] as string[]
  let current = ""
  const add = (piece: string, separator: string) => {
    if (current && current.length + separator.length + piece.length > pageSize) {
      pages.push(current)
      current = piece
    } else {
      current = current ? current + separator + piece : piece
    }
  }

  for (const paragraph of text.split(/\n{2,}/)) {
    if (paragraph.length <= pageSize) {
      add(paragraph, "\n\n")
      continue
    }
    let separator = "\n\n"
    for (const sentence of paragraph.split(/(?<=[.!?؟۔])\s+/)) {
      if (sentence.length <= pageSize) {
        add(sentence, separator)
        separator = " "
        continue
      }
      // A sentence longer than a page (Arabic often has no full stops):
      // split between words, and cut a word only if it alone is too long.
      for (const word of sentence.split(/\s+/)) {
        for (let i = 0; i < word.length; i += pageSize) {
          add(word.slice(i, i + pageSize), separator)
          separator = " "
        }
      }
    }
  }
  if (current) {
    pages.push(current)
  }
  return pages
}
