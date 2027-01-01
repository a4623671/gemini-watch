// One very tall text box is risky on a watch, so a long answer becomes several shorter ones,
// cut at line breaks and then at the end of sentences.
export function splitForDisplay(text, max = 180) {
  const out = []
  for (const line of String(text).split('\n')) {
    let rest = line.trim()
    while (rest.length > max) {
      const head = rest.slice(0, max)
      const stop = Math.max(...['。', '！', '？', '；', '. ', '，', ' '].map((mark) => head.lastIndexOf(mark)))
      const at = stop > max / 2 ? stop + 1 : max
      out.push(rest.slice(0, at).trim())
      rest = rest.slice(at).trim()
    }
    if (rest) out.push(rest)
  }
  return out
}
