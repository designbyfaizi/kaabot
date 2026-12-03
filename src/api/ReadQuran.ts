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

// Client for api.readquran.app, the API behind the alislam.org Quran app.
// Used for the Five Volume Commentary.

import cache from "../cache"

export interface CommentaryNote {
  /** Letter refs ("a") are cross-references, numbered refs ("262") commentary. */
  ref: string
  /** HTML. */
  note: string
}

export interface FiveVolumeEntry {
  chapter: number
  /** Verse number as on alislam.org (Bismillah counted). */
  verse: number
  /** The Five Volume Commentary's translation, HTML with [ref] markers. */
  text: string
  notes: CommentaryNote[]
}

/**
 * Five Volume Commentary entry for one verse (alislam.org numbering), cached
 * on disk so each verse is downloaded only once.
 */
export async function fiveVolumeEntry(
  chapter: number,
  verse: number
): Promise<FiveVolumeEntry> {
  const key = `commentary/v5/${chapter}/${verse}`
  const cached = (await cache.get("commentary", key)) as FiveVolumeEntry | undefined
  if (cached) {
    return cached
  }

  const request = await fetch(
    `https://api.readquran.app/chapter/${chapter}:${verse}-${verse}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ v5: true, f: 1, hover: 0 }),
    }
  )
  if (!request.ok) {
    throw new Error(
      `The commentary API is not responding (HTTP ${request.status}). Try again later.`
    )
  }

  const result = (await request.json()) as {
    ch: number
    v: number
    v5?: { text: string; notes?: CommentaryNote[] }
  }[]
  const found = result.find((r) => r.ch === chapter && r.v === verse)
  if (!found?.v5) {
    throw new Error("The Five Volume Commentary has no entry for this verse.")
  }

  const entry: FiveVolumeEntry = {
    chapter,
    verse,
    text: found.v5.text,
    notes: found.v5.notes ?? [],
  }
  await cache.set("commentary", key, entry)
  return entry
}
