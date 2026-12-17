import { useTranslation } from 'react-i18next'
import type { Language } from '../shared/domain'

export const languageOptions:{id:Language;name:string}[]=[
  {id:'en',name:'English'},{id:'ur',name:'اردو'},{id:'ur-Latn',name:'Roman Urdu'},
]
export function LanguagePicker() {
  const {t,i18n}=useTranslation()
  return <select className="language-toggle" aria-label={t('Display language')} value={i18n.language}
    onChange={event=>void i18n.changeLanguage(event.target.value)}>
    {languageOptions.map(row=><option key={row.id} value={row.id} lang={row.id}>{row.name}</option>)}
  </select>
}
