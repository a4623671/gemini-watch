import { toBase64 } from './base64.js'
import { ASK_TIMEOUT_MS, METHOD, PART_BYTES, PART_TIMEOUT_MS } from './config.js'

// Sends one recording to the phone part by part, then waits for the answer.
// `send(message, options)` is the page's request(); `isCurrent()` turns false when the person cancels.
// Resolves to a reply object, or null when cancelled.
export async function askPhone({ send, bytes, id, isCurrent, onProgress, onSent }) {
  const total = Math.ceil(bytes.length / PART_BYTES)
  try {
    for (let seq = 0; seq < total; seq += 1) {
      const part = bytes.subarray(seq * PART_BYTES, (seq + 1) * PART_BYTES)
      const reply = await send(
        { method: METHOD.PART, params: { id, seq, total, data: toBase64(part) } },
        { timeout: PART_TIMEOUT_MS },
      )
      if (!isCurrent()) return null
      if (!reply || !reply.ok) return { ok: false, code: 'PHONE_LOST' }
      onProgress((seq + 1) / total)
    }
    onSent()
    const answer = await send({ method: METHOD.ASK, params: { id } }, { timeout: ASK_TIMEOUT_MS })
    if (!isCurrent()) return null
    return answer || { ok: false, code: 'UNKNOWN' }
  } catch (error) {
    return isCurrent() ? { ok: false, code: 'PHONE_LOST' } : null
  }
}
