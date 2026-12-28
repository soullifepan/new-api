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
import { useCallback, useEffect, useRef, useState } from 'react'

import { handleServerError } from '@/lib/handle-server-error'

import {
  calculateRivoAmount,
  getRivoOrder,
  isApiSuccess,
  requestRivoPayment,
} from '../api'
import type { RivoOrder, RivoPayment } from '../types'

const POLL_INTERVAL_MS = 2500
const MAX_CONSECUTIVE_POLL_FAILURES = 5

export function useRivoPayment(onSuccess: () => Promise<void>) {
  const [payment, setPayment] = useState<RivoPayment | null>(null)
  const [status, setStatus] = useState<
    'pending' | 'failed' | 'expired' | 'network-error'
  >('pending')
  const [processing, setProcessing] = useState(false)
  const [retryCount, setRetryCount] = useState(0)
  const inFlightRef = useRef(false)
  const onSuccessRef = useRef(onSuccess)
  onSuccessRef.current = onSuccess

  const close = useCallback(() => {
    setPayment(null)
    setStatus('pending')
  }, [])

  const retry = useCallback(() => {
    setStatus('pending')
    setRetryCount((count) => count + 1)
  }, [])

  const start = useCallback(async (amount: number) => {
    if (inFlightRef.current) return false
    inFlightRef.current = true
    setProcessing(true)
    try {
      const response = await requestRivoPayment({ amount: Math.floor(amount) })
      if (
        !isApiSuccess(response) ||
        !response.data ||
        typeof response.data !== 'object'
      ) {
        if (response.trade_no) {
          setPayment({ trade_no: response.trade_no })
          setStatus('pending')
          return true
        }
        handleServerError(response)
        return false
      }
      setPayment(response.data)
      setStatus('pending')
      return true
    } catch (error) {
      handleServerError(error)
      return false
    } finally {
      inFlightRef.current = false
      setProcessing(false)
    }
  }, [])

  useEffect(() => {
    if (!payment?.trade_no) return
    let stopped = false
    let timer: number | undefined
    let polling = false
    let consecutiveFailures = 0

    const poll = async () => {
      if (stopped || polling) return
      polling = true
      let shouldSchedule = true
      try {
        const response = await getRivoOrder(payment.trade_no)
        if (stopped) return
        const order: RivoOrder | undefined = response.data
        if (isApiSuccess(response) && order?.status === 'success') {
          consecutiveFailures = 0
          setPayment(null)
          shouldSchedule = false
          await onSuccessRef.current()
          return
        }
        if (isApiSuccess(response) && order?.status === 'pending') {
          consecutiveFailures = 0
          setStatus('pending')
          return
        }
        if (
          isApiSuccess(response) &&
          (order?.status === 'failed' || order?.status === 'expired')
        ) {
          consecutiveFailures = 0
          setStatus(order.status)
          shouldSchedule = false
          return
        }
        consecutiveFailures += 1
        if (consecutiveFailures >= MAX_CONSECUTIVE_POLL_FAILURES) {
          setStatus('network-error')
          shouldSchedule = false
        }
      } catch {
        if (stopped) return
        consecutiveFailures += 1
        if (consecutiveFailures >= MAX_CONSECUTIVE_POLL_FAILURES) {
          setStatus('network-error')
          shouldSchedule = false
        }
      } finally {
        polling = false
        if (!stopped && shouldSchedule) {
          timer = window.setTimeout(poll, POLL_INTERVAL_MS)
        }
      }
    }

    void poll()
    return () => {
      stopped = true
      if (timer) window.clearTimeout(timer)
    }
  }, [payment?.trade_no, retryCount])

  return {
    payment,
    status,
    processing,
    start,
    close,
    retry,
    calculateRivoAmount,
  }
}
