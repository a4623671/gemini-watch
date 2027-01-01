import { DEFAULT_MODEL, MAX_ANSWER_CHARS } from './config.js'

const HOST = 'https://generativelanguage.googleapis.com/v1beta/models/'

const INSTRUCTION = [
  '你是手錶上的語音助理。使用者用語音問一個問題，答案會顯示在很小的手錶螢幕上。',
  '先把聽到的問題原樣寫進 question，再把答案寫進 answer。',
  'answer 直接講重點，平常 80 字以內；使用者要求詳細說明時最多 400 字。',
  'answer 只用純文字，不要 Markdown、表格、網址或 emoji。',
  '使用者說哪種語言就用哪種語言回答；說中文時一律用繁體中文和台灣用語。',
  '你不能上網。問題需要即時資料（天氣、股價、新聞）時，直接說你查不到即時資料。',
  '聽不到人聲或完全聽不懂時，question 和 answer 都留空字串。',
].join('\n')

export function cleanModel(value) {
  const name = String(value || '').trim().replace(/^models\//, '')
  return name || DEFAULT_MODEL
}

// Keys get pasted with spaces or line breaks around or inside them.
export function cleanKey(value) {
  return String(value || '').replace(/\s+/g, '')
}

function twoDigits(value) {
  return value < 10 ? '0' + value : String(value)
}

export function localTime(date) {
  const day = ['日', '一', '二', '三', '四', '五', '六'][date.getDay()]
  return (
    `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}` +
    `（星期${day}）${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}`
  )
}

function request(key, model, body) {
  return {
    url: `${HOST}${encodeURIComponent(cleanModel(model))}:generateContent`,
    method: 'POST',
    // The key goes in a header, never in the address.
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cleanKey(key) },
    body: JSON.stringify(body),
  }
}

export function askRequest({ key, model, audioBase64, now }) {
  return request(key, model, {
    systemInstruction: { parts: [{ text: INSTRUCTION }] },
    contents: [
      {
        role: 'user',
        parts: [
          { inlineData: { mimeType: 'audio/ogg', data: audioBase64 } },
          { text: `回答錄音裡的問題。現在時間：${localTime(now)}` },
        ],
      },
    ],
    generationConfig: {
      maxOutputTokens: 2048,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: { question: { type: 'STRING' }, answer: { type: 'STRING' } },
        required: ['question', 'answer'],
        propertyOrdering: ['question', 'answer'],
      },
    },
  })
}

export function testRequest({ key, model }) {
  return request(key, model, { contents: [{ role: 'user', parts: [{ text: '只回答 OK' }] }] })
}

function parseBody(body) {
  if (body && typeof body === 'object') return body
  try {
    const value = JSON.parse(body)
    return value && typeof value === 'object' ? value : null
  } catch (error) {
    return null
  }
}

function errorCode(status, error) {
  const reasons = Array.isArray(error.details) ? error.details.map((item) => item && item.reason) : []
  const code = Number(error.code) || status
  if (reasons.includes('API_KEY_INVALID') || /api key/i.test(error.message || '')) return 'BAD_KEY'
  if (code === 401 || code === 403) return 'BAD_KEY'
  if (code === 404) return 'BAD_MODEL'
  if (code === 429) return 'QUOTA'
  if (code === 504) return 'TIMEOUT'
  if (code >= 500) return 'BUSY'
  return 'BAD_REQUEST'
}

export function plainText(text) {
  return String(text || '')
    .replace(/\r/g, '')
    .replace(/^\s*```.*$/gm, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[*-]\s+/gm, '・')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\n{2,}/g, '\n')
    .trim()
}

function limit(text, max) {
  return text.length > max ? text.slice(0, max).replace(/[\uD800-\uDBFF]$/, '') + '…' : text
}

// A reply cut off by the length limit is not valid JSON any more; keep what can still be read.
function salvage(text, field) {
  const match = new RegExp(`"${field}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)`).exec(text)
  if (!match) return ''
  try {
    return JSON.parse(`"${match[1]}"`)
  } catch (error) {
    return match[1]
  }
}

// The phone's fetch does not always report a status, so the body decides.
export function readReply(response) {
  const status = Number(response && response.status) || 0
  const body = parseBody(response && response.body)
  if (!body) return { ok: false, code: status >= 500 ? 'BUSY' : 'UNKNOWN' }
  if (body.error) return { ok: false, code: errorCode(status, body.error) }
  if (body.promptFeedback && body.promptFeedback.blockReason) return { ok: false, code: 'BLOCKED' }

  const candidate = (body.candidates || [])[0]
  if (!candidate) return { ok: false, code: 'EMPTY_ANSWER' }
  const parts = (candidate.content && candidate.content.parts) || []
  const text = parts
    .filter((part) => part && !part.thought && typeof part.text === 'string')
    .map((part) => part.text)
    .join('')
  if (!text) {
    const blocked = ['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'RECITATION', 'SPII']
    return { ok: false, code: blocked.includes(candidate.finishReason) ? 'BLOCKED' : 'EMPTY_ANSWER' }
  }
  return { ok: true, text, cut: candidate.finishReason === 'MAX_TOKENS' }
}

export function readAnswer(response) {
  const reply = readReply(response)
  if (!reply.ok) return reply

  let question = ''
  let answer = ''
  const data = parseBody(reply.text)
  if (data) {
    question = data.question
    answer = data.answer
  } else if (/^\s*\{/.test(reply.text)) {
    question = salvage(reply.text, 'question')
    answer = salvage(reply.text, 'answer')
  } else {
    answer = reply.text
  }
  question = plainText(question)
  answer = plainText(answer)
  if (!answer) return { ok: false, code: question ? 'EMPTY_ANSWER' : 'NO_SPEECH' }
  if (reply.cut) answer += '…'
  return { ok: true, question: limit(question, 200), answer: limit(answer, MAX_ANSWER_CHARS) }
}
