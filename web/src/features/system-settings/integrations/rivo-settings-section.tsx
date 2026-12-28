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
import { useTranslation } from 'react-i18next'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

import { SettingsSwitchField } from '../components/settings-form-layout'

export interface RivoSettingsValues {
  RivoEnabled: boolean
  RivoSandbox: boolean
  RivoMerchantId: string
  RivoSecretKey: string
  RivoCurrency: string
  RivoUnitPrice: number
  RivoMinTopUp: number
  RivoMinAmountVND: number
  RivoMaxAmountVND: number
  RivoNotifyUrl: string
  RivoReturnUrl: string
}

interface RivoSettingsSectionProps {
  values: RivoSettingsValues
  onValueChange: <K extends keyof RivoSettingsValues>(
    key: K,
    value: RivoSettingsValues[K]
  ) => void
  errors?: Partial<Record<'RivoMinAmountVND' | 'RivoMaxAmountVND', string>>
}

export function RivoSettingsSection(props: RivoSettingsSectionProps) {
  const { t } = useTranslation()
  const { values, onValueChange, errors } = props

  return (
    <div className='space-y-4 pt-4'>
      <div>
        <h3 className='text-lg font-medium'>{t('Rivo VietQR Gateway')}</h3>
        <p className='text-muted-foreground text-sm'>
          {t('Vietnam VietQR bank transfer payment gateway (VND).')}
        </p>
      </div>

      <Alert>
        <AlertTitle>{t('Transaction limits & webhook')}</AlertTitle>
        <AlertDescription className='space-y-1 text-xs'>
          <p>
            {t(
              'Configure single-transaction VND limits according to the product limits enabled in your Rivo merchant dashboard (e.g. 100,000 or 500,000 VND).'
            )}
          </p>
          <p>
            {t('Webhook URL:')}{' '}
            <code className='bg-muted rounded px-1 py-0.5 text-xs'>
              {'<ServerAddress>/api/rivo/webhook'}
            </code>
          </p>
        </AlertDescription>
      </Alert>

      {values.RivoSandbox && (
        <Alert>
          <AlertTitle>{t('Rivo sandbox')}</AlertTitle>
          <AlertDescription className='text-xs'>
            {t(
              'Sandbox mode is enabled. Payments use the Rivo test environment.'
            )}
          </AlertDescription>
        </Alert>
      )}

      <div className='grid gap-4 sm:grid-cols-2'>
        <SettingsSwitchField
          checked={values.RivoEnabled}
          onCheckedChange={(checked) => onValueChange('RivoEnabled', checked)}
          label={t('Enable Rivo')}
          className='py-0'
        />
        <SettingsSwitchField
          checked={values.RivoSandbox}
          onCheckedChange={(checked) => onValueChange('RivoSandbox', checked)}
          label={t('Sandbox mode')}
          className='py-0'
        />
      </div>

      <div className='grid gap-4 md:grid-cols-2'>
        <div className='grid gap-1.5'>
          <Label htmlFor='rivo-merchant-id'>{t('Merchant ID')}</Label>
          <Input
            id='rivo-merchant-id'
            autoComplete='off'
            value={values.RivoMerchantId}
            onChange={(event) =>
              onValueChange('RivoMerchantId', event.target.value)
            }
          />
        </div>
        <div className='grid gap-1.5'>
          <Label htmlFor='rivo-secret-key'>{t('Secret Key')}</Label>
          <Input
            id='rivo-secret-key'
            type='password'
            autoComplete='new-password'
            placeholder={t('Leave blank to keep the existing key')}
            value={values.RivoSecretKey}
            onChange={(event) =>
              onValueChange('RivoSecretKey', event.target.value)
            }
          />
          <p className='text-muted-foreground text-xs'>
            {t('Leave blank unless updating the Rivo secret key')}
          </p>
        </div>
      </div>

      <div className='grid gap-4 md:grid-cols-3'>
        <div className='grid gap-1.5'>
          <Label htmlFor='rivo-currency'>{t('Currency')}</Label>
          <Input
            id='rivo-currency'
            value={values.RivoCurrency || 'VND'}
            disabled
          />
        </div>
        <div className='grid gap-1.5'>
          <Label htmlFor='rivo-unit-price'>{t('Unit price (VND)')}</Label>
          <Input
            id='rivo-unit-price'
            type='number'
            step={100}
            min={0}
            value={values.RivoUnitPrice}
            onChange={(event) =>
              onValueChange(
                'RivoUnitPrice',
                event.target.value === '' ? 0 : event.target.valueAsNumber
              )
            }
          />
          <p className='text-muted-foreground text-xs'>
            {t('VND per 1 quota unit, e.g. 25500')}
          </p>
        </div>
        <div className='grid gap-1.5'>
          <Label htmlFor='rivo-min-topup'>{t('Minimum top-up quantity')}</Label>
          <Input
            id='rivo-min-topup'
            type='number'
            min={1}
            value={values.RivoMinTopUp}
            onChange={(event) =>
              onValueChange(
                'RivoMinTopUp',
                event.target.value === '' ? 1 : event.target.valueAsNumber
              )
            }
          />
          <p className='text-muted-foreground text-xs'>
            {t('Also enforced against the minimum single-transaction VND limit')}
          </p>
        </div>
      </div>

      <div className='grid gap-4 md:grid-cols-2'>
        <div className='grid gap-1.5'>
          <Label htmlFor='rivo-min-amount-vnd'>
            {t('Minimum single-transaction amount (VND)')}
          </Label>
          <Input
            id='rivo-min-amount-vnd'
            type='number'
            min={1}
            step={1000}
            aria-invalid={Boolean(errors?.RivoMinAmountVND)}
            value={values.RivoMinAmountVND}
            onChange={(event) =>
              onValueChange(
                'RivoMinAmountVND',
                event.target.value === '' ? 0 : event.target.valueAsNumber
              )
            }
          />
          <p className='text-muted-foreground text-xs'>
            {t(
              'Set according to the product limit enabled in your Rivo merchant dashboard, e.g. 100000 or 500000'
            )}
          </p>
          {errors?.RivoMinAmountVND && (
            <p className='text-destructive text-xs'>
              {t(errors.RivoMinAmountVND)}
            </p>
          )}
        </div>
        <div className='grid gap-1.5'>
          <Label htmlFor='rivo-max-amount-vnd'>
            {t('Maximum single-transaction amount (VND)')}
          </Label>
          <Input
            id='rivo-max-amount-vnd'
            type='number'
            min={1}
            step={1000}
            aria-invalid={Boolean(errors?.RivoMaxAmountVND)}
            value={values.RivoMaxAmountVND}
            onChange={(event) =>
              onValueChange(
                'RivoMaxAmountVND',
                event.target.value === '' ? 0 : event.target.valueAsNumber
              )
            }
          />
          <p className='text-muted-foreground text-xs'>
            {t(
              'Set according to the product limit enabled in your Rivo merchant dashboard, e.g. 299000000'
            )}
          </p>
          {errors?.RivoMaxAmountVND && (
            <p className='text-destructive text-xs'>
              {t(errors.RivoMaxAmountVND)}
            </p>
          )}
        </div>
      </div>

      <div className='grid gap-4 md:grid-cols-2'>
        <div className='grid gap-1.5'>
          <Label htmlFor='rivo-notify-url'>
            {t('Callback notification URL')}
          </Label>
          <Input
            id='rivo-notify-url'
            placeholder='https://example.com/api/rivo/webhook'
            value={values.RivoNotifyUrl}
            onChange={(event) =>
              onValueChange('RivoNotifyUrl', event.target.value)
            }
          />
          <p className='text-muted-foreground text-xs'>
            {t('Optional. Leave blank to use server address + /api/rivo/webhook')}
          </p>
        </div>
        <div className='grid gap-1.5'>
          <Label htmlFor='rivo-return-url'>{t('Payment return URL')}</Label>
          <Input
            id='rivo-return-url'
            placeholder='https://example.com/wallet'
            value={values.RivoReturnUrl}
            onChange={(event) =>
              onValueChange('RivoReturnUrl', event.target.value)
            }
          />
          <p className='text-muted-foreground text-xs'>
            {t('Optional redirect URL after payment completion')}
          </p>
        </div>
      </div>
    </div>
  )
}
