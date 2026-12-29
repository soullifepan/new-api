/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/

/**
 * Reserved high-number range (>= 1000) for local/private channel types so they
 * never collide with upstream sequential allocations (< 1000).
 */
export const PRIVATE_CHANNEL_TYPE_MIN = 1000

/**
 * Historical ElevenLabs ID kept during Release A solely for smooth display/read
 * normalization. All frontend write paths always emit CHANNEL_TYPE_ELEVENLABS (1001).
 */
export const LEGACY_CHANNEL_TYPE_ELEVENLABS = 64

export const CHANNEL_TYPE_ELEVENLABS = 1001

export const PRIVATE_CHANNEL_TYPES = {
  [CHANNEL_TYPE_ELEVENLABS]: 'ElevenLabs',
} as const

export const PRIVATE_CHANNEL_PROVIDER_PRESENTATION = {
  [CHANNEL_TYPE_ELEVENLABS]: {
    descriptionKey: 'Connect to ElevenLabs audio and voice services',
  },
} as const

export const PRIVATE_CHANNEL_TYPE_ICONS: Record<number, string> = {
  [CHANNEL_TYPE_ELEVENLABS]: 'ElevenLabs',
}

export function normalizeChannelType(type: number): number {
  if (type === LEGACY_CHANNEL_TYPE_ELEVENLABS) {
    return CHANNEL_TYPE_ELEVENLABS
  }
  return type
}

export function isPrivateChannelType(type: number): boolean {
  return type >= PRIVATE_CHANNEL_TYPE_MIN
}
