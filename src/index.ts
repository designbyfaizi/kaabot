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
} from "discord.js"

import cache from "./cache"
import version from "./version"
import embed from "./embed"
import commands, { build } from "./commands"
import { verseReply } from "./commands/verse"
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

// Plain-text trigger: "Quran 1:1", "quran 2:255-257", "Quran 1:1 ar ur".
// The whole message must match, so normal chat that mentions "quran" is ignored.
const quranTrigger =
  /^quran\s+(\d+\s*:\s*\d+(?:\s*-\s*\d+)?)((?:\s+(?:en|ar|ur))*)\s*$/i

client.on("messageCreate", async (message) => {
  if (message.author.bot) {
    return
  }

  const match = message.content.trim().match(quranTrigger)
  if (!match) {
    return
  }

  const [, query, langs] = match
  const translations = [
    "en",
    ...langs.trim().toLowerCase().split(/\s+/).filter(Boolean),
  ]
  const { logging } = await settings()

  if (logging?.logCommandInvocations) {
    console.log(
      `Msg quran(query="${query}", translations="${translations.join(",")}") user=${
        message.author.id
      }(${message.author.username}) guild=${
        message.guild?.id ?? "undefined"
      }(${message.guild?.name ?? "undefined"})`
    )
  }

  try {
    const reply = await verseReply({ query, translations })
    await message.reply({ ...reply, allowedMentions: { repliedUser: false } })
  } catch (e) {
    if (logging?.logErrors?.commandRuntime) {
      console.error(e)
    }
    try {
      await message.reply({
        ...embed({
          title: "Error.",
          contents: (e as Error).message,
          color: 0xff0000,
        }),
        allowedMentions: { repliedUser: false },
      })
    } catch (ex) {
      console.error(
        `Error while posting reply. Discord is probably down/APIs are broken.`
      )
      console.error(ex)
    }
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

console.log("Source code available at https://github.com/mblouka/kaabot")

// Preload settings.
await settings()

// Setup cache.
await cache.setup()

// Start bot!
client.login(secret)
