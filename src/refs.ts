/**
 *  Copyright (C) 2024 Louka Ménard Blondin
 *
 *  This program is free software: you can redistribute it and/or modify
 *  it under the terms of the GNU Affero General Public License as published by
 *  the Free Software Foundation, either version 3 of the License, or
 *  (at your option) any later version.
 *
 *  This program is distributed in the hope that it will be useful,
 *  but WITHOUT ANY WARRANTY; without even the implied warranty of
 *  MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 *  GNU Affero General Public License for more details.
 *
 *  You should have received a copy of the GNU Affero General Public License
 *  along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

// Plain-text trigger. Any message that mentions the Quran gets every
// chapter:verse reference in it looked up, wherever it appears:
//   "Quran 1:1", "i want to show u in quran 33:33",
//   "quran 2:255 and 3:5", "Quran 1:1 ur" (adds Urdu; Arabic and English are always shown),
//   "Quran 2:255 5v" (Five Volume Commentary, with page buttons).
// Messages that don't mention the Quran are ignored, so times like "10:30"
// in normal chat never trigger it. References right after a Bible book
// ("Mark 15:37", "1 John 4:8", "Gen. 1:1") are skipped too.
const mentionsQuran = /\bqur'?[aā]n\b/i
const verseRef =
  /\b(\d{1,3})\s*:\s*(\d{1,3})(?!\d)(?:\s*-\s*(\d{1,3})(?!\d))?((?:\s+(?:en|ar|ur|5v)\b)*)(?!\s*(?:am|pm)\b)/gi

// Bible books and their common abbreviations. Short abbreviations that are
// also ordinary English words ("is", "am", "job" is kept since it's the book)
// are left out on purpose.
const bibleBooks = [
  "genesis", "gen", "gn", "exodus", "exod", "ex", "leviticus", "lev", "numbers", "num",
  "deuteronomy", "deut", "dt", "joshua", "josh", "judges", "judg", "ruth",
  "samuel", "sam", "kings", "kgs", "chronicles", "chron", "chr", "ezra", "nehemiah", "neh",
  "esther", "esth", "job", "psalms?", "pss?", "proverbs", "prov", "ecclesiastes", "eccl?",
  "song of (?:songs|solomon)", "songs", "isaiah", "isa", "jeremiah", "jer",
  "lamentations", "lam", "ezekiel", "ezek", "daniel", "dan", "hosea", "hos", "joel",
  "amos", "obadiah", "obad", "jonah", "jon", "micah", "mic", "nahum", "nah",
  "habakkuk", "hab", "zephaniah", "zeph", "haggai", "hag", "zechariah", "zech",
  "malachi", "mal", "matthew", "matt?", "mark", "mk", "mrk", "luke", "lk", "john", "jn",
  "acts", "romans", "rom", "corinthians", "cor", "galatians", "gal", "ephesians", "eph",
  "philippians", "phil", "colossians", "col", "thessalonians", "thess", "timothy", "tim",
  "titus", "philemon", "phlm", "hebrews", "heb", "james", "jas", "peter", "pet",
  "jude", "revelations?", "rev",
]
// The text just before a reference ends with a book name, maybe numbered
// ("1 John", "II Kings") and maybe abbreviated with a dot ("Gen.").
const bibleBookBefore = new RegExp(
  `(?:^|[^\\p{L}])(?:(?:[1-3]|i{1,3})\\s*)?(?:${bibleBooks.join("|")})\\.?\\s*(?:chapter\\s*)?$`,
  "iu"
)

// Discord allows 10 embeds per message; keep replies readable.
export const maxRefsPerMessage = 5

/**
 * Finds the Quran references in a message, as "chapter:verse[-verse]" mapped
 * to the translations asked for. Empty when the message doesn't mention the
 * Quran.
 */
export function findQuranRefs(content: string) {
  const refs = new Map<string, string[]>()
  if (!mentionsQuran.test(content)) {
    return refs
  }
  for (const match of content.matchAll(verseRef)) {
    const [, chapter, verse, range, langs] = match
    if (bibleBookBefore.test(content.slice(0, match.index))) {
      continue
    }
    const query = `${chapter}:${verse}${range ? `-${range}` : ""}`
    const translations = [
      "en",
      ...langs.trim().toLowerCase().split(/\s+/).filter(Boolean),
    ]
    if (!refs.has(query)) {
      refs.set(query, translations)
    }
    if (refs.size === maxRefsPerMessage) {
      break
    }
  }
  return refs
}

// Plain-text hadith trigger: a collection name followed by a number,
// anywhere in a message:
//   "Bukhari 7", "sahih bukhari 6594 ur", "abu dawud:1", "Bukhari hadith 7",
//   "Muslim 2937a" (sunnah.com numbering, letters included).
// "Muslim" and "Malik" are also ordinary words and names ("Muslim 5 years"),
// so inside a sentence they need a colon, a letter, or a word like "hadith":
// "Muslim:8", "Muslim 2937a", "Muslim hadith 8", "Sahih Muslim 8".
// A message that is nothing but the reference ("Muslim 8 ur") always counts.
const hadithBooks = [
  "(?:sahih\\s+)?(?:al[-\\s]?)?bukh[aā]ri",
  "sahih\\s+muslim",
  "muslim",
  "(?:sunan\\s+)?ab[iu]\\s*da(?:wu|oo|u)d",
  "(?:jami`?'?\\s*)?(?:at[-\\s]?)?tirmidh?i",
  "(?:sunan\\s+)?(?:an[-\\s]?)?nasa'?a?i",
  "(?:sunan\\s+)?ibn[-\\s]*e?[-\\s]*majah?",
  "muwatt?a(?:\\s+(?:imam\\s+)?malik)?",
  "malik",
  "(?:40\\s+hadith\\s+)?(?:an[-\\s]?)?nawawi",
  "(?:hadith\\s+)?qudsi",
  "dehlawi",
]
const hadithRef = new RegExp(
  `(?<![\\p{L}])(${hadithBooks.join("|")})` + // collection
    `(\\s*:\\s*|,?\\s+(?:hadith|no\\.?|number|#)\\s*|\\s*#\\s*|\\s+)` + // separator
    `(\\d{1,5})([a-z])?(?![\\p{L}\\d])` + // number, maybe with a letter
    `((?:\\s+(?:en|ar|ur)\\b)*)`, // extra languages
  "giu"
)

/** Collection id (as in api/Hadith.ts) for a matched collection name. */
function hadithCollectionId(name: string) {
  const n = name.toLowerCase()
  if (n.includes("bukh")) return "bukhari"
  if (n.includes("muslim")) return "muslim"
  if (/da(?:wu|oo|u)d$/.test(n)) return "abudawud"
  if (n.includes("tirmid")) return "tirmidhi"
  if (n.includes("nasa")) return "nasai"
  if (n.includes("maja")) return "ibnmajah"
  if (n.includes("muwat") || n.includes("malik")) return "malik"
  if (n.includes("nawawi")) return "nawawi"
  if (n.includes("qudsi")) return "qudsi"
  return "dehlawi"
}

/**
 * Finds the hadith references in a message, as "collection:number" mapped to
 * the languages asked for. At most `limit` of them.
 */
export function findHadithRefs(content: string, limit = maxRefsPerMessage) {
  const refs = new Map<string, string[]>()
  if (limit <= 0) {
    return refs
  }
  for (const match of content.matchAll(hadithRef)) {
    const [, name, separator, number, letter, langs] = match
    // A bare "Muslim 5" / "Malik 5" inside a sentence is more likely
    // ordinary chat; on its own as the whole message it's a reference.
    const bare = /^(muslim|malik)$/i.test(name) && /^\s+$/.test(separator)
    const wholeMessage = content.trim() === match[0].trim()
    if (bare && !letter && !wholeMessage) {
      continue
    }
    const query = `${hadithCollectionId(name)}:${number}${letter?.toLowerCase() ?? ""}`
    const languages = [
      "en",
      ...langs.trim().toLowerCase().split(/\s+/).filter(Boolean),
    ]
    if (!refs.has(query)) {
      refs.set(query, languages)
    }
    if (refs.size === limit) {
      break
    }
  }
  return refs
}
