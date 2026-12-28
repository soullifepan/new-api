import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { getRivoOrder, isApiSuccess, requestRivoPayment } from '../../api'
import { useRivoPayment } from '../use-rivo-payment'

vi.mock('../../api', () => ({
  calculateRivoAmount: vi.fn(),
  getRivoOrder: vi.fn(),
  isApiSuccess: vi.fn(() => true),
  requestRivoPayment: vi.fn(),
}))
vi.mock('@/lib/handle-server-error', () => ({ handleServerError: vi.fn() }))

const payment = {
  trade_no: 'RIVO-1-1700000000000-abcdef',
  out_trade_no: 'OUT-1',
  qr_code: '00020101021238570010A000000727',
  cashier_url: 'https://rivo.example.test/cashier/1',
  bank_account_no: '1234567890',
  bank_name: 'Vietcombank',
  account_name: 'CONG TY ABC',
  amount: '510000',
  currency: 'VND',
  sandbox: true,
}

describe('useRivoPayment', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.resetAllMocks()
    vi.mocked(isApiSuccess).mockReturnValue(true)
    vi.mocked(requestRivoPayment).mockResolvedValue({
      success: true,
      data: payment,
    })
    vi.mocked(getRivoOrder).mockResolvedValue({
      success: true,
      data: { trade_no: payment.trade_no, status: 'pending' },
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  test('deduplicates concurrent order creation calls', async () => {
    let resolvePayment: (value: {
      success: boolean
      data: typeof payment
    }) => void = () => undefined
    vi.mocked(requestRivoPayment).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePayment = resolve
        })
    )
    const { result } = renderHook(() => useRivoPayment(vi.fn()))
    let first: Promise<boolean> | undefined
    let second: Promise<boolean> | undefined
    act(() => {
      first = result.current.start(20)
      second = result.current.start(20)
    })
    expect(requestRivoPayment).toHaveBeenCalledTimes(1)
    await act(async () => {
      resolvePayment({ success: true, data: payment })
      await first
      await second
    })
    expect(result.current.payment?.trade_no).toBe(payment.trade_no)
  })

  test('polls every 2500ms until paid and triggers onSuccess once', async () => {
    const onSuccess = vi.fn().mockResolvedValue(undefined)
    vi.mocked(getRivoOrder)
      .mockResolvedValueOnce({
        success: true,
        data: { trade_no: payment.trade_no, status: 'pending' },
      })
      .mockResolvedValueOnce({
        success: true,
        data: { trade_no: payment.trade_no, status: 'success' },
      })

    const { result } = renderHook(() => useRivoPayment(onSuccess))
    await act(async () => {
      await result.current.start(20)
    })
    await act(async () => {})
    expect(getRivoOrder).toHaveBeenCalledTimes(1)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500)
    })
    expect(getRivoOrder).toHaveBeenCalledTimes(2)
    expect(onSuccess).toHaveBeenCalledTimes(1)
    expect(result.current.payment).toBeNull()
  })

  test('stops polling after close', async () => {
    const { result } = renderHook(() => useRivoPayment(vi.fn()))
    await act(async () => {
      await result.current.start(20)
    })
    await act(async () => {})
    expect(getRivoOrder).toHaveBeenCalledTimes(1)

    act(() => result.current.close())
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000)
    })
    expect(getRivoOrder).toHaveBeenCalledTimes(1)
  })

  test('tolerates transient network failures and resets failure count on recovery', async () => {
    const onSuccess = vi.fn().mockResolvedValue(undefined)
    vi.mocked(getRivoOrder)
      .mockRejectedValueOnce(new Error('network blip 1'))
      .mockRejectedValueOnce(new Error('network blip 2'))
      .mockResolvedValueOnce({
        success: true,
        data: { trade_no: payment.trade_no, status: 'pending' },
      })
      .mockRejectedValueOnce(new Error('network blip 3'))
      .mockResolvedValueOnce({
        success: true,
        data: { trade_no: payment.trade_no, status: 'success' },
      })

    const { result } = renderHook(() => useRivoPayment(onSuccess))
    await act(async () => {
      await result.current.start(20)
    })
    await act(async () => {})
    expect(result.current.status).toBe('pending')

    // 4 more intervals cover blip 2 -> pending (reset) -> blip 3 -> success
    for (let i = 0; i < 4; i++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2500)
      })
    }

    expect(getRivoOrder).toHaveBeenCalledTimes(5)
    expect(onSuccess).toHaveBeenCalledTimes(1)
    expect(result.current.payment).toBeNull()
  })

  test('stops polling and shows network-error after 5 consecutive failures until retry', async () => {
    vi.mocked(getRivoOrder).mockRejectedValue(new Error('offline'))

    const { result } = renderHook(() => useRivoPayment(vi.fn()))
    await act(async () => {
      await result.current.start(20)
    })
    await act(async () => {})
    expect(getRivoOrder).toHaveBeenCalledTimes(1)
    expect(result.current.status).toBe('pending')

    // Failures 2, 3, 4 keep polling; failure 5 transitions to network-error.
    for (let i = 0; i < 3; i++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2500)
      })
      expect(result.current.status).toBe('pending')
    }

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500)
    })
    expect(getRivoOrder).toHaveBeenCalledTimes(5)
    expect(result.current.status).toBe('network-error')

    // Polling has stopped after hitting the failure cap.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000)
    })
    expect(getRivoOrder).toHaveBeenCalledTimes(5)

    // Manual retry resumes polling.
    vi.mocked(getRivoOrder).mockResolvedValueOnce({
      success: true,
      data: { trade_no: payment.trade_no, status: 'pending' },
    })
    await act(async () => {
      result.current.retry()
    })
    await act(async () => {})
    expect(getRivoOrder).toHaveBeenCalledTimes(6)
    expect(result.current.status).toBe('pending')
  })
})
