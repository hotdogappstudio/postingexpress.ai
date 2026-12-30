// Settings of the part that gives every public page its address per language (/ja/pricing).
// The words of each language are not kept here but in i18n/phrases/ (see shared/utils/phrases.ts).
export default defineI18nConfig(() => ({
  legacy: false,
  fallbackLocale: 'en',
  missingWarn: false,
  fallbackWarn: false
}))
