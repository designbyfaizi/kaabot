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

import embed from "../embed"
import hadith, { collections, type HadithLanguage } from "../api/Hadith"

const languageNames: Record<HadithLanguage, string> = {
  en: "English",
  ar: "Arabic",
  ur: "Urdu",
}

/**
 * Looks up a hadith and returns the reply message.
 * `query` is "book:number" ("bukhari:6594", "muslim 2937a") or a sunnah.com
 * or hadithweb.com link.
 */
export async function hadithReply(query: string, languages: HadithLanguage[]) {
  // A pasted link: keep only the "muslim:2937a" part.
  const ref = query.trim().replace(/^https?:\/\/\S*\//i, "")
  const [, book, number] = ref.match(/^([a-z][a-z\s'`-]*?)\s*[:\s]\s*(\d+[a-z]?)$/i) ?? []
  if (book === undefined) {
    throw new Error(
      "Invalid query format. Use `book:number`, e.g. `bukhari:6594` or `muslim:2937a`."
    )
  }

  const found = await hadith(book, number, languages)

  // Main text: English if there is one, else the first language we have.
  const main = found.text.en ?? found.text.ar ?? found.text.ur
  const fields = [] as { name: string; value: string }[]
  for (const lang of ["ar", "ur"] as const) {
    if (!languages.includes(lang)) {
      continue
    }
    fields.push({
      name: languageNames[lang],
      value: clip(
        found.text[lang] ??
          (collections[found.collectionId].languages.includes(lang)
            ? `No ${languageNames[lang]} text for this hadith.`
            : `${found.collectionName} has no ${languageNames[lang]} translation.`),
        1024
      ),
    })
  }
  if (found.grades.length > 0) {
    fields.push({ name: "Grade", value: clip(found.grades.join("\n"), 1024) })
  }

  return embed({
    title: `${found.collectionName} ${found.reference}`,
    contents: clip(
      `${found.book ? `**${found.book}**\n\n` : ""}${
        main ?? "No text available for this hadith."
      }`,
      4096
    ),
    href: found.sunnahUrl,
    fields,
    buttons: found.sunnahUrl
      ? [{ text: "💬 Open in Sunnah", url: found.sunnahUrl }]
      : undefined,
  })
}

/** Shortens text to Discord's length limits. */
function clip(text: string, max: number) {
  return text.length <= max ? text : text.slice(0, max - 1) + "…"
}

export default {
  name: "hadith",
  description: "Retrieves a hadith from the major Hadith collections.",
  options: [
    {
      name: "query",
      description: "Book and number, e.g. 'bukhari:6594' or 'muslim:2937a'. A sunnah.com link works too.",
      type: "string",
      required: true,
    },

    {
      name: "translations",
      description: "Extra languages besides English: ar, ur. E.g. 'ar,ur'.",
      type: "string",
      required: false,
    },
  ],
  async command(interaction) {
    const languages = (interaction.options.getString("translations", false) ?? "en")
      .split(",")
      .map((t) => t.toLowerCase().trim())
      .filter((t): t is HadithLanguage => t === "en" || t === "ar" || t === "ur")
    await interaction.editReply(
      await hadithReply(interaction.options.getString("query", true), languages)
    )
  },
} as BotCommand
