import { useTranslation } from 'react-i18next'
import { webVersion } from '../shared/build'
import type { PublicAndroidRelease } from '../shared/android'
import { useApi } from './api'
import { asDate, Panel } from './ui'

export function AndroidReleaseStatus() {
  const {t,i18n}=useTranslation()
  const result=useApi<{release:PublicAndroidRelease|null}>('/public/android-release')
  const release=result.data?.release
  return <Panel title="Application releases">
    <div className="inner stack">
      <div>{t('Web application version')} · <bdi>{webVersion}</bdi></div>
      <small>{t('Android releases are published with the signed package.')}</small>
      {result.isPending?<p role="status">{t('Loading…')}</p>:result.isError?<p>{t('Release status is unavailable.')}</p>:release?<dl className="release-status">
        <div><dt>{t('Latest official Android version')}</dt><dd><bdi>{release.version} ({release.versionCode})</bdi></dd></div>
        <div><dt>{t('Minimum Android version code')}</dt><dd>{release.minimumVersionCode}</dd></div>
        <div><dt>{t('Release availability')}</dt><dd>{t('Published')} · {t('Verified APK')}</dd></div>
        <div><dt>{t('Update policy')}</dt><dd>{t(release.policy==='mandatory'?'Mandatory':'Optional')}</dd></div>
        <div><dt>{t('Release date')}</dt><dd>{asDate(release.publishedAt,i18n.language)}</dd></div>
        {release.notes&&<div><dt>{t('Release notes')}</dt><dd className="pre-wrap">{release.notes}</dd></div>}
      </dl>:<p>{t('No Android release is published.')}</p>}
    </div>
  </Panel>
}
