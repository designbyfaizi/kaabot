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

import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} from "discord.js"

import { BotCommand } from "."
import hadith, { collections, type HadithLanguage } from "../api/Hadith"
import paginate from "../paginate"
import version from "../version"

/** Custom IDs of the page buttons: "hadith:<collection>:<number>:<langs>:<page>". */
export const hadithButtonPrefix = "hadith:"

const languageNames: Record<HadithLanguage, string> = {
  en: "English",
  ar: "Arabic",
  ur: "Urdu",
}

/**
 * One page of a hadith, with Previous/Next buttons when it is long. The
 * buttons carry everything needed in their ID, so they keep working after
 * restarts. English comes first, then Arabic and Urdu if asked for.
 */
export async function hadithPage(
  collectionId: string,
  reference: string,
  languages: HadithLanguage[],
  page: number
) {
  const found = await hadith(collectionId, reference, languages)
  const collection = collections[found.collectionId]

  const parts = [] as string[]
  if (found.book) {
    parts.push(`**${found.book}**`)
  }
  parts.push(found.text.en ?? "_No English text for this hadith._")
  for (const lang of ["ar", "ur"] as const) {
    if (!languages.includes(lang)) {
      continue
    }
    // One newline, so the heading stays on the same page as its text.
    const text =
      found.text[lang] ??
      (collection.languages.includes(lang)
        ? `_No ${languageNames[lang]} text for this hadith._`
        : `_${found.collectionName} has no ${languageNames[lang]} translation._`)
    parts.push(`**${languageNames[lang]}**\n${text}`)
  }
  const pages = paginate(parts.join("\n\n"))
  const index = Math.min(Math.max(page, 1), pages.length)

  let embed = new EmbedBuilder()
    .setColor("#000000")
    .setTitle(`${found.collectionName} ${found.reference}`)
    .setDescription(pages[index - 1])
    .setFooter({
      text: `${pages.length > 1 ? `Page ${index} of ${pages.length} · ` : ""}Kaab'ot ${version()}`,
      iconURL: "https://www.alislam.org/images/AMC_logo.png",
    })
  if (found.sunnahUrl) {
    embed = embed.setURL(found.sunnahUrl)
  }
  if (found.grades.length > 0) {
    embed = embed.addFields({
      name: "Grade",
      value: found.grades.join("\n").slice(0, 1024),
    })
  }

  const buttons = [] as ButtonBuilder[]
  if (pages.length > 1) {
    const id = (p: number) =>
      `${hadithButtonPrefix}${found.collectionId}:${found.reference}:${languages.join(".")}:${p}`
    buttons.push(
      new ButtonBuilder()
        .setCustomId(id(index - 1))
        .setLabel("◀ Previous")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(index === 1),
      new ButtonBuilder()
        .setCustomId(id(index + 1))
        .setLabel("Next ▶")
        .setStyle(ButtonStyle.Primary)
        .setDisabled(index === pages.length)
    )
  }
  if (found.sunnahUrl) {
    buttons.push(
      new ButtonBuilder()
        .setStyle(ButtonStyle.Link)
        .setLabel("💬 Open in Sunnah")
        .setURL(found.sunnahUrl)
    )
  }

  return {
    embeds: [embed],
    components:
      buttons.length > 0
        ? [new ActionRowBuilder<ButtonBuilder>().addComponents(buttons)]
        : [],
  }
}

/**
 * First page of a hadith. `query` is "book:number" ("bukhari:6594",
 * "muslim 2937a") or a sunnah.com or hadithweb.com link.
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
  return hadithPage(book, number, languages, 1)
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
