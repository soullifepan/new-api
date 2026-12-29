import enPrivate from './en.json'
import frPrivate from './fr.json'
import jaPrivate from './ja.json'
import ruPrivate from './ru.json'
import viPrivate from './vi.json'
import zhTWPrivate from './zh-TW.json'
import zhCNPrivate from './zh.json'

type LocaleResource = { translation: Record<string, string> }

function mergeLocale<TBase extends LocaleResource, TExtra extends LocaleResource>(
  base: TBase,
  extra: TExtra
): { translation: TBase['translation'] & TExtra['translation'] } {
  return {
    translation: {
      ...base.translation,
      ...extra.translation,
    },
  }
}

export function withPrivateLocales<
  TBase extends {
    en: LocaleResource
    zhCN: LocaleResource
    fr: LocaleResource
    ru: LocaleResource
    ja: LocaleResource
    vi: LocaleResource
    zhTW: LocaleResource
  },
>(base: TBase) {
  return {
    en: mergeLocale(base.en, enPrivate),
    zhCN: mergeLocale(base.zhCN, zhCNPrivate),
    fr: mergeLocale(base.fr, frPrivate),
    ru: mergeLocale(base.ru, ruPrivate),
    ja: mergeLocale(base.ja, jaPrivate),
    vi: mergeLocale(base.vi, viPrivate),
    zhTW: mergeLocale(base.zhTW, zhTWPrivate),
  } as const
}
