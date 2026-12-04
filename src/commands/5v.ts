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
import { NodeHtmlMarkdown } from "node-html-markdown"

import { BotCommand } from "."
import { fiveVolumeEntry, type FiveVolumeEntry } from "../api/ReadQuran"
import QuranChapters from "../api/OpenQuranChapters"
import { bismillahOffset } from "../numbering"
import version from "../version"

/** Custom IDs of the page buttons: "5v:<chapter>:<alislam verse>:<page>:<button>". */
export const fiveVolumeButtonPrefix = "5v:"

// Characters per page: about one screen. (Discord allows up to 4096.)
const pageSize = 1500

// Discord picks each line's direction from its first letter, so a commentary
// line that starts with an Arabic word would be laid out right to left.
// An invisible left-to-right mark (U+200E) at the start keeps it left to
// right; the Arabic words inside still read correctly. It goes after any
// quote/list marker so the markdown still works.
function leftToRight(markdown: string) {
  return markdown.replace(
    /^((?:> ?)*(?:[-*+] |\d+\. )?)(?=\S)/gm,
    "$1\u200E"
  )
}

function toMarkdown(html: string) {
  return NodeHtmlMarkdown.translate(html).trim()
}

/** The whole entry as markdown: translation, references, commentary notes. */
function fullText(entry: FiveVolumeEntry) {
  const references = entry.notes.filter((n) => !/^\d/.test(n.ref))
  const commentary = entry.notes.filter((n) => /^\d/.test(n.ref))

  const parts = [toMarkdown(entry.text).replace(/^/gm, "> ")]
  if (references.length > 0) {
    parts.push(
      "**References:** " +
        references.map((n) => `[${n.ref}] ${toMarkdown(n.note)}`).join(" · ")
    )
  }
  if (commentary.length === 0) {
    parts.push(
      "_No commentary note on this verse itself; it may be discussed with a neighbouring verse._"
    )
  }
  for (const note of commentary) {
    parts.push(`**Note ${note.ref}**`, toMarkdown(note.note))
  }
  return leftToRight(parts.join("\n\n"))
}

/**
 * Splits text into pages of at most pageSize characters, at paragraph
 * boundaries where possible, then at sentence boundaries.
 */
function paginate(text: string) {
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
    for (const sentence of paragraph.split(/(?<=[.!?؟])\s+/)) {
      for (let i = 0; i < sentence.length; i += pageSize) {
        add(sentence.slice(i, i + pageSize), separator)
        separator = " "
      }
    }
  }
  if (current) {
    pages.push(current)
  }
  return pages
}

/**
 * One page of the commentary on a verse (alislam.org numbering), with
 * Previous/Next buttons. The buttons carry the page in their ID, so they keep
 * working after restarts.
 */
export async function fiveVolumePage(chapter: number, verse: number, page: number) {
  const entry = await fiveVolumeEntry(chapter, verse)
  const pages = paginate(fullText(entry))
  const index = Math.min(Math.max(page, 1), pages.length)
  const shown = verse - (await bismillahOffset(chapter))
  const chapterInfo = QuranChapters.find((c) => c.id === chapter)!
  const url = `https://www.alislam.org/quran/app/${chapter}:${verse}`

  const embed = new EmbedBuilder()
    .setColor("#000000")
    .setTitle(
      `Five Volume Commentary, ${chapterInfo.transliteration} (${chapterInfo.name}, "${chapterInfo.translation}"), Verse ${shown}`
    )
    .setURL(url)
    .setDescription(pages[index - 1])
    .setFooter({
      text: `Page ${index} of ${pages.length} · Kaab'ot ${version()}`,
      iconURL: "https://www.alislam.org/images/AMC_logo.png",
    })

  const buttons = [] as ButtonBuilder[]
  if (pages.length > 1) {
    // The last part only keeps custom IDs unique within the message (Discord
    // requires that): on page 2, "First" and "Previous" both go to page 1.
    const button = (label: string, target: number, name: string, disabled: boolean) =>
      new ButtonBuilder()
        .setCustomId(`${fiveVolumeButtonPrefix}${chapter}:${verse}:${target}:${name}`)
        .setLabel(label)
        .setStyle(name === "next" ? ButtonStyle.Primary : ButtonStyle.Secondary)
        .setDisabled(disabled)
    const first = index === 1
    const last = index === pages.length
    buttons.push(
      button("⏮ First", 1, "first", first),
      button("◀ Prev", index - 1, "prev", first),
      button("Next ▶", index + 1, "next", last),
      button("Last ⏭", pages.length, "last", last)
    )
  }
  buttons.push(
    new ButtonBuilder()
      .setStyle(ButtonStyle.Link)
      .setLabel("📖 Open in Quran")
      .setURL(url)
  )

  return {
    embeds: [embed],
    components: [new ActionRowBuilder<ButtonBuilder>().addComponents(buttons)],
  }
}

/** First page of the commentary for a "chapter:verse" query (user numbering). */
export async function fiveVolumeReply(query: string) {
  const [, chapterStr, verseStr, rangeStr] =
    query.match(/(\d+)\s*:\s*(\d+)(?:\s*-\s*(\d+))?/) ?? []
  if (chapterStr === undefined) {
    throw new Error("Invalid query format. Use `chapter:verse`, e.g. `2:255`.")
  }
  if (rangeStr !== undefined) {
    throw new Error("The commentary works on one verse at a time, e.g. `2:255`.")
  }
  const chapter = parseInt(chapterStr)
  const verse = parseInt(verseStr)
  if (chapter < 1 || chapter > 114) {
    throw new Error(`There is no chapter ${chapter}. The Holy Quran has 114 chapters.`)
  }
  if (verse < 1) {
    throw new Error("Verse numbers start at 1.")
  }
  return fiveVolumePage(chapter, verse + (await bismillahOffset(chapter)), 1)
}

export default {
  name: "5v",
  description: "Commentary on a verse from the Five Volume Commentary.",
  options: [
    {
      name: "query",
      description: "Chapter and verse. E.g., '2:255'.",
      type: "string",
      required: true,
    },
  ],
  async command(interaction) {
    await interaction.editReply(
      await fiveVolumeReply(interaction.options.getString("query", true).trim())
    )
  },
} as BotCommand
