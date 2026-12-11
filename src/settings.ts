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

import { promises as fs, existsSync as exists } from "node:fs"
import path from "node:path"

export interface KaabotSettings {
  /**
   * URL to Nominatim instance for geolocalization features. Experimental.
   * Defaults to `undefined`.
   */
  readonly geolocalizationUrl?: string

  /**
   * Whether to enable the caching engine. Enabling this reduces hits to alislam.org.
   * Defaults to `true`.
   */
  readonly cache: boolean

  /**
   * Whether the bismillah should be counted as part of the verse numbering.
   * Defaults to `true`. User can manually turn this off as part of their queries.
   * The environment variable `KAABOT_COUNT_BISMILLAH=false` overrides it.
   */
  readonly countBismillah: boolean

  /**
   * Script of the Arabic text: "indopak" (as on alislam.org) or "uthmani".
   * Defaults to `"indopak"`. The environment variable `KAABOT_ARABIC_SCRIPT`
   * overrides it.
   */
  readonly arabicScript: "indopak" | "uthmani"

  /**
   * Whether verse replies list the written tafsirs (Tafseer-e-Kabeer, etc.)
   * that cover the verse. The Urdu tafsir class button is always shown.
   * Defaults to `false`. The environment variable `KAABOT_TAFSIR_BOOKS=true`
   * overrides it.
   */
  readonly tafsirBooks: boolean

  /**
   * Slash commands to turn off, by name (e.g. `["source", "baiat"]`). They are
   * not registered with Discord and not listed by /help. Defaults to none.
   * The environment variable `KAABOT_DISABLED_COMMANDS=source,baiat`
   * overrides it.
   */
  readonly disabledCommands: string[]

  /**
   * Logging options, for usage analysis & development.
   * Defaults with everything enabled.
   */
  readonly logging?: {
    /**
     * Whether certain errors should be logged to the console output.
     * All fields defaults to true.
     */
    readonly logErrors?: {
      /**
       * Whether errors arising at command runtime should be logged.
       */
      readonly commandRuntime: boolean

      /**
       * Whether errors arising at command registration should be logged.
       */
      readonly commandRegistration: boolean
    }

    /**
     * Whether command executions should be logged to the console output.
     * Defaults to `true`.
     */
    readonly logCommandInvocations: boolean
  }
}

const defaultSettings = {
  cache: true,
  countBismillah: true,
  arabicScript: "indopak",
  tafsirBooks: false,
  disabledCommands: [] as string[],
  logging: {
    logErrors: {
      commandRuntime: true,
      commandRegistration: true,
    },
    logCommandInvocations: true,
  },
} satisfies KaabotSettings

let _settingsCache: KaabotSettings | undefined
export default async function settings() {
  if (_settingsCache) {
    return _settingsCache
  }

  const settingsPath = path.join(".", "settings.json")
  if (exists(settingsPath)) {
    try {
      const loadedSettings = JSON.parse(
        await fs.readFile(settingsPath, "utf-8")
      ) as Partial<KaabotSettings>
      _settingsCache = Object.assign({ ...defaultSettings }, loadedSettings)
    } catch (e) {
      console.error(
        "An error was encountered while loading settings. Using defaults."
      )
      console.error(e)
      _settingsCache = defaultSettings
    }
  } else {
    console.log('No "settings.json" file found. Using defaults.')
    _settingsCache = defaultSettings
  }

  // Environment overrides (handy when the bot runs as a service).
  const countBismillahEnv = process.env.KAABOT_COUNT_BISMILLAH
  if (countBismillahEnv !== undefined) {
    _settingsCache = {
      ..._settingsCache,
      countBismillah: !isOff(countBismillahEnv),
    }
  }
  const tafsirBooksEnv = process.env.KAABOT_TAFSIR_BOOKS
  if (tafsirBooksEnv !== undefined) {
    _settingsCache = { ..._settingsCache, tafsirBooks: !isOff(tafsirBooksEnv) }
  }
  const disabledCommandsEnv = process.env.KAABOT_DISABLED_COMMANDS
  if (disabledCommandsEnv !== undefined) {
    _settingsCache = {
      ..._settingsCache,
      disabledCommands: disabledCommandsEnv
        .split(",")
        .map((name) => name.trim().toLowerCase().replace(/^\//, ""))
        .filter(Boolean),
    }
  }
  const arabicScriptEnv = process.env.KAABOT_ARABIC_SCRIPT?.trim().toLowerCase()
  if (arabicScriptEnv === "indopak" || arabicScriptEnv === "uthmani") {
    _settingsCache = { ..._settingsCache, arabicScript: arabicScriptEnv }
  } else if (arabicScriptEnv) {
    console.warn(
      `Unknown KAABOT_ARABIC_SCRIPT "${arabicScriptEnv}" (use "indopak" or "uthmani").`
    )
  }
  console.log(`Arabic script: ${_settingsCache.arabicScript}.`)
  console.log(
    `Verse numbering: Bismillah is ${
      _settingsCache.countBismillah ? "" : "not "
    }counted as verse 1.`
  )
  if (_settingsCache.disabledCommands.length > 0) {
    console.log(
      `Disabled commands: ${_settingsCache.disabledCommands.map((c) => `/${c}`).join(", ")}.`
    )
  }
  console.log(
    `Written tafsir links: ${_settingsCache.tafsirBooks ? "on" : "off"}.`
  )

  if (!_settingsCache.geolocalizationUrl) {
    console.warn(
      "Geolocalization features are disabled. Check README.md for more information."
    )
  } else {
    console.log(
      `Geolocalization features are enabled. Using Nominatim instance at ${_settingsCache.geolocalizationUrl}.`
    )
  }

  return _settingsCache
}

/** Whether an environment value means "off" ("false", "0", "no" or "off"). */
function isOff(value: string) {
  return /^(0|false|no|off)$/i.test(value.trim())
}
