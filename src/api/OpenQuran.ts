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

import { NodeHtmlMarkdown } from "node-html-markdown"

import QuranChapters from "./OpenQuranChapters"
import settings from "../settings"
import cache from "../cache"

export interface SearchResult {
  count: number
  input: string
  time: string
  verses?: VersesEntity[] | null
  occurrenceInfo: OccurrenceInfoOrOccurrenceInfoBySize
  occurrenceInfoBySize: OccurrenceInfoOrOccurrenceInfoBySize
  canShowUrdu: boolean
  showUrdu: boolean
  mostFrequentTopics?: string[] | null
  bismillahIncluded: boolean
  wordTree: WordTree
}

export interface VersesEntity {
  id: number
  input: string
  position: number
  positionNonAhmadi: number
  arabicWords: ArabicWordsEntity[]
  english: string
  urdu: string
  translations: TranslationsEntity[]
  topics?: string[] | null
  chapterNum: number
  verseNum: number
  verseNumNonAhmadi: number
  surahInfo: SurahInfo
  hasUrduHighlighted: boolean
  hasArabicHighlighted: boolean
  showUrdu: boolean
  canShowUrdu: boolean
  crossReferencesCount: number
  tafaseerCount: number
  citationCount: number
  isLastVerseInChapter: boolean
  isUthmanic: boolean
}

export interface ArabicWordsEntity {
  id: string
  content: string
  normalContent: string
  rootContent: string
  lexiconPresent: boolean
  translationEn: string
  translationUr: string
  transliterationEn: string
}

export interface TranslationsEntity {
  translatorId: string
  verseNum: number
  marked: string
}

export interface SurahInfo {
  revelation: string
  juz: number
  manzil: number
  ruku: number
  hizb: number
}

export interface OccurrenceInfoOrOccurrenceInfoBySize {
  chapterOccurrence?: number[] | null
  maxOccurrence: number
}

export interface WordTree {
  id: string
  children?: null[] | null
  type: string
}

/**
 * Function to perform a search query on OpenQuran.
 */
export async function search(query: string) {
  const request = await fetch("https://api.openquran.com/express/oq_search", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      query,
      isUthmanic: (await settings()).arabicScript === "uthmani",
      translations: ["en"],
    }),
  })
  if (!request.ok) {
    throw new Error(`The Quran API is not responding (HTTP ${request.status}). Try again later.`)
  }
  return (await request.json()) as SearchResult
}

/**
 * Looks up "chapter:verse" or "chapter:verse-verse" (alislam.org numbering).
 * Verses are cached on disk per script, so each one is downloaded only once.
 */
async function lookupVerses(query: string) {
  const { arabicScript } = await settings()
  const key = (chapter: number, verse: number) =>
    `verses/${arabicScript}/${chapter}/${verse}`

  const match = query.match(/^(\d+):(\d+)(?:-(\d+))?$/)
  if (match) {
    const chapter = Number(match[1])
    const from = Number(match[2])
    const to = Number(match[3] ?? match[2])
    if (to >= from && to - from < 300) {
      const cached = [] as VersesEntity[]
      for (let verse = from; verse <= to; verse++) {
        const entry = await cache.get("verse", key(chapter, verse))
        if (!entry) {
          break
        }
        cached.push(entry)
      }
      if (cached.length === to - from + 1) {
        return cached
      }
    }
  }

  const verses = (await search(query)).verses ?? []
  for (const verse of verses) {
    await cache.set("verse", key(verse.chapterNum, verse.verseNum), verse)
  }
  return verses
}

interface OpenQuranIdiomaticWordInfo {
  translations: {
    english: string
    urdu: string
  }

  transliterations: {
    english: string
  }
}

export interface OpenQuranIdiomaticVerse {
  /**
   * Index of the chapter.
   */
  readonly chapter: number

  /**
   * Name of the chapter.
   */
  readonly chapterName: {
    english: string
    arabic: string
    transliteration: string
  }

  /**
   * Index of the verse.
   */
  readonly verse: number

  /**
   * Translations, in easily-printable text.
   */
  readonly translations: {
    readonly english: string
    readonly arabic: string
    readonly urdu: string
  }

  /**
   * Analysis of Arabic text.
   */
  readonly analysis: Record<string, OpenQuranIdiomaticWordInfo | string>
}

/**
 * Same as `search`, but return formatted results that are easier
 * to work with.
 */
export async function idiomaticSearch(query: string) {
  const verses = await lookupVerses(query)

  const formattedResults = [] as OpenQuranIdiomaticVerse[]
  for (const verse of verses) {
    const arabicWords = [] as string[]
    const analysis = {} as Record<string, OpenQuranIdiomaticWordInfo | string>
    for (const word of verse.arabicWords) {
      if (word.normalContent) {
        analysis[word.normalContent] = {
          translations: {
            english: word.translationEn,
            urdu: word.translationUr,
          },
          transliterations: {
            english: word.transliterationEn,
          },
        }
      } else {
        analysis[word.content] = word.content
      }
      // Full script with diacritics (normalContent is a plain search form).
      arabicWords.push(word.content)
    }

    // Drop the verse-end marks like "﴿۳۴﴾" (Indo-Pak script only): their
    // numbers count the Bismillah, which may not match the verse shown.
    const arabic = arabicWords
      .join(" ")
      .replace(/\s*﴿[^﴾]*﴾/g, "")
      .trim()
    const chapter = QuranChapters.find(
      (chapter) => chapter.id === verse.chapterNum
    )!

    formattedResults.push({
      verse: verse.verseNum,
      chapter: verse.chapterNum,
      chapterName: {
        arabic: chapter.name,
        english: chapter.translation,
        transliteration: chapter.transliteration,
      },
      translations: {
        english: NodeHtmlMarkdown.translate(verse.english),
        urdu: verse.urdu,
        arabic,
      },
      analysis,
    })
  }

  return formattedResults
}
