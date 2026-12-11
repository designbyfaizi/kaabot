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

/**
 * Custom IDs of the page and language buttons:
 * "hadith:<collection>:<number>:<langs>:<shown lang>:<page>".
 */
export const hadithButtonPrefix = "hadith:"

const languageNames: Record<HadithLanguage, string> = {
  en: "English",
  ar: "Arabic",
  ur: "Urdu",
}

/** Tab labels, each in its own language. */
const tabLabels: Record<HadithLanguage, string> = {
  en: "English",
  ar: "العربية",
  ur: "اردو",
}

/**
 * One page of a hadith in one language. Each language asked for is a tab
 * with its own pages, so Urdu isn't pushed behind all the English pages.
 * `shown` defaults to the first extra language asked for that has text
 * (asking for "ur" means you want to read the Urdu), else English.
 * The buttons carry everything needed in their ID, so they keep working
 * after restarts.
 */
export async function hadithPage(
  collectionId: string,
  reference: string,
  languages: HadithLanguage[],
  page: number,
  shown?: HadithLanguage
) {
  const found = await hadith(collectionId, reference, languages)
  const collection = collections[found.collectionId]
  const tabs = (["en", "ar", "ur"] as const).filter(
    (lang) => lang === "en" || languages.includes(lang)
  )
  const lang =
    shown && tabs.includes(shown)
      ? shown
      : // In the order typed: "ur ar" opens on Urdu.
        languages.find((l) => l !== "en" && tabs.includes(l) && found.text[l]) ??
        "en"

  const text =
    (lang === "en" && found.text.en ? formatEnglish(found.text.en) : found.text[lang]) ??
    (collection.languages.includes(lang)
      ? `_No ${languageNames[lang]} text for this hadith._`
      : `_${found.collectionName} has no ${languageNames[lang]} translation._`)
  // The book name is in English, so it heads the English tab only.
  const pages = paginate(
    lang === "en" && found.book ? `**${found.book}**\n\n${text}` : text
  )
  const index = Math.min(Math.max(page, 1), pages.length)

  const footer = [
    tabs.length > 1 ? languageNames[lang] : "",
    pages.length > 1 ? `Page ${index} of ${pages.length}` : "",
    `Kaab'ot ${version()}`,
  ]
  let embed = new EmbedBuilder()
    .setColor("#000000")
    .setTitle(`${found.collectionName} ${found.reference}`)
    .setDescription(pages[index - 1])
    .setFooter({
      text: footer.filter(Boolean).join(" · "),
      iconURL: "https://www.alislam.org/images/AMC_logo.png",
    })
  if (found.sunnahUrl) {
    embed = embed.setURL(found.sunnahUrl)
  }
  if (found.inBook) {
    const { book, hadith } = found.inBook
    embed = embed.addFields({
      name: "In-book reference",
      value: book === 0 ? `Introduction, Hadith ${hadith}` : `Book ${book}, Hadith ${hadith}`,
      inline: true,
    })
  }
  if (found.grades.length > 0) {
    embed = embed.addFields({
      name: "Grade",
      value: found.grades.join("\n").slice(0, 1024),
    })
  }

  const id = (l: HadithLanguage, p: number) =>
    `${hadithButtonPrefix}${found.collectionId}:${found.reference}:${languages.join(".")}:${l}:${p}`

  const pageRow = [] as ButtonBuilder[]
  if (pages.length > 1) {
    pageRow.push(
      new ButtonBuilder()
        .setCustomId(id(lang, index - 1))
        .setLabel("◀ Previous")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(index === 1),
      new ButtonBuilder()
        .setCustomId(id(lang, index + 1))
        .setLabel("Next ▶")
        .setStyle(ButtonStyle.Primary)
        .setDisabled(index === pages.length)
    )
  }
  if (found.sunnahUrl) {
    pageRow.push(
      new ButtonBuilder()
        .setStyle(ButtonStyle.Link)
        .setLabel("💬 Open in Sunnah")
        .setURL(found.sunnahUrl)
    )
  }

  // Language tabs; the one shown is highlighted. Not disabled: Discord fades
  // disabled buttons until the label is hard to read. Switching (or clicking
  // the current tab) starts at page 1.
  const tabRow =
    tabs.length > 1
      ? tabs.map((l) =>
          new ButtonBuilder()
            .setCustomId(id(l, 1))
            .setLabel(tabLabels[l])
            .setStyle(l === lang ? ButtonStyle.Primary : ButtonStyle.Secondary)
        )
      : []

  return {
    embeds: [embed],
    components: [pageRow, tabRow]
      .filter((row) => row.length > 0)
      .map((row) => new ActionRowBuilder<ButtonBuilder>().addComponents(row)),
  }
}

/**
 * Discord formatting for the English text:
 * - The translation writes the letter ʿayn as a backtick (`Abdullah), which
 *   Discord would read as code formatting, so backticks are escaped.
 * - "Narrated Anas:The Prophet…" becomes a bold "Narrated Anas:" line, as on
 *   sunnah.com.
 */
function formatEnglish(text: string) {
  return text
    .replace(/`/g, "\\`")
    .replace(/^(Narrated [^:\n]{1,100}):\s*/, "**$1:**\n")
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
