export function download(blob:Blob,name:string) {
  const url=URL.createObjectURL(blob)
  const link=document.createElement('a')
  link.href=url
  link.download=name
  link.click()
  // Give mobile download providers time to acquire the Blob URL.
  window.setTimeout(()=>URL.revokeObjectURL(url),60_000)
}
