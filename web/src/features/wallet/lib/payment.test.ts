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
import { describe, expect, test } from 'vitest'

import { PAYMENT_TYPES } from '../constants'
import type { TopupInfo } from '../types'
import {
  dispatchSelectedPayment,
  getMinTopupAmount,
  getPaymentChannelLimits,
  isRivoPayment,
  isStripePayment,
  isWaffoPayment,
  isWaffoPancakePayment,
} from './payment'
import { formatVndAmount } from './format'

describe('payment type classification', () => {
  test('keeps Waffo and Waffo Pancake on their dedicated flows', () => {
    expect(isWaffoPayment(PAYMENT_TYPES.WAFFO)).toBe(true)
    expect(isWaffoPayment(PAYMENT_TYPES.WAFFO_PANCAKE)).toBe(false)
    expect(isWaffoPancakePayment(PAYMENT_TYPES.WAFFO_PANCAKE)).toBe(true)
    expect(isWaffoPancakePayment(PAYMENT_TYPES.WAFFO)).toBe(false)
    expect(isStripePayment(PAYMENT_TYPES.STRIPE)).toBe(true)
    expect(isRivoPayment(PAYMENT_TYPES.RIVO)).toBe(true)
    expect(isRivoPayment(PAYMENT_TYPES.WAFFO)).toBe(false)
  })
})

describe('VND formatting', () => {
  test('formats VND amounts as integer thousand-separated values with VND suffix', () => {
    expect(formatVndAmount(510000, 'en-US')).toBe('510,000 VND')
    expect(formatVndAmount('299000000', 'en-US')).toBe('299,000,000 VND')
    expect(formatVndAmount('invalid', 'en-US')).toBe('-')
  })
})

describe('payment dispatch', () => {
  test('keeps the selected Waffo method index through confirmation', async () => {
    const calls: string[] = []
    const success = await dispatchSelectedPayment(
      { name: 'Waffo Card', type: PAYMENT_TYPES.WAFFO },
      120,
      3,
      {
        regular: async () => {
          calls.push('regular')
          return false
        },
        waffo: async (amount, index) => {
          calls.push(`waffo:${amount}:${index}`)
          return true
        },
        waffoPancake: async () => {
          calls.push('pancake')
          return false
        },
      }
    )

    expect(success).toBe(true)
    expect(calls).toEqual(['waffo:120:3'])
  })

  test('does not create a Waffo order without a selected method index', async () => {
    let called = false
    const success = await dispatchSelectedPayment(
      { name: 'Waffo Card', type: PAYMENT_TYPES.WAFFO },
      120,
      null,
      {
        regular: async () => false,
        waffo: async () => {
          called = true
          return true
        },
        waffoPancake: async () => false,
      }
    )

    expect(success).toBe(false)
    expect(called).toBe(false)
  })
})

describe('per-channel topup limits isolation', () => {
  const multiChannelInfo: TopupInfo = {
    enable_online_topup: true,
    enable_stripe_topup: true,
    enable_waffo_topup: true,
    enable_waffo_pancake_topup: true,
    enable_alipay_native: true,
    enable_rivo_topup: true,
    pay_methods: [
      { name: 'Epay Alipay', type: 'alipay', min_topup: 1 },
      { name: 'Stripe', type: PAYMENT_TYPES.STRIPE, min_topup: 2 },
    ],
    min_topup: 1,
    stripe_min_topup: 2,
    waffo_min_topup: 3,
    waffo_pancake_min_topup: 5,
    alipay_native_min_topup: 1,
    rivo_min_topup: 20,
    rivo_max_topup: 11725,
    rivo_min_vnd: 500000,
    rivo_max_vnd: 299000000,
    amount_options: [],
    discount: {},
  }

  test('applies each channel min/max independently without leaking Rivo limits', () => {
    expect(getPaymentChannelLimits(multiChannelInfo, 'alipay', 1)).toEqual({
      min: 1,
    })
    expect(
      getPaymentChannelLimits(multiChannelInfo, PAYMENT_TYPES.STRIPE, 2)
    ).toEqual({ min: 2 })
    expect(
      getPaymentChannelLimits(multiChannelInfo, PAYMENT_TYPES.WAFFO)
    ).toEqual({ min: 3 })
    expect(
      getPaymentChannelLimits(multiChannelInfo, PAYMENT_TYPES.WAFFO_PANCAKE)
    ).toEqual({ min: 5 })
    expect(
      getPaymentChannelLimits(multiChannelInfo, PAYMENT_TYPES.ALIPAY_NATIVE)
    ).toEqual({ min: 1 })
    expect(
      getPaymentChannelLimits(multiChannelInfo, PAYMENT_TYPES.RIVO)
    ).toEqual({ min: 20, max: 11725 })
  })

  test('prefers Alipay native minimum over Rivo minimum when both are enabled without Epay/Stripe/Waffo', () => {
    const alipayAndRivo: TopupInfo = {
      ...multiChannelInfo,
      enable_online_topup: false,
      enable_stripe_topup: false,
      enable_waffo_topup: false,
      enable_waffo_pancake_topup: false,
      pay_methods: [],
    }
    expect(getMinTopupAmount(alipayAndRivo)).toBe(1)
  })
})
