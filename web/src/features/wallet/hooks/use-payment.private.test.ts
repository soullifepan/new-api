import { describe, expect, test } from 'vitest'

import { PAYMENT_TYPES } from '../constants'
import { requestPaymentAmount } from './use-payment'

describe('private payment amount routing', () => {
  test('uses the dedicated Rivo amount calculator', async () => {
    const calls: string[] = []
    const amount = await requestPaymentAmount(20, PAYMENT_TYPES.RIVO, {
      regular: async () => {
        calls.push('regular')
        return { success: true, data: '1' }
      },
      stripe: async () => {
        calls.push('stripe')
        return { success: true, data: '2' }
      },
      waffo: async () => {
        calls.push('waffo')
        return { success: true, data: '3' }
      },
      waffoPancake: async () => {
        calls.push('pancake')
        return { success: true, data: '4' }
      },
      rivo: async (request) => {
        calls.push(`rivo:${request.amount}`)
        return { success: true, data: '510000' }
      },
    })

    expect(amount).toBe(510000)
    expect(calls).toEqual(['rivo:20'])
  })
})
