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

// Client for fawazahmed0's hadith-api (https://github.com/fawazahmed0/hadith-api),
// static JSON files on the jsDelivr CDN. Public domain, no key, no rate limit.
//
// Every language edition of a collection uses the same hadith numbers. These
// match sunnah.com's, except in Sahih Muslim: sunnah.com's "2937a" is stored
// as hadith 7373 with arabicnumber "2937.01" (a = .01, b = .02, ...).

import cache from "../cache"

const base = "https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions"

export type HadithLanguage = "en" | "ar" | "ur"

const editionPrefix: Record<HadithLanguage, string> = {
  en: "eng",
  ar: "ara",
  ur: "urd",
}

interface Collection {
  name: string
  languages: HadithLanguage[]
  /** Collection name on sunnah.com, when its numbers match sunnah.com's. */
  sunnah?: string
}

export const collections: Record<string, Collection> = {
  bukhari: { name: "Sahih al-Bukhari", languages: ["en", "ar", "ur"], sunnah: "bukhari" },
  muslim: { name: "Sahih Muslim", languages: ["en", "ar", "ur"], sunnah: "muslim" },
  abudawud: { name: "Sunan Abi Dawud", languages: ["en", "ar", "ur"], sunnah: "abudawud" },
  tirmidhi: { name: "Jami at-Tirmidhi", languages: ["en", "ar", "ur"], sunnah: "tirmidhi" },
  nasai: { name: "Sunan an-Nasa'i", languages: ["en", "ar", "ur"], sunnah: "nasai" },
  ibnmajah: { name: "Sunan Ibn Majah", languages: ["en", "ar", "ur"], sunnah: "ibnmajah" },
  malik: { name: "Muwatta Malik", languages: ["en", "ar", "ur"] },
  nawawi: { name: "40 Hadith an-Nawawi", languages: ["en", "ar"] },
  qudsi: { name: "40 Hadith Qudsi", languages: ["en", "ar"] },
  dehlawi: { name: "40 Hadith of Shah Waliullah Dehlawi", languages: ["en", "ar"] },
}

/** Other spellings people type, without spaces or punctuation. */
const aliases: Record<string, string> = {
  sahihbukhari: "bukhari",
  sahihalbukhari: "bukhari",
  sahihmuslim: "muslim",
  abudaud: "abudawud",
  abudawood: "abudawud",
  sunanabidawud: "abudawud",
  sunanabudawud: "abudawud",
  jamiattirmidhi: "tirmidhi",
  nasa: "nasai",
  nasaai: "nasai",
  sunannasai: "nasai",
  ibnmaja: "ibnmajah",
  sunanibnmajah: "ibnmajah",
  muwatta: "malik",
  muwattamalik: "malik",
  nawawi40: "nawawi",
  qudsi40: "qudsi",
  shahwaliullah40: "dehlawi",
}

export interface Hadith {
  collectionId: string
  collectionName: string
  /** The number as asked for, e.g. "2937a". */
  reference: string
  /** Book (chapter) of the collection, e.g. "The Book of Tribulations". */
  book?: string
  /** Position inside the collection, as sunnah.com's "In-book reference". Book 0 is the Introduction. */
  inBook?: { book: number; hadith: number }
  /** Gradings by scholars, e.g. "Al-Albani: Sahih". */
  grades: string[]
  text: Partial<Record<HadithLanguage, string>>
  /** sunnah.com page for this hadith, when the numbering matches. */
  sunnahUrl?: string
}

/** Finds the collection id for what the user typed, e.g. "Abu Dawud". */
export function resolveCollection(input: string) {
  const key = input.toLowerCase().replace(/[^a-z0-9]/g, "")
  const id = collections[key] ? key : aliases[key]
  if (!id) {
    throw new Error(
      `Unknown collection "${input}". Use one of: ${Object.keys(collections).join(", ")}.`
    )
  }
  return id
}

/**
 * Looks up a hadith by its sunnah.com-style number ("6594", "2937a").
 */
export default async function hadith(
  collectionInput: string,
  reference: string,
  languages: HadithLanguage[]
): Promise<Hadith> {
  const collectionId = resolveCollection(collectionInput)
  const collection = collections[collectionId]

  const [, numberStr, letter] =
    reference.trim().toLowerCase().match(/^(\d+)([a-z])?$/) ?? []
  if (numberStr === undefined) {
    throw new Error(`"${reference}" is not a hadith number. E.g. 6594 or 2937a.`)
  }
  if (letter && collectionId !== "muslim") {
    throw new Error("Only Sahih Muslim numbers have letters (e.g. muslim:2937a).")
  }

  const hadithNumber =
    collectionId === "muslim"
      ? await muslimNumber(numberStr, letter)
      : parseInt(numberStr)

  // English is always fetched: it carries the book name and grades.
  const wanted = Array.from(new Set<HadithLanguage>(["en", ...languages])).filter(
    (lang) => collection.languages.includes(lang)
  )
  const shown = `${numberStr}${letter ?? ""}`
  const entries = await Promise.all(
    wanted.map((lang) => edition(lang, collectionId, hadithNumber, shown))
  )

  const text: Hadith["text"] = {}
  wanted.forEach((lang, i) => {
    const t = entries[i].hadiths[0]?.text?.trim()
    if (t) {
      text[lang] = lang === "en" ? tidyEnding(t) : t
    }
  })

  const english = entries[0]
  const book = Object.values(english.metadata?.section ?? {})[0]
  const grades = (english.hadiths[0]?.grades ?? []).map(
    (g) => `${g.name}: ${g.grade}`
  )

  return {
    collectionId,
    collectionName: collection.name,
    reference: shown,
    book: book || undefined,
    inBook: english.hadiths[0]?.reference,
    grades,
    text,
    sunnahUrl: collection.sunnah
      ? `https://sunnah.com/${collection.sunnah}:${shown}`
      : undefined,
  }
}

interface EditionFile {
  metadata?: { name?: string; section?: Record<string, string> }
  hadiths: {
    hadithnumber: number
    arabicnumber?: string | number | null
    text: string
    grades?: { name: string; grade: string }[]
    reference?: { book: number; hadith: number }
  }[]
}

/**
 * The English texts almost always lose their last characters: the full stop,
 * and the closing quote if one was open (`…made your chief` where
 * sunnah.com has `…made your chief."`). Puts the ending back when the text
 * ends on a word or a closing bracket; other endings are left alone.
 */
function tidyEnding(text: string) {
  const openQuote = (text.match(/"/g) ?? []).length % 2 === 1
  const stop = /[\p{L})]$/u.test(text) ? "." : ""
  return `${text}${stop}${openQuote ? '"' : ""}`
}

/** One hadith in one language, cached on disk. */
async function edition(
  lang: HadithLanguage,
  collectionId: string,
  hadithNumber: number,
  /** The number as the user wrote it, for error messages. */
  shown: string
): Promise<EditionFile> {
  const name = `${editionPrefix[lang]}-${collectionId}`
  const key = `hadith/${name}/${hadithNumber}`
  const cached = (await cache.get("commentary", key)) as EditionFile | undefined
  if (cached) {
    return cached
  }

  // Not the .min.json files: jsDelivr refuses some of them (HTTP 403).
  const response = await fetch(`${base}/${name}/${hadithNumber}.json`)
  if (response.status === 404) {
    throw new Error(
      `There is no hadith ${shown} in ${collections[collectionId].name}.`
    )
  }
  if (!response.ok) {
    throw new Error(
      `The hadith service is not responding (HTTP ${response.status}). Try again later.`
    )
  }
  const file = (await response.json()) as EditionFile
  await cache.set("commentary", key, file)
  return file
}

/** sunnah.com number ("2937.01") to the API's number (7373), for Sahih Muslim. */
let muslimIndex: Record<string, number> | undefined

/**
 * Translates a sunnah.com Sahih Muslim number to the API's numbering.
 * "2937a" is "2937.01"; a number without a letter is either a hadith with
 * no variants ("2937") or the first variant ("2937.01").
 */
async function muslimNumber(numberStr: string, letter?: string) {
  if (!muslimIndex) {
    const key = "hadith/muslim-index"
    muslimIndex = (await cache.get("commentary", key)) as
      | Record<string, number>
      | undefined
    if (!muslimIndex) {
      // One-time download of the whole collection (about 4 MB) to build the index.
      const response = await fetch(`${base}/eng-muslim.min.json`)
      if (!response.ok) {
        throw new Error(
          `The hadith service is not responding (HTTP ${response.status}). Try again later.`
        )
      }
      const file = (await response.json()) as EditionFile
      const index: Record<string, number> = {}
      for (const h of file.hadiths) {
        if (h.arabicnumber !== null && h.arabicnumber !== undefined) {
          index[String(h.arabicnumber)] = h.hadithnumber
        }
      }
      muslimIndex = index
      await cache.set("commentary", key, index)
    }
  }

  const candidates = letter
    ? [`${numberStr}.${String(letter.charCodeAt(0) - 96).padStart(2, "0")}`]
    : [numberStr, `${numberStr}.01`]
  for (const c of candidates) {
    if (muslimIndex[c] !== undefined) {
      return muslimIndex[c]
    }
  }
  if (parseInt(numberStr) < 8) {
    throw new Error(
      "Sahih Muslim's numbering starts at 8 (the first hadith of the Book of Faith). The hadith of its Introduction have no numbers."
    )
  }
  throw new Error(`There is no hadith ${numberStr}${letter ?? ""} in Sahih Muslim.`)
}
