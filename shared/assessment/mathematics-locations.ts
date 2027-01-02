import type { Catalogue, Coordinate } from './schema'

export const mathematicsTextbookId='pectaa-mathematics-10-em-ncp23'

export function textbookMathematics(catalogue:Catalogue) {
  return catalogue.id===mathematicsTextbookId&&catalogue.grade===10&&catalogue.subject==='mathematics'
}

const itemNumber=/^q-[1-9][0-9]*$/u
const partNumber=/^part-[1-9][0-9]*$/u

export function numberedLocator(ref:Coordinate) {
  return itemNumber.test(ref.item??'')&&(!ref.part||partNumber.test(ref.part))
}
