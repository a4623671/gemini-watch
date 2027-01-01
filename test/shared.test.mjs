import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { fromBase64, toBase64 } from '../shared/base64.js'
import { askRequest, cleanModel, localTime, plainText, readAnswer } from '../shared/gemini.js'
import { readWatchPackets, recordingToOgg } from '../shared/opus.js'
import { splitForDisplay } from '../shared/text.js'
import { recording } from './sim.mjs'

test('base64 matches Node for every length and rejects bad text', () => {
  for (let size = 1; size < 70; size += 1) {
    const bytes = Uint8Array.from({ length: size }, (_, i) => (i * 73 + size) & 255)
    assert.equal(toBase64(bytes), Buffer.from(bytes).toString('base64'))
    assert.deepEqual(fromBase64(toBase64(bytes)), bytes)
  }
  for (const bad of ['', 'abc', 'ab*=', null]) assert.equal(fromBase64(bad), null)
})

test('a cut-off last packet is dropped, other data is refused', () => {
  const whole = recording()
  const all = readWatchPackets(whole).length
  assert.ok(all >= 100)
  assert.equal(readWatchPackets(whole.subarray(0, whole.length - 3)).length, all - 1)
  assert.equal(recordingToOgg(new TextEncoder().encode('RIFF....WAVEfmt ')), null)
  const ogg = recordingToOgg(whole).ogg
  assert.equal(recordingToOgg(ogg).ogg, ogg)
})

test('ffmpeg decodes the Ogg file without a warning', (t) => {
  const { ogg, ms } = recordingToOgg(recording())
  const run = spawnSync('ffmpeg', ['-v', 'warning', '-i', '-', '-ar', '16000', '-f', 's16le', '-'], { input: ogg })
  if (run.error) return t.skip('ffmpeg is not installed')
  assert.equal(run.stderr.toString(), '')
  assert.ok(Math.abs(run.stdout.length / 32 - ms) < 20, 'the decoded length matches')
})

test('requests', () => {
  assert.equal(cleanModel(' models/gemini-x '), 'gemini-x')
  assert.equal(cleanModel(null), 'gemini-3.5-flash-lite')
  assert.equal(localTime(new Date(2027, 0, 1, 9, 5)), '2027-01-01（星期五）09:05')
  const body = JSON.parse(askRequest({ key: 'k', audioBase64: 'AAAA', now: new Date(2027, 0, 1) }).body)
  assert.match(body.contents[0].parts[1].text, /2027-01-01/)
})

test('an answer that was cut off is still readable', () => {
  const reply = (text, finishReason) => ({ body: { candidates: [{ content: { parts: [{ text }] }, finishReason }] } })
  assert.deepEqual(readAnswer(reply('{"question":"台北\\n幾度","answer":"大約 \\"20\\" 度，而且', 'MAX_TOKENS')), {
    ok: true,
    question: '台北\n幾度',
    answer: '大約 "20" 度，而且…',
  })
  assert.equal(readAnswer(reply('直接回文字', 'STOP')).answer, '直接回文字')
  assert.equal(readAnswer(reply(JSON.stringify({ question: 'q', answer: '字'.repeat(5000) }))).answer.length, 1201)
})

test('markdown is removed and long text is split without losing anything', () => {
  assert.equal(plainText('## 標題\n\n**粗** `碼`\n- 一\n* 二'), '標題\n粗 碼\n・一\n・二')
  const text = '沒有標點的長文字'.repeat(60)
  const parts = splitForDisplay(text)
  assert.ok(parts.every((part) => part.length <= 180))
  assert.equal(parts.join(''), text)
})
