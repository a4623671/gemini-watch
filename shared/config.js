export const DEFAULT_MODEL = 'gemini-3.5-flash-lite'

export const MAX_RECORD_SECONDS = 30
export const MIN_RECORD_MS = 500

// Raw bytes per Bluetooth message. Divisible by 3, so every part is valid base64 on its own.
export const PART_BYTES = 3072
export const MAX_AUDIO_BYTES = 256 * 1024
export const MAX_PARTS = Math.ceil(MAX_AUDIO_BYTES / PART_BYTES)

export const MAX_ANSWER_CHARS = 1200

export const STATUS_TIMEOUT_MS = 8000
export const PART_TIMEOUT_MS = 15000
export const GEMINI_TIMEOUT_MS = 45000
// Longer than the phone's own limit, so the phone's clearer error arrives first.
export const ASK_TIMEOUT_MS = 55000

export const METHOD = {
  STATUS: 'status',
  PART: 'part',
  ASK: 'ask',
}

// Keys in the phone's settings storage.
export const KEY_API = 'apiKey'
export const KEY_MODEL = 'model'
export const KEY_TEST = 'testRequest'
export const KEY_TEST_RESULT = 'testResult'
