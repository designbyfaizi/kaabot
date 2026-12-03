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

import settings from "./settings"

/**
 * How much to add to a user's verse number to get alislam.org's numbering.
 *
 * alislam.org numbers the Bismillah as verse 1 of every chapter that has one.
 * Without Bismillah counting, the user's numbers are the common numbering,
 * which is one lower. Chapter 1 (Al-Fatiha) is numbered the same either way,
 * and chapter 9 (At-Tawbah) has no Bismillah, so neither is shifted.
 */
export async function bismillahOffset(
  chapter: number,
  disregardBismillah?: boolean
) {
  const { countBismillah } = await settings()
  const nobismillah =
    (disregardBismillah ?? !countBismillah) && chapter !== 1 && chapter !== 9
  return nobismillah ? 1 : 0
}
