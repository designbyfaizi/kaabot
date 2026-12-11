<p align="center">
<img width="80" height="80" align="center" src="./logos/logo.svg"><br><Br>
<b>Kaab'ot</b> is a pretty little Discord bot that provides knowledge related to Islam and from the Holy Quran. Developed as a modern, lightweight replacement to other similar bots.<br><br>
<a href="LICENSE"><img src="https://badgen.net/github/license/designbyfaizi/kaabot?color=000000&labelColor=orange" /></a> <a href="https://alislam.org"><img src="https://badgen.net/static/Ahmadiyya/alislam.org/black?color=000000&labelColor=000000&icon=https://raw.githubusercontent.com/mblouka/kaabot/main/logos/ahmadiyya.svg"></a>
</p>

---

> [!NOTE]
> This is a fork of [Kaab'ot by Louka Ménard Blondin](https://github.com/mblouka/kaabot). It runs on [Bun](https://bun.sh) and adds plain-text `Quran 2:255` and `Bukhari 7` triggers, a working `/hadith`, common (non-Ahmadi) verse numbering, Uthmani or Indo-Pak Arabic, a disk cache, and a working Five Volume Commentary with page buttons. See [What's different in this fork](#whats-different-in-this-fork).

### Table of Contents

- [Quick start](#quick-start)
- [Typing "Quran 2:255"](#typing-quran-2255)
  - [Hadith: "Bukhari 7"](#hadith-bukhari-7)
- [Commands](#commands)
- [Self-hosting](#self-hosting)
  - [1. Create the Discord bot](#1-create-the-discord-bot)
  - [2. Install and run](#2-install-and-run)
  - [3. Configure](#3-configure)
  - [Verse numbering](#verse-numbering)
  - [Library setup](#library-setup)
  - [Geolocalization setup](#geolocalization-setup)
  - [Running it as a service](#running-it-as-a-service)
- [Troubleshooting](#troubleshooting)
- [What's different in this fork](#whats-different-in-this-fork)
- [License](#license)

---

## Quick start

In any channel the bot can see, type:

```
Quran 2:255
```

The bot replies with the verse in Arabic, then English, with a button that opens it on [alislam.org](https://www.alislam.org/quran/app/). Add `ur` for Urdu, or `5v` for the Five Volume Commentary:

```
Quran 2:255 ur
Quran 2:255 5v
```

Everything is also available as slash commands: type `/` in Discord and pick Kaab'ot.

## Typing "Quran 2:255"

Any message that **mentions the Quran** (`Quran`, `quran`, `Qur'an`) gets every `chapter:verse` in it looked up, wherever it appears in the sentence. Messages that don't mention the Quran are ignored, so times like `10:30` in normal chat never trigger it.

| Message | Reply |
|---|---|
| `Quran 1:1` | Al-Fatiha, verse 1 |
| `i want to show u quran 33:33` | 33:33 (works mid-sentence) |
| `quran 2:255 and 3:5` | Both verses, in one reply |
| `Quran 2:255-257` | A range of verses |
| `Quran 1:1 ur` | Adds the Urdu translation |
| `Quran 2:255 5v` | Five Volume Commentary, with ◀ ▶ page buttons |
| `quran 2:255 5v and 3:5` | Commentary for 2:255, the verse 3:5 |
| `Quran class at 10:30 pm` | Nothing (`am`/`pm` times are skipped) |

Rules:

- **Options go right after the verse**, separated by spaces: `Quran 1:1 ur`, `Quran 1:1 5v`, `Quran 1:1 ur 5v`. Upper or lower case both work. `Quran 2:255, 5v` (comma) or `Quran 5v 2:255` (before the number) give the normal verse.
- **Up to 5 references per message.** Repeats are shown once.
- **A bad reference doesn't block the others**: `Quran 999:1` gets a red error box, the rest still show.
- **Commentary works on one verse at a time**: `Quran 2:255-257 5v` gives an error.
- Arabic and English are always shown, so `ar` and `en` are accepted but change nothing.

### Hadith: "Bukhari 7"

A hadith collection's name followed by a number works the same way, no keyword needed. Numbers are sunnah.com's (see [`/hadith`](#commands)).

| Message | Reply |
|---|---|
| `Bukhari 7` | Sahih al-Bukhari 7, with page buttons if it's long |
| `sahih bukhari 6594 ur` | Adds the Urdu translation (`ar` adds Arabic) |
| `Abu Dawud 1`, `Tirmidhi 1`, `Nasai 5`, `Ibn Majah 4` | Spelling variants work: `Abu Daud`, `Jami at-Tirmidhi`, `Ibn-e-Maja`, … |
| `Bukhari hadith 7`, `Bukhari #7`, `bukhari:7` | Same as `Bukhari 7` |
| `Muslim 2937a`, `Muslim:8`, `Sahih Muslim 8`, `Muslim hadith 8` | Sahih Muslim |
| `Muslim 8` (the whole message) | Sahih Muslim 8 |
| `I've been Muslim 5 years` | Nothing |

"Muslim" and "Malik" are also ordinary words and names, so inside a sentence `Muslim 8` or `Malik 3` don't trigger it. A message that is only the reference (`Muslim 8`, `Muslim 8 ur`) always works; mid-sentence, use `Sahih Muslim 8`, `Muslim:8`, `Muslim hadith 8`, or a letter (`Muslim 2937a`), and for Malik `Muwatta Malik 3` or `Malik:3`. Sahih Muslim's numbers start at 8: the hadith of its Introduction have no numbers. Quran and hadith references can be mixed in one message, 5 in total.

This needs the **Message Content Intent** (see [Create the Discord bot](#1-create-the-discord-bot)).

## Commands

| Command | Options | What it does |
|---|---|---|
| `/verse` | `query` (required): `1:1` or `1:1-3`<br>`translations`: `ur` adds Urdu<br>`analysis`: word-by-word breakdown of the Arabic<br>`disregard-bismillah`: override the [numbering](#verse-numbering) for this lookup | A verse or range in Arabic and English, from [OpenQuran](https://www.openquran.com/). `translations` and `analysis` work in single-verse mode only. A **📺 Urdu Tafsir (Video)** button opens Hazrat Mirza Tahir Ahmad's (rh) Tarjamatul Quran class at that verse; links to the written tafsirs can be turned on with [`KAABOT_TAFSIR_BOOKS`](#3-configure). |
| `/5v` | `query` (required): `2:255` | Commentary on one verse from the [Five Volume Commentary](https://www.booksonislam.org/products/five-volume-commentary): its own translation, cross-references and notes. Long commentary is split into pages with **◀ Previous** / **Next ▶** buttons; anyone can turn the pages, and the buttons keep working after the bot restarts. |
| `/hadith` | `query` (required): `book:number`, e.g. `bukhari:6594` or `muslim:2937a`; a sunnah.com link works too<br>`translations`: `ar`, `ur` (English is always shown) | A hadith from [hadith-api](https://github.com/fawazahmed0/hadith-api) (public domain): `bukhari`, `muslim`, `abudawud`, `tirmidhi`, `nasai`, `ibnmajah`, `malik`, `nawawi`, `qudsi`, `dehlawi`. Numbers are sunnah.com's, with an **Open in Sunnah** button for the six major books. Shows the in-book reference (e.g. Book 10, Hadith 88), and grades where the collection has them. The English text is tidied: the full stop and closing quote the source drops are put back, and "Narrated …:" gets its own line. Long hadith are split into pages with **◀ Previous** / **Next ▶** buttons, like `/5v`. With `ar`/`ur`, each language is a tab (**English · العربية · اردو**) with its own pages, opening on the language asked for. |
| `/baiat` | `condition`: 1–10 | One of the Ten Conditions of Bai'at, or (without a number) an explanation of Bai'at with a link to the form. |
| `/sermons` | `lookup`: `latest` or `list` | The latest Friday Sermon from [MTA](https://www.mta.tv/), with a permalink and a direct 1080p MP4 link; `list` shows the last 10. |
| `/calendar` | `direction` (required): `to` or `from` the Islamic calendar<br>`date`: e.g. `March 10, 2024`, `next friday`, `2 weeks from now` | Converts between Gregorian and Hijri dates. |
| `/salat` | `location` (required): a city or region<br>`date`: defaults to today | Prayer times. **Off by default**: needs [geolocalization](#geolocalization-setup). |
| `/library` | `mode` (required): `search`, `get`, `author`, `list-authors`, `list-books`<br>`query`: keyword, book id or author<br>`limit` (max 10), `skip`: paging | Search and download writings of the Ahmadiyya Muslim Community. **Off by default**: needs the [library](#library-setup). |
| `/dictionary` | `query` (required): an Arabic word | Arabic definitions. **Experimental, off by default**: needs `UNSAFE=true` (see [Configure](#3-configure)). |
| `/source` | | Link to this source code and the license. |
| `/help` | | Everything in one reply: the chat shortcuts (`Quran 2:255`, `Bukhari 7`), the enabled commands, and the hadith collections with their languages. Commands turned off with [`KAABOT_DISABLED_COMMANDS`](#3-configure), or not set up on the server, are left out. |

## Self-hosting

### 1. Create the Discord bot

1. In the [Discord Developer Portal](https://discord.com/developers/applications), create an application and open **Bot**.
2. Under **Privileged Gateway Intents**, turn on **Message Content Intent**. Without it, slash commands work but `Quran 2:255` messages are never seen.
3. Copy the **token** (Bot → Reset Token) and the **Application ID** (General Information). Keep the token secret: anyone who has it controls the bot.
4. Invite the bot with **OAuth2 → URL Generator**: scopes `bot` and `applications.commands`, and these permissions:
   - View Channels
   - Send Messages
   - Embed Links
   - Read Message History (needed to *reply* to a message)

   Don't give it Administrator: it doesn't need it, and a leaked token would then control your whole server.
5. Run **only one copy** of the bot per token. Two copies would both answer.

### 2. Install and run

Requires [Bun](https://bun.sh) 1.4 or newer (older versions can't read this `bun.lock` format).

```shell
git clone https://github.com/designbyfaizi/kaabot
cd kaabot
bun install
```

Create a `.env` file (see [Configure](#3-configure)), then start it:

```shell
bun start
```

The log should end with `Kaab'ot is ready to go! Mashallah!`. On startup the bot registers its slash commands in every server it's in; they can take a minute to appear.

### 3. Configure

There are two places for settings. Secrets go in the **environment** (`.env`); everything else can go in either. Environment variables win over `settings.json`.

#### `.env` (environment variables)

Bun reads `.env` from the folder you start the bot in. Template:

```shell
# Required: from the Discord Developer Portal.
DISCORD_BOT_CLIENT="123456789012345678"   # Application ID
DISCORD_BOT_SECRET="your-bot-token"        # Bot token. Never commit this file!

# Optional: verse numbering. "false" = common numbering, where the Bismillah
# is not verse 1 (2:1 is "Alif Lam Mim"). Default: true (alislam.org numbering).
KAABOT_COUNT_BISMILLAH=false

# Optional: script of the Arabic text. "uthmani" or "indopak" (as on alislam.org).
# Default: indopak.
KAABOT_ARABIC_SCRIPT=uthmani

# Optional: list the written tafsirs (Tafseer-e-Kabeer, etc.) under each verse.
# Default: false.
# KAABOT_TAFSIR_BOOKS=true

# Optional: slash commands to turn off, comma-separated. They disappear from
# Discord's "/" menu and from /help. Default: none.
# KAABOT_DISABLED_COMMANDS=source,sermons,calendar,library,baiat

# Optional, experimental: enables /dictionary.
# UNSAFE=true

# Optional: registers all slash commands as /nightly-<name>, for running a test
# copy of the bot next to the real one.
# MODE=nightly
```

`.env`, `settings.json` and `.cache` are already in `.gitignore`.

| Variable | Default | Meaning |
|---|---|---|
| `DISCORD_BOT_CLIENT` | (required) | The application ID. |
| `DISCORD_BOT_SECRET` | (required) | The bot token. |
| `KAABOT_COUNT_BISMILLAH` | `true` | `false`, `0`, `no` or `off` switch to common numbering. Same as `countBismillah` below. |
| `KAABOT_ARABIC_SCRIPT` | `indopak` | `uthmani` or `indopak`. Same as `arabicScript` below. |
| `KAABOT_DISABLED_COMMANDS` | unset | Comma-separated command names to turn off, e.g. `source,baiat`. Same as `disabledCommands` below. |
| `KAABOT_TAFSIR_BOOKS` | `false` | `true` lists the written tafsirs under single-verse replies. Same as `tafsirBooks` below. |
| `UNSAFE` | unset | `true` enables the experimental `/dictionary` command. |
| `MODE` | unset | `nightly` prefixes every command with `nightly-`. |

#### `settings.json` (optional)

Put it in the folder you start the bot in. Every field is optional; missing fields use the defaults below. Template with all fields:

```json
{
  "countBismillah": false,
  "arabicScript": "uthmani",
  "tafsirBooks": false,
  "disabledCommands": ["source", "baiat"],
  "cache": true,
  "geolocalizationUrl": "https://nominatim.example.org",
  "logging": {
    "logCommandInvocations": true,
    "logErrors": {
      "commandRuntime": true,
      "commandRegistration": true
    }
  }
}
```

| Field | Default | Meaning |
|---|---|---|
| `countBismillah` | `true` | Count the Bismillah as verse 1 (alislam.org numbering). See [Verse numbering](#verse-numbering). |
| `arabicScript` | `"indopak"` | `"uthmani"` or `"indopak"`. |
| `disabledCommands` | `[]` | Commands to turn off. They aren't registered with Discord (so they leave the `/` menu the next time the bot starts) and `/help` doesn't list them. Someone whose Discord still shows an old copy gets "This command is turned off on this bot." |
| `tafsirBooks` | `false` | Add a **Tafsir** field to single-verse replies, linking each written tafsir on the alislam.org library that covers the verse. The tafsir class button is shown either way. |
| `cache` | `true` | Keep verses and commentary on disk in `./.cache`, so each is downloaded only once. |
| `geolocalizationUrl` | unset | URL of a Nominatim server. Enables `/salat`. |
| `logging.logCommandInvocations` | `true` | Log each command and `Quran …` message (user and server). |
| `logging.logErrors.commandRuntime` | `true` | Log errors while answering. |
| `logging.logErrors.commandRegistration` | `true` | Log errors while registering slash commands. |

JSON has no comments: copy the template without the fields you don't need. With no `settings.json` at all, the bot logs `No "settings.json" file found. Using defaults.`, which is fine.

### Verse numbering

alislam.org counts the Bismillah as **verse 1 of every surah that has one**. Most other Quran editions don't, so their numbers are one lower. Choose with `KAABOT_COUNT_BISMILLAH` / `countBismillah`:

| You type | `true` (default, alislam.org) | `false` (common numbering) |
|---|---|---|
| `2:1` | Bismillah | Alif Lam Mim |
| `2:255` | "Allah — there is no God but He…" is **2:256** | Ayat al-Kursi |
| `1:1` | Bismillah | Bismillah |
| `9:1` | First verse of At-Tawbah | First verse of At-Tawbah |

Two surahs are never shifted:

- **Al-Fatiha (1):** the Bismillah is verse 1:1 in every common numbering too.
- **At-Tawbah (9):** it has no Bismillah.

The setting applies to the `Quran …` trigger, `/verse` and `/5v`. The "Open in Quran" button always opens the matching verse on alislam.org. `/verse` can override it per lookup with `disregard-bismillah`.

### Library setup

To enable `/library`, build the library once:

```shell
bun ./books.mjs
```

It downloads most writings from alislam.org's online library (with PDFs) into `./library`, so users don't send requests to alislam.org through the bot. **The result is large, around 1 GB.** Not every writing is available as PDF, so not all are included. This step is optional; without it `/library` is unavailable.

### Geolocalization setup

To enable `/salat`, set `geolocalizationUrl` in `settings.json` to a [Nominatim](https://github.com/osm-search/Nominatim) backend. The bot detects it and enables the command.

- **Self-hosted Nominatim:** see [this guide](https://github.com/mediagis/nominatim-docker/tree/master/4.4). A cheap VPS with plenty of storage works well.
- **OpenStreetMap's public Nominatim** (`https://nominatim.openstreetmap.org`): has **strict** rate limits and requires attribution somewhere in your server. Read their [usage policy](https://operations.osmfoundation.org/policies/nominatim/).

### Running it as a service

Anything that keeps `bun start` running and restarts it on failure works. Notes:

- **Start it in a writable folder.** The bot reads `./settings.json` and writes `./.cache` relative to its working directory.
- **The cache is safe to delete** (`rm -rf .cache`); it refills by itself.
- **[sharp](https://sharp.pixelplumbing.com/)** (an image dependency) ships prebuilt binaries that need `libstdc++`. On minimal systems such as NixOS, put it on `LD_LIBRARY_PATH`.
- **Example systemd unit**, with the token in a root-only file:

  ```ini
  [Unit]
  Description=Kaab'ot Discord bot
  Wants=network-online.target
  After=network-online.target

  [Service]
  ExecStart=/usr/local/bin/bun /opt/kaabot/src/index.ts
  # DISCORD_BOT_CLIENT=… and DISCORD_BOT_SECRET=…, chmod 600
  EnvironmentFile=/etc/kaabot.env
  Environment=KAABOT_COUNT_BISMILLAH=false KAABOT_ARABIC_SCRIPT=uthmani
  DynamicUser=yes
  StateDirectory=kaabot
  WorkingDirectory=/var/lib/kaabot
  Restart=always
  RestartSec=10

  [Install]
  WantedBy=multi-user.target
  ```

## Troubleshooting

| Problem | Fix |
|---|---|
| `/verse` works, but `Quran 2:255` gets no reply anywhere | Turn on **Message Content Intent** in the Developer Portal (Bot → Privileged Gateway Intents) and restart the bot. |
| The bot answers in some channels only | It's Discord permissions, not the bot. The bot needs **View Channels, Send Messages, Embed Links and Read Message History** in that channel. Server-wide role permissions lose to a channel's own overrides: add the bot on the **category or channel** (Edit Channel → Permissions). Category permissions only reach channels that are *synced* to the category. **Server Settings → Roles → (bot role) → ⋯ → View Server As Role** shows what the bot can see. |
| Log shows `Missing Permissions` / `50013` | Send Messages or Embed Links is missing in that channel. |
| Log shows `160002` | Read Message History is missing in that channel. |
| Slash commands don't appear | Invite the bot with the `applications.commands` scope, restart it, and wait a minute. |
| `TokenInvalid` | Wrong or reset token in `DISCORD_BOT_SECRET`. |
| `Disallowed intents` | Message Content Intent is off in the Developer Portal. |
| Arabic shows ▯ boxes on Linux | Your system picks a font without the Quranic marks (often DejaVu Sans). Install Noto Naskh Arabic (e.g. `noto-fonts`) and prefer it in `~/.config/fontconfig/fonts.conf`, then fully restart Discord. Windows, macOS and phones are fine. |
| `Quran 1:1` shows the Bismillah with common numbering | That's correct: Al-Fatiha's verse 1 is the Bismillah in every numbering. |
| "The Quran API is not responding" | api.openquran.com / api.readquran.app is down for a moment. Verses and commentary already in the cache keep working. |

## What's different in this fork

| Change | Details |
|---|---|
| Bun | Runs with `bun start`. The lockfile is `bun.lock`, migrated from pnpm with the same versions. |
| Plain-text trigger | [`Quran 2:255`](#typing-quran-2255) anywhere in a message, several per message, with `ur` and `5v` options. Needs the Message Content intent. |
| Verse numbering | `KAABOT_COUNT_BISMILLAH` environment setting. Al-Fatiha is no longer shifted (the original shifted it, so `1:7` found nothing). |
| Arabic | Full script with diacritics, shown first. Choose Uthmani or Indo-Pak with `KAABOT_ARABIC_SCRIPT`. The `﴿۳۴﴾` verse marks are removed, because they follow alislam.org's numbering. |
| Discord limits | Long ranges are cut to what fits in an embed. Several references are spread over several replies when needed. |
| Disk cache | Verses and commentary are saved in `./.cache` and survive restarts. |
| `/5v` | Works again. The old alislam.org page viewer is gone, so commentary now comes from the API behind the alislam.org Quran app, as text with page buttons. Page-number lookups were removed. |
| Tafsir links | Verse replies get a **📺 Urdu Tafsir (Video)** button (Tarjamatul Quran class, at the verse), from the same API. Links to the written tafsirs are optional (`KAABOT_TAFSIR_BOOKS`). |
| `/hadith` | Works again. sunnah.com blocks the bot, so hadith now come from [hadith-api](https://github.com/fawazahmed0/hadith-api), keeping sunnah.com's numbers (including Sahih Muslim's `2937a` style). Accepts pasted sunnah.com links, shows grades, and pages long hadith. Typing [`Bukhari 7`](#hadith-bukhari-7) in chat works too. |

The Quran text, translations and commentary belong to their publishers (alislam.org / the Ahmadiyya Muslim Community). The bot fetches them on demand and caches them on the server; they are not part of this repository.

## License

This work is licensed under the GNU Affero General Public License (AGPL) Version 3. If you run a modified version as a public bot, you must offer its source to its users. `/source` links to it, so point that at your fork. For more information, consult [the license file](LICENSE).

Original work © 2024 Louka Ménard Blondin.
