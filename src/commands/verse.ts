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

import { BotCommand } from "."
import { idiomaticSearch } from "../api/OpenQuran"
import { tafsirLinks, type TafsirLinks } from "../api/ReadQuran"
import { bismillahOffset } from "../numbering"
import settings from "../settings"
import embed from "../embed"

export interface VerseOptions {
  /** Chapter and verse(s), e.g. "1:1" or "1:1-3". */
  query: string
  /** Translations to show. Arabic and English are always shown; add "ur" for Urdu. */
  translations?: string[]
  /** Include a word-by-word analysis of the Arabic text. */
  analysis?: boolean
  /** Disregard the Bismillah in verse numbering. Defaults to the setting. */
  disregardBismillah?: boolean
}

/**
 * Looks up a verse (or range) and returns the reply message (embed + button).
 * Shared by the `/verse` slash command and the plain-text "Quran 1:1" trigger.
 */
export async function verseReply({
  query,
  translations = ["en"],
  analysis = false,
  disregardBismillah,
}: VerseOptions) {
  // Pattern match the components of the query.
  let [, chapter_str, verse_str, range_str] =
    query.match(/(\d+)[:\s]+(\d+)(?:\s*-\s*(\d+))?/) ?? []
  if (chapter_str === undefined) {
    throw new Error("Invalid query format. Queries must be formatted as `chapter:verse` (colon optional).")
  }

  // Parse provided parameters into integers.
  const chapter = parseInt(chapter_str)
  const verse = parseInt(verse_str)
  const range = range_str !== undefined ? parseInt(range_str) : undefined
  if (chapter < 1 || chapter > 114) {
    throw new Error(`There is no chapter ${chapter}. The Holy Quran has 114 chapters.`)
  }
  if (verse < 1) {
    throw new Error("Verse numbers start at 1.")
  }

  const offset = await bismillahOffset(chapter, disregardBismillah)
  const shown = (n: number) => n - offset
  const display = `${chapter}:${verse}${range !== undefined ? `-${range}` : ""}`
  const lookup = `${chapter}:${verse + offset}${
    range !== undefined ? `-${range + offset}` : ""
  }`

  // Do da search. Tafsir links (for the first verse) are fetched alongside.
  const [verses, tafsir] = await Promise.all([
    idiomaticSearch(lookup),
    tafsirLinks(chapter, verse + offset),
  ])

  if (verses[0] === undefined) {
    throw new Error(`Verse(s) ${display} not found.`)
  }

  if (verses.length === 1) {
    const url = `https://www.alislam.org/quran/app/${chapter}:${verse + offset}`
    const singleVerse = verses[0]
    return embed({
      title: `Holy Quran, ${singleVerse.chapterName.transliteration} (${singleVerse.chapterName.arabic}, "${singleVerse.chapterName.english}"), Verse ${shown(singleVerse.verse)}`,
      buttons: [
        {
          text: "📖 Open in Quran",
          url,
        },
        ...tafsirButtons(tafsir),
      ],
      href: url,
      // Arabic first, then the English translation.
      contents: clip(
        `${singleVerse.translations.arabic}\n\n${singleVerse.translations.english}`,
        4096
      ),
      fields: [
        ...(analysis
          ? [
              {
                name: "Analysis",
                value: clip(
                  Object.entries(singleVerse.analysis)
                    .map(([arabicWord, info]) =>
                      typeof info !== "string"
                        ? `- ‎( **${arabicWord}** ): ${info.transliterations.english} (${info.translations.english})`
                        : "- " + arabicWord
                    )
                    .join("\n"),
                  1024
                ),
              },
            ]
          : translations.includes("ur")
            ? [{ name: "Urdu", value: clip(singleVerse.translations.urdu, 1024) }]
            : []),
        ...((await settings()).tafsirBooks ? tafsirField(tafsir) : []),
      ],
    })
  } else {
    // One field per verse (Arabic, then English). Discord allows 25 fields
    // and 6000 characters per embed, so long ranges are cut short.
    const fields = [] as { name: string; value: string }[]
    let budget = 5000
    for (const v of verses) {
      const field = {
        name: `${v.chapterName.transliteration} ${v.chapter}:${shown(v.verse)}`,
        value: clip(`${v.translations.arabic}\n${v.translations.english}`, 1024),
      }
      budget -= field.name.length + field.value.length
      if (budget < 0 || fields.length === 25) {
        break
      }
      fields.push(field)
    }

    return embed({
      title: `Holy Quran, ${verses[0].chapterName.transliteration} (${verses[0].chapterName.arabic}, "${verses[0].chapterName.english}"), Verses ${display}`,
      buttons: [
        {
          text: "📖 Open in Quran",
          url: `https://www.alislam.org/quran/app/${chapter}:${verse + offset}`,
        },
        // The class video plays on from the first verse of the range.
        ...tafsirButtons(tafsir),
      ],
      contents:
        fields.length < verses.length
          ? `Showing ${fields.length} of ${verses.length} verses. Open in Quran for the rest.`
          : `${verses.length} verses found.`,
      fields,
    })
  }
}

/** Button to the Tarjamatul Quran class video, if the verse has one. */
function tafsirButtons(tafsir: TafsirLinks | undefined) {
  return tafsir?.video
    ? [{ text: "📺 Tafsir class (Urdu)", url: tafsir.video }]
    : []
}

/**
 * Field linking the written tafsirs that cover the verse, if any.
 * Only shown when the `tafsirBooks` setting is on.
 */
function tafsirField(tafsir: TafsirLinks | undefined) {
  if (!tafsir || tafsir.books.length === 0) {
    return []
  }
  return [
    {
      name: "Tafsir",
      value: clip(
        tafsir.books.map((b) => `[${b.name}](${b.url})`).join(" · "),
        1024
      ),
    },
  ]
}

/** Shortens text to Discord's length limits. */
function clip(text: string, max: number) {
  return text.length <= max ? text : text.slice(0, max - 1) + "…"
}

export default {
  name: "verse",
  description: "Lookup a verse in the Holy Quran.",
  options: [
    {
      name: "query",
      description: "Chapter and verse(s). E.g., '1:1' or '1:1-3'.",
      type: "string",
      required: true,
    },
    {
      name: "translations",
      description:
        "Arabic and English are always shown. Add `ur` for Urdu. Only supported in single verse mode.",
      type: "string",
      required: false,
    },
    {
      name: "analysis",
      description:
        "Whether an analysis of the Arabic text should be included. Only supported in single verse mode.",
      type: "boolean",
      default: false,
    },
    {
      name: "disregard-bismillah",
      description:
        "Whether the Bismillah should be disregarded during verse numbering.",
      type: "boolean",
      default: false,
    },
  ],
  async command(interaction) {
    await interaction.editReply(
      await verseReply({
        query: interaction.options.getString("query", true).trim(),
        analysis: interaction.options.getBoolean("analysis") ?? false,
        translations: (interaction.options.getString("translations") ?? "en")
          .split(",")
          .map((lang) => lang.trim()),
        disregardBismillah:
          interaction.options.getBoolean("disregard-bismillah") ?? undefined,
      })
    )
  },
} as BotCommand
