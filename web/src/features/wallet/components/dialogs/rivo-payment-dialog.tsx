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
import { ExternalLink } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { toIntlLocale } from '@/i18n/languages'

import { formatVndAmount } from '../../lib'
import type { RivoPayment } from '../../types'

type RivoPaymentDialogProps = {
  payment: RivoPayment | null
  status: 'pending' | 'failed' | 'expired' | 'network-error'
  onRetry: () => void
  onOpenChange: (open: boolean) => void
}

function isSafeHttpUrl(url: string | undefined): url is string {
  if (!url) return false
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

export function RivoPaymentDialog(props: RivoPaymentDialogProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const payment = props.payment
  const hasQrCode = Boolean(payment?.qr_code)
  const hasBankInfo = Boolean(
    payment?.bank_name || payment?.bank_account_no || payment?.account_name
  )
  const safeCashierUrl = isSafeHttpUrl(payment?.cashier_url)
    ? payment.cashier_url
    : undefined

  let statusText = t('Waiting for payment')
  if (props.status === 'failed') statusText = t('Payment failed')
  if (props.status === 'expired') statusText = t('Payment expired')
  if (props.status === 'network-error') statusText = t('Failed to load')

  return (
    <Dialog open={Boolean(payment)} onOpenChange={props.onOpenChange}>
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle>{t('Scan VietQR to pay')}</DialogTitle>
          <DialogDescription>
            {t('Keep this dialog open while payment is being confirmed.')}
          </DialogDescription>
        </DialogHeader>

        {payment?.sandbox && (
          <Alert>
            <AlertTitle>{t('Rivo sandbox')}</AlertTitle>
            <AlertDescription>
              {t('This is a sandbox payment. No real funds will be charged.')}
            </AlertDescription>
          </Alert>
        )}

        {payment && (
          <div className='flex flex-col items-center gap-4 py-2'>
            {hasQrCode ? (
              <div className='rounded-lg border bg-white p-3'>
                <QRCodeSVG
                  value={payment.qr_code ?? ''}
                  size={220}
                  level='M'
                />
              </div>
            ) : (
              <Alert variant='destructive'>
                <AlertTitle>{t('Payment request failed')}</AlertTitle>
                <AlertDescription>
                  {t(
                    'The order is being checked. Do not submit another payment request.'
                  )}
                </AlertDescription>
              </Alert>
            )}

            {props.status === 'network-error' && (
              <Alert variant='destructive'>
                <AlertTitle>{t('Failed to load')}</AlertTitle>
                <AlertDescription>
                  <Button
                    type='button'
                    size='sm'
                    variant='outline'
                    onClick={props.onRetry}
                  >
                    {t('Retry')}
                  </Button>
                </AlertDescription>
              </Alert>
            )}

            <dl className='w-full space-y-2 text-sm'>
              {payment.amount && (
                <div className='flex items-center justify-between gap-4'>
                  <dt className='text-muted-foreground'>
                    {t('Amount to pay:')}
                  </dt>
                  <dd className='font-semibold'>
                    {formatVndAmount(payment.amount, locale)}
                  </dd>
                </div>
              )}

              {hasBankInfo && (
                <div className='bg-muted/40 space-y-2 rounded-lg border p-3'>
                  {payment.bank_name && (
                    <div className='flex items-center justify-between gap-2'>
                      <dt className='text-muted-foreground shrink-0 text-xs'>
                        {t('Bank name')}
                      </dt>
                      <dd className='flex min-w-0 items-center gap-1'>
                        <span className='truncate font-medium'>
                          {payment.bank_name}
                        </span>
                        <CopyButton
                          value={payment.bank_name}
                          size='icon'
                          variant='ghost'
                          className='h-6 w-6'
                          iconClassName='h-3.5 w-3.5'
                          aria-label={t('Copy bank name')}
                        />
                      </dd>
                    </div>
                  )}

                  {payment.bank_account_no && (
                    <div className='flex items-center justify-between gap-2'>
                      <dt className='text-muted-foreground shrink-0 text-xs'>
                        {t('Bank account number')}
                      </dt>
                      <dd className='flex min-w-0 items-center gap-1'>
                        <span className='truncate font-mono text-xs font-medium'>
                          {payment.bank_account_no}
                        </span>
                        <CopyButton
                          value={payment.bank_account_no}
                          size='icon'
                          variant='ghost'
                          className='h-6 w-6'
                          iconClassName='h-3.5 w-3.5'
                          aria-label={t('Copy bank account number')}
                        />
                      </dd>
                    </div>
                  )}

                  {payment.account_name && (
                    <div className='flex items-center justify-between gap-2'>
                      <dt className='text-muted-foreground shrink-0 text-xs'>
                        {t('Account holder')}
                      </dt>
                      <dd className='flex min-w-0 items-center gap-1'>
                        <span className='truncate font-medium'>
                          {payment.account_name}
                        </span>
                        <CopyButton
                          value={payment.account_name}
                          size='icon'
                          variant='ghost'
                          className='h-6 w-6'
                          iconClassName='h-3.5 w-3.5'
                          aria-label={t('Copy account holder')}
                        />
                      </dd>
                    </div>
                  )}
                </div>
              )}

              <div className='flex items-center justify-between gap-4'>
                <dt className='text-muted-foreground'>{t('Order number')}</dt>
                <dd className='flex min-w-0 items-center gap-1'>
                  <span className='max-w-52 truncate font-mono text-xs'>
                    {payment.trade_no}
                  </span>
                  <CopyButton
                    value={payment.trade_no}
                    size='icon'
                    variant='ghost'
                    className='h-6 w-6'
                    iconClassName='h-3.5 w-3.5'
                    aria-label={t('Copy order number')}
                  />
                </dd>
              </div>

              <div className='flex items-center justify-between gap-4'>
                <dt className='text-muted-foreground'>{t('Payment status')}</dt>
                <dd>{statusText}</dd>
              </div>
            </dl>

            {safeCashierUrl && (
              <Button
                type='button'
                variant='outline'
                className='w-full'
                onClick={() =>
                  window.open(safeCashierUrl, '_blank', 'noopener,noreferrer')
                }
              >
                <ExternalLink className='mr-2 h-4 w-4' />
                {t('Open payment page')}
              </Button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
