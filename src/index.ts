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

import "dotenv/config"
import chalk from "chalk"

import {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  Guild,
  RESTPostAPIChatInputApplicationCommandsJSONBody,
  ActivityType,
  embedLength,
} from "discord.js"

import cache from "./cache"
import version from "./version"
import embed from "./embed"
import commands, { build } from "./commands"
import { verseReply } from "./commands/verse"
import {
  fiveVolumeButtonPrefix,
  fiveVolumePage,
  fiveVolumeReply,
} from "./commands/5v"
import settings from "./settings"

// Overwrite logging functions for ~style~.
const [oldLog, oldWarn, oldError] = [console.log, console.warn, console.error]
console.log = (fmt: string, ...args: any[]) =>
  oldLog(
    `${chalk.bgGreen(chalk.white("kb"))} ${chalk.bgBlue(
      chalk.white("info")
    )} ${fmt}`,
    ...args
  )
console.warn = (fmt: string, ...args: any[]) =>
  oldWarn(
    `${chalk.bgGreen(chalk.white("kb"))} ${chalk.bgYellow(
      chalk.white("warn")
    )} ${fmt}`,
    ...args
  )

console.error = (fmt: string, ...args: any[]) =>
  oldError(
    `${chalk.bgGreen(chalk.white("kb"))} ${chalk.bgRed(
      chalk.white("err ")
    )} ${fmt}`,
    ...args
  )

const secret = process.env.DISCORD_BOT_SECRET!

// Mode. Used for the nightly bot.
const mode = process.env.MODE

// Create the client.
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    // Needed for the plain-text "Quran 1:1" trigger. MessageContent is a
    // privileged intent: enable "Message Content Intent" in the Discord
    // Developer Portal (Bot → Privileged Gateway Intents) as well.
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
})
const globalRest = new REST().setToken(secret)

let globalCmds: RESTPostAPIChatInputApplicationCommandsJSONBody[]
if (mode === "nightly") {
  globalCmds = commands.map((cmd) =>
    build({ ...cmd, name: `nightly-${cmd.name}` }).toJSON()
  )
} else {
  globalCmds = commands.map((cmd) => build(cmd).toJSON())
}

async function onGuildRecognition(
  guild: Guild,
  logCommandRegistration: boolean
) {
  console.log(`Updating commands for "${guild.name}" (${guild.id})`)
  try {
    await globalRest.put(
      Routes.applicationGuildCommands(
        process.env.DISCORD_BOT_CLIENT!,
        guild.id
      ),
      { body: globalCmds }
    )
  } catch (e) {
    if (logCommandRegistration) {
      console.error(
        `Error updating commands for "${guild.name}" (${guild.id}):`
      )
      console.error(e)
    }
  }
}

client.on("interactionCreate", async (interaction) => {
  // Page buttons of the Five Volume Commentary:
  // "5v:<chapter>:<verse>:<page>:<button>" (older messages lack ":<button>").
  if (
    interaction.isButton() &&
    interaction.customId.startsWith(fiveVolumeButtonPrefix)
  ) {
    const [chapter, verse, page] = interaction.customId
      .slice(fiveVolumeButtonPrefix.length)
      .split(":")
      .map(Number)
    try {
      await interaction.deferUpdate()
      await interaction.editReply(await fiveVolumePage(chapter, verse, page))
    } catch (e) {
      console.error("Error while turning a commentary page:")
      console.error(e)
    }
    return
  }

  if (!interaction.isChatInputCommand()) {
    return
  }

  const existingCommand = commands.find(
    (cmd) =>
      (mode === "nightly" ? `nightly-${cmd.name}` : cmd.name) ===
      interaction.commandName
  )
  if (existingCommand !== undefined) {
    const { logging } = await settings()

    if (logging?.logCommandInvocations) {
      const optionsFormatted = interaction.options.data
        .map((opt) => `${opt.name}="${opt.value?.toString() ?? "undefined"}"`)
        .join(", ")
      console.log(
        `Cmd ${interaction.commandName}(${optionsFormatted}) user=${
          interaction.user.id
        }(${interaction.user.username}) guild=${
          interaction.guild?.id ?? "undefined"
        }(${interaction.guild?.name ?? "undefined"})`
      )
    }

    try {
      await interaction.deferReply()
      await existingCommand.command(interaction)
    } catch (e) {
      if (logging?.logErrors?.commandRuntime) {
        console.error(e)
      }
      try {
        await interaction.editReply(
          embed({
            title: "Error.",
            contents: (e as Error).message,
            color: 0xff0000,
          })
        )
      } catch (ex) {
        console.error(
          `Error while posting reply. Discord is probably down/APIs are broken.`
        )
        console.error(ex)
      }
    }
  }
})

// Plain-text trigger. Any message that mentions the Quran gets every
// chapter:verse reference in it looked up, wherever it appears:
//   "Quran 1:1", "i want to show u in quran 33:33",
//   "quran 2:255 and 3:5", "Quran 1:1 ur" (adds Urdu; Arabic and English are always shown),
//   "Quran 2:255 5v" (Five Volume Commentary, with page buttons).
// Messages that don't mention the Quran are ignored, so times like "10:30"
// in normal chat never trigger it.
const mentionsQuran = /\bqur'?[aā]n\b/i
const verseRef =
  /\b(\d{1,3})\s*:\s*(\d{1,3})(?!\d)(?:\s*-\s*(\d{1,3})(?!\d))?((?:\s+(?:en|ar|ur|5v)\b)*)(?!\s*(?:am|pm)\b)/gi
// Discord allows 10 embeds per message; keep replies readable.
const maxRefsPerMessage = 5

client.on("messageCreate", async (message) => {
  if (message.author.bot || !mentionsQuran.test(message.content)) {
    return
  }

  const refs = new Map<string, string[]>()
  for (const [, chapter, verse, range, langs] of message.content.matchAll(verseRef)) {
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
  if (refs.size === 0) {
    return
  }

  const { logging } = await settings()

  if (logging?.logCommandInvocations) {
    console.log(
      `Msg quran(${[...refs].map(([q, t]) => `${q} ${t.join(",")}`).join("; ")}) user=${
        message.author.id
      }(${message.author.username}) guild=${
        message.guild?.id ?? "undefined"
      }(${message.guild?.name ?? "undefined"})`
    )
  }

  // Look all references up in parallel; a failed one becomes an error embed
  // in its place instead of hiding the others.
  const replies = await Promise.all(
    [...refs].map(async ([query, translations]) => {
      try {
        if (translations.includes("5v")) {
          // Own message, so its page buttons only ever edit this commentary.
          return { ...(await fiveVolumeReply(query)), standalone: true }
        }
        return await verseReply({ query, translations })
      } catch (e) {
        if (logging?.logErrors?.commandRuntime) {
          console.error(e)
        }
        return {
          ...embed({
            title: `Error (${query}).`,
            contents: (e as Error).message,
            color: 0xff0000,
          }),
          standalone: false,
        }
      }
    })
  )

  // Discord allows at most 6000 characters of embeds per message, so pack
  // the replies into as few messages as fit. Commentary gets its own message.
  const batches = [] as (typeof replies)[]
  let size = Infinity
  let previousStandalone = false
  for (const reply of replies) {
    const length = reply.embeds.reduce((n, e) => n + embedLength(e.toJSON()), 0)
    const standalone = "standalone" in reply && reply.standalone
    if (size + length > 6000 || standalone || previousStandalone) {
      batches.push([])
      size = 0
    }
    batches[batches.length - 1].push(reply)
    size += length
    previousStandalone = standalone
  }

  try {
    for (const batch of batches) {
      await message.reply({
        embeds: batch.flatMap((r) => r.embeds),
        components: batch.flatMap((r) => r.components),
        allowedMentions: { repliedUser: false },
      })
    }
  } catch (ex) {
    console.error(
      `Error while posting reply. Discord is probably down/APIs are broken.`
    )
    console.error(ex)
  }
})

client.on("guildCreate", async (guild) => {
  console.log(`Joining guild "${guild.name}" (${guild.id})`)
  try {
    const { logging } = await settings()
    await onGuildRecognition(
      guild,
      logging?.logErrors?.commandRegistration ?? true
    )
  } catch (e) {
    console.error(e)
  }
})

client.on("guildDelete", async (guild) => {
  console.log(`Removed from guild "${guild.name}" (${guild.id})`)
})

client.on("ready", async () => {
  const { logging } = await settings()
  for (const [, guild] of client.guilds.cache) {
    try {
      await onGuildRecognition(
        guild,
        logging?.logErrors?.commandRegistration ?? true
      )
    } catch (e) {
      console.error(e)
    }
  }

  client.user?.setPresence({
    activities: [
      {
        name: "alislam.org",
        type: ActivityType.Streaming,
        url: "https://www.twitch.tv/mta_tv",
      },
    ],
  })

  console.log("Kaab'ot is ready to go! Mashallah!")
})

console.log(`Kaab'ot ${version()} @ https://kaabot.org`)

console.log("Source code available at https://github.com/designbyfaizi/kaabot")

// Preload settings.
await settings()

// Setup cache.
await cache.setup()

// Start bot!
client.login(secret)
