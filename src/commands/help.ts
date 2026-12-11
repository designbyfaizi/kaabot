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
import settings from "../settings"
import { collections } from "../api/Hadith"

/**
 * Everything the bot can do, in one reply (built from the command list).
 * `botName` is the bot's Discord username, so each instance titles its help
 * with its own name ("Alislam Bot" gives "Alislam Help").
 */
export async function helpReply(botName = "Kaab'ot") {
  // Loaded here, not at the top: the command list itself imports this file.
  const { enabledCommands } = await import(".")
  const { geolocalizationUrl } = await settings()
  const prefix = process.env.MODE === "nightly" ? "nightly-" : ""

  // Enabled commands, minus those not set up on this instance.
  const available = (await enabledCommands()).filter(
    (cmd) =>
      !(cmd.name === "salat" && !geolocalizationUrl) &&
      !(cmd.name === "dictionary" && process.env.UNSAFE !== "true")
  )
  const commandList = available
    .map((cmd) => `- \`/${prefix}${cmd.name}\` ${cmd.description}`)
    .join("\n")

  // One example per line, as a list: on phones a wrapped list item stays
  // indented, where several examples on one line break up badly.
  const chat = [
    "- `Quran 2:255` a verse",
    "- `Quran 2:255-257` a range",
    "- `Quran 1:1 ur` adds Urdu",
    "- `Quran 2:255 5v` Five Volume Commentary",
    "- `Bukhari 7` a hadith",
    "- `Bukhari 7 ur` adds Urdu (`ar` Arabic)",
    "- `Sahih Muslim 8` or `Muslim 2937a`",
    "- `Muslim 8` works only as the whole message",
    "Works anywhere in a message, up to 5 references.",
  ].join("\n")

  const hadithList = Object.entries(collections)
    .map(([id, c]) => `- \`${id}\` ${c.name} (${c.languages.join(", ")})`)
    .join("\n")

  return embed({
    title: `${botName.replace(/\s+bot$/i, "")} Help`,
    contents:
      "Look up the Holy Quran, its commentary and the ahadith. Full guide in the [README](https://github.com/designbyfaizi/kaabot#readme).",
    fields: [
      { name: "Type in chat", value: chat.slice(0, 1024) },
      { name: "Commands", value: commandList.slice(0, 1024) },
      {
        name: "Hadith collections",
        value: `${hadithList}\nNumbers are sunnah.com's.`.slice(0, 1024),
      },
    ],
  })
}

export default {
  name: "help",
  description: "Lists everything Kaab'ot can do.",
  async command(interaction) {
    await interaction.editReply(
      await helpReply(interaction.client.user.username)
    )
  },
} as BotCommand
