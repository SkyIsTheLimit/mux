function terms(text: string) {
  return (
    text
      .normalize('NFKD')
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? []
  )
}

function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 0; i < a.length; i++) {
    const prior = row
    row = [i + 1]
    for (let j = 0; j < b.length; j++)
      row.push(
        Math.min(
          prior[j + 1] + 1,
          row[j] + 1,
          prior[j] + Number(a[i] !== b[j]),
        ),
      )
  }
  return row[b.length]
}

export function fuzzyChatSearch<T>(
  query: string,
  items: readonly T[],
  text: (item: T) => string,
) {
  const queryTerms = terms(query).slice(0, 12)
  if (!queryTerms.length) return []
  return items
    .map((item) => {
      const words = [...new Set(terms(text(item)))].slice(0, 512)
      const score = queryTerms.reduce((total, term) => {
        const allowance = term.length >= 7 ? 2 : term.length >= 4 ? 1 : 0
        let best = 0
        for (const candidate of words) {
          if (candidate === term) {
            best = 4
            break
          }
          if (term.length >= 3 && candidate.startsWith(term))
            best = Math.max(best, 3)
          if (
            allowance &&
            term.length <= 32 &&
            Math.abs(term.length - candidate.length) <= allowance &&
            distance(term, candidate) <= allowance
          )
            best = Math.max(best, 2)
        }
        return total + best
      }, 0)
      return { item, score }
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12)
    .map(({ item }) => item)
}
