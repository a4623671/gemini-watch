// The whole flow: taps on the watch, messages to the phone, and the call to Google.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { geminiSays, startApp, wait } from './sim.mjs'

const googleError = (code, reason) => async () => ({
  status: code,
  body: JSON.stringify({ error: { code, message: 'x', details: reason ? [{ reason }] : [] } }),
})

async function askAndExpect(options, title) {
  const app = await startApp(options)
  await app.askOnce()
  await app.until(title)
  return app
}

test('a spoken question comes back as an answer', async () => {
  const app = await startApp()
  assert.ok(app.sees('按一下開始問'))
  await app.askOnce()
  await app.until('今天是星期五。')
  assert.equal(app.world.url, 'page/answer')
  assert.ok(app.sees('今天星期幾'))
  assert.equal(app.world.calls.length, 1)

  const call = app.world.calls[0]
  assert.match(call.url, /models\/gemini-3\.5-flash-lite:generateContent$/)
  assert.equal(call.headers['x-goog-api-key'], 'test-key')
  assert.ok(!call.url.includes('test-key') && !call.body.includes('test-key'))
  const audio = JSON.parse(call.body).contents[0].parts[0].inlineData
  assert.equal(audio.mimeType, 'audio/ogg')
  assert.equal(Buffer.from(audio.data, 'base64').toString('latin1', 0, 4), 'OggS')
  assert.equal(app.world.files.size, 0, 'the recording is removed from the watch')
  app.close()
})

test('asking again starts recording at once', async () => {
  const app = await startApp()
  await app.askOnce()
  await app.until('今天是星期五。')
  await app.tap('再問一題')
  await app.until('請說出問題')
  assert.equal(app.world.recording, true)
  await wait(600)
  await app.tap('說完了')
  await app.until('今天是星期五。')
  assert.equal(app.world.calls.length, 2)
  app.close()
})

test('a long answer is shown in full, in blocks that do not overlap', async () => {
  const long = '這是一句用來測試長答案的句子，看看手錶怎麼排。'.repeat(20)
  const app = await startApp({ gemini: async () => geminiSays('說長一點', long) })
  await app.askOnce()
  await app.until('再問一題')
  const blocks = app.world.widgets.filter((item) => item.type === 'TEXT').map((item) => item.options)
  assert.equal(blocks.slice(1).map((item) => item.text).join(''), long)
  for (let i = 1; i < blocks.length; i += 1) assert.ok(blocks[i].y >= blocks[i - 1].y + blocks[i - 1].h)
  const button = app.world.widgets.find((item) => item.type === 'BUTTON').options
  const last = blocks[blocks.length - 1]
  assert.ok(button.y >= last.y + last.h)
  app.close()
})

test('a missing key is pointed out before and after asking', async () => {
  const app = await startApp({ settings: new Map() })
  await app.until('還沒填金鑰')
  assert.ok(app.sees('說話'))
  await app.askOnce()
  await app.until('設定裡貼上金鑰')
  assert.equal(app.world.calls.length, 0)
  app.world.settings.set('apiKey', ' new-key\n')
  await app.tap('再試一次')
  await app.until('今天是星期五。')
  assert.equal(app.world.calls[0].headers['x-goog-api-key'], 'new-key')
  app.close()
})

test('a lost phone keeps the question for another try', async () => {
  const app = await startApp({ phoneGone: true })
  await app.until('連不到手機')
  await app.askOnce()
  await app.until('確認藍牙開著')
  app.world.phoneGone = false
  await app.tap('再試一次')
  await app.until('今天是星期五。')
  app.close()
})

test('errors from Google are told apart', async () => {
  const cases = [
    [googleError(400, 'API_KEY_INVALID'), '金鑰不能用'],
    [googleError(403), '金鑰不能用'],
    [googleError(404), '找不到模型'],
    [googleError(429), '用量到上限'],
    [googleError(503), 'Google 忙線中'],
    [googleError(400), 'Google 退回請求'],
    [() => Promise.reject(new Error('offline')), '手機沒有網路'],
    [async () => ({ body: { promptFeedback: { blockReason: 'SAFETY' } } }), 'Gemini 不回答'],
    [async () => ({ body: { candidates: [{ finishReason: 'STOP' }] } }), '沒有答案'],
    [async () => geminiSays('', ''), '沒聽清楚'],
    [async () => ({ status: 200, body: '<html>' }), '出了點問題'],
  ]
  for (const [gemini, title] of cases) (await askAndExpect({ gemini }, title)).close()
})

test('microphone problems are shown', async () => {
  const denied = await startApp({ mic: 0, micAnswer: 0 })
  await denied.tap('說話')
  await denied.until('不能用麥克風')
  denied.close()

  const cannotAsk = await startApp({ mic: 0, micCannotAsk: true })
  await cannotAsk.tap('說話')
  await cannotAsk.until('不能用麥克風')
  cannotAsk.close()

  const allowed = await startApp({ mic: 0, micAnswer: 2 })
  await allowed.tap('說話')
  await allowed.until('請說出問題')
  allowed.close()

  const broken = await startApp({ micBroken: true })
  await broken.tap('說話')
  await broken.until('錄音沒成功')
  broken.close()
})

test('an empty, too short or unknown recording never reaches Google', async () => {
  for (const [bytes, title] of [
    [new Uint8Array(0), '沒有錄到聲音'],
    [new Uint8Array(400).fill(7), '錄音檔看不懂'],
  ]) {
    const app = await askAndExpect({ recordingBytes: bytes }, title)
    assert.equal(app.world.calls.length, 0)
    app.close()
  }
  const app = await startApp()
  await app.tap('說話')
  await app.tap('說完了')
  await app.until('沒有錄到聲音')
  app.close()
})

test('cancelling works in every step and late replies are ignored', async () => {
  let answer
  const app = await startApp({ gemini: () => new Promise((resolve) => (answer = resolve)), maxTimeoutMs: 5000 })
  await app.tap('說話')
  await app.tap('取消')
  assert.ok(app.sees('已取消'))
  assert.equal(app.world.recording, false)
  await wait(400)

  await app.askOnce()
  await app.until('Gemini 思考中')
  await app.tap('取消')
  answer(geminiSays('問題', '太晚的答案'))
  await wait(50)
  assert.ok(app.sees('已取消'))
  assert.equal(app.world.url, 'page/index')
  app.close()
})

test('recording stops by itself at the limit', async () => {
  const app = await startApp()
  await app.tap('說話')
  app.world.page.startedAt -= 30000
  await app.until('今天是星期五。')
  app.close()
})

test('the settings test reports success and failure', async () => {
  const app = await startApp()
  const press = async () => {
    app.world.service.onSettingsChange({ key: 'testRequest', newValue: '1' })
    await wait(20)
    return app.world.settings.get('testResult')
  }
  assert.match(await press(), /^可以用，gemini-3\.5-flash-lite/)
  app.world.gemini = googleError(429)
  assert.match(await press(), /^用量到上限/)
  app.world.settings.delete('apiKey')
  assert.equal(await press(), '請先貼上金鑰。')
  app.close()
})
