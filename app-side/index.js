// Runs inside the Zepp App on the phone: collects the recording, asks Gemini, returns the answer.
import { BaseSideService, settingsLib } from '@zeppos/zml/base-side'
import { fromBase64, toBase64 } from '../shared/base64.js'
import {
  GEMINI_TIMEOUT_MS,
  KEY_API,
  KEY_MODEL,
  KEY_TEST,
  KEY_TEST_RESULT,
  MAX_PARTS,
  METHOD,
  MIN_RECORD_MS,
} from '../shared/config.js'
import { describeError } from '../shared/errors.js'
import { askRequest, cleanKey, cleanModel, readAnswer, readReply, testRequest } from '../shared/gemini.js'
import { concat, recordingToOgg } from '../shared/opus.js'

// One recording at a time; a new one replaces an unfinished one.
let upload = null

function settingsValues() {
  return { key: cleanKey(settingsLib.getItem(KEY_API)), model: cleanModel(settingsLib.getItem(KEY_MODEL)) }
}

function send(options) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject({ code: 'TIMEOUT' }), GEMINI_TIMEOUT_MS)
    fetch(options).then(
      (response) => {
        clearTimeout(timer)
        resolve(response)
      },
      () => {
        clearTimeout(timer)
        reject({ code: 'NETWORK' })
      },
    )
  })
}

function addPart(params) {
  const { id, seq, total, data } = params
  if (!id || !(total > 0 && total <= MAX_PARTS) || !(seq >= 0 && seq < total)) return false
  const bytes = fromBase64(data)
  if (!bytes) return false
  if (!upload || upload.id !== id) upload = { id, total, parts: [] }
  upload.parts[seq] = bytes
  return true
}

function takeRecording(id) {
  if (!upload || upload.id !== id) return null
  for (let i = 0; i < upload.total; i += 1) {
    if (!upload.parts[i]) return null
  }
  const bytes = concat(upload.parts)
  upload = null
  return bytes
}

async function ask(id) {
  const recording = takeRecording(id)
  if (!recording) return { ok: false, code: 'PHONE_LOST' }
  const { key, model } = settingsValues()
  if (!key) return { ok: false, code: 'NO_KEY' }

  const audio = recordingToOgg(recording)
  if (!audio) {
    console.log('unknown recording format, first bytes:', Array.from(recording.slice(0, 16)).join(' '))
    return { ok: false, code: 'BAD_AUDIO' }
  }
  if (audio.ms !== null && audio.ms < MIN_RECORD_MS) return { ok: false, code: 'EMPTY_RECORDING' }

  const reply = readAnswer(
    await send(askRequest({ key, model, audioBase64: toBase64(audio.ogg), now: new Date() })),
  )
  if (!reply.ok) console.log('Gemini call failed:', reply.code)
  return reply
}

async function testSettings() {
  const show = (text) => settingsLib.setItem(KEY_TEST_RESULT, text)
  const { key, model } = settingsValues()
  if (!key) return show('請先貼上金鑰。')
  show('測試中…')
  let code
  try {
    const reply = readReply(await send(testRequest({ key, model })))
    if (reply.ok) return show(`可以用，${model} 有回應。`)
    code = reply.code
  } catch (error) {
    code = (error && error.code) || 'UNKNOWN'
  }
  const { title, detail } = describeError(code)
  return show(`${title}：${detail}`)
}

AppSideService(
  BaseSideService({
    onInit() {},

    onRequest(req, res) {
      const params = req.params || {}
      if (req.method === METHOD.STATUS) {
        res(null, { hasKey: settingsValues().key !== '' })
      } else if (req.method === METHOD.PART) {
        res(null, { ok: addPart(params) })
      } else if (req.method === METHOD.ASK) {
        ask(params.id).then(
          (reply) => res(null, reply),
          (error) => res(null, { ok: false, code: (error && error.code) || 'UNKNOWN' }),
        )
      }
      // Other methods belong to ZML's own plugins, which answer them.
    },

    onSettingsChange({ key, newValue }) {
      if (key === KEY_TEST && newValue) testSettings()
    },

    onRun() {},
    onDestroy() {
      upload = null
    },
  }),
)
