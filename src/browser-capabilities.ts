export type BrowserKind='embedded'|'ios-safari'|'ios-other'|'samsung'|'android-chrome'|'desktop-chrome'|'other'

export function browserKind(userAgent:string,platform:string='',touchPoints=0):BrowserKind {
  const apple=/iPhone|iPod|iPad/iu.test(userAgent)||(platform==='MacIntel'&&touchPoints>1)
  if(/FBAN|FBAV|Instagram|WhatsApp|TikTok|Snapchat|\bLine\/|GSA\/|; wv\)|WebView/iu.test(userAgent)) return 'embedded'
  if(apple) return /Safari\//iu.test(userAgent)&&!/CriOS|FxiOS|EdgiOS|OPiOS/iu.test(userAgent)?'ios-safari':'ios-other'
  if(/SamsungBrowser\//iu.test(userAgent)) return 'samsung'
  if(/Chrome\//iu.test(userAgent)&&!/EdgA|OPR|UCBrowser|DuckDuckGo/iu.test(userAgent)) {
    return /Android/iu.test(userAgent)?'android-chrome':'desktop-chrome'
  }
  return 'other'
}
export const currentBrowser=()=>browserKind(navigator.userAgent,navigator.platform,navigator.maxTouchPoints)
