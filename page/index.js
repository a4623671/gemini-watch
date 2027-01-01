import { BasePage } from '@zeppos/zml/base-page'
import { replace } from '@zos/router'
import { align, createWidget, deleteWidget, prop, text_style, widget } from '@zos/ui'
import { MAX_AUDIO_BYTES, MAX_RECORD_SECONDS, METHOD, MIN_RECORD_MS, STATUS_TIMEOUT_MS } from '../shared/config.js'
import { describeError } from '../shared/errors.js'
import { askPhone } from '../shared/upload.js'
import { readRecording, removeRecording, startRecording, stopRecording, withMic } from '../utils/recorder.js'
import { COLOR, HEIGHT, WIDTH, allowSleep, keepAwake } from '../utils/screen.js'

const CENTER_X = WIDTH / 2
const RING_Y = Math.round(HEIGHT * 0.45)
const RING_RADIUS = 104
const BUTTON_RADIUS = 84
const AWAKE_MS = 120000

function clock(seconds) {
  return `0:${seconds < 10 ? '0' : ''}${seconds}`
}

Page(
  BasePage({
    onInit() {
      this.widgets = []
      this.timer = null
      this.bytes = null // kept after a failure, so the same question can be sent again
      // Goes up with every new action. Anything still running for an older number is ignored.
      this.turn = 0
    },

    build() {
      const shared = getApp().globalData
      if (shared.recordOnOpen) {
        shared.recordOnOpen = false
        this.record()
        return
      }
      this.showIdle('按一下開始問')
      this.checkPhone()
    },

    onDestroy() {
      this.turn += 1
      this.stopTimer()
      if (this.recording) stopRecording().then(removeRecording)
      allowSleep()
    },

    // ---- drawing ----

    clear() {
      this.stopTimer()
      this.widgets.forEach((item) => deleteWidget(item))
      this.widgets = []
      this.ring = null
      this.status = null
    },

    stopTimer() {
      if (this.timer) clearInterval(this.timer)
      this.timer = null
    },

    add(type, options) {
      const item = createWidget(type, options)
      this.widgets.push(item)
      return item
    },

    addText(text, y, h, options) {
      return this.add(widget.TEXT, {
        x: 50,
        y,
        w: WIDTH - 100,
        h,
        text,
        text_size: 30,
        color: COLOR.text,
        align_h: align.CENTER_H,
        align_v: align.CENTER_V,
        text_style: text_style.NONE,
        ...options,
      })
    },

    addButton(text, box, colors, onTap) {
      return this.add(widget.BUTTON, {
        text_size: 32,
        color: COLOR.text,
        radius: box.h / 2,
        ...box,
        text,
        normal_color: colors[0],
        press_color: colors[1],
        // Redrawing removes the button, so let its own tap finish first.
        click_func: () => setTimeout(onTap, 0),
      })
    },

    addRing(color, from, to) {
      const box = {
        x: CENTER_X - RING_RADIUS,
        y: RING_Y - RING_RADIUS,
        w: RING_RADIUS * 2,
        h: RING_RADIUS * 2,
        line_width: 8,
      }
      this.add(widget.ARC, { ...box, start_angle: 0, end_angle: 360, color: COLOR.track })
      this.ringOptions = { ...box, color }
      this.ring = this.add(widget.ARC, { ...this.ringOptions, start_angle: from, end_angle: to })
    },

    moveRing(from, to) {
      if (this.ring) this.ring.setProperty(prop.MORE, { ...this.ringOptions, start_angle: from, end_angle: to })
    },

    addMainButton(text, colors, onTap) {
      const size = BUTTON_RADIUS * 2
      const box = { x: CENTER_X - BUTTON_RADIUS, y: RING_Y - BUTTON_RADIUS, w: size, h: size, text_size: 38 }
      this.addButton(text, box, colors, onTap)
    },

    addCancel() {
      const box = { x: CENTER_X - 85, y: HEIGHT - 94, w: 170, h: 60, text_size: 28 }
      this.addButton('取消', box, [COLOR.grey, COLOR.greyPress], () => this.cancel())
    },

    addStatus(text, color = COLOR.text) {
      this.status = this.addText(text, RING_Y + RING_RADIUS + 6, 46, { color })
    },

    // ---- screens ----

    showIdle(hint, hintColor) {
      this.clear()
      this.addText('問 Gemini', 40, 46, { color: COLOR.muted })
      this.addRing(COLOR.blueLine, 0, 360)
      this.addMainButton('說話', [COLOR.blue, COLOR.bluePress], () => this.record())
      this.addStatus(hint, hintColor)
    },

    showRecording() {
      this.clear()
      this.addText('請說出問題', 40, 46, { color: COLOR.redLine })
      this.addRing(COLOR.redLine, -90, -90)
      this.addMainButton('說完了', [COLOR.red, COLOR.redPress], () => this.finish())
      this.addStatus(`${clock(0)} / ${clock(MAX_RECORD_SECONDS)}`)
      this.addCancel()
    },

    showWaiting(title, status) {
      this.clear()
      this.addText(title, 40, 46, { color: COLOR.muted })
      this.addRing(COLOR.blueLine, -90, -90)
      const box = { x: CENTER_X - BUTTON_RADIUS, w: BUTTON_RADIUS * 2 }
      this.status = this.addText(status, RING_Y - 30, 60, { ...box, text_size: 38 })
      this.addCancel()
    },

    showError(code) {
      this.clear()
      allowSleep()
      const { title, detail, resend } = describeError(code)
      const canResend = resend && this.bytes !== null
      this.addText(title, 64, 50, { text_size: 36 })
      this.addText(detail, 122, 128, { text_size: 28, color: COLOR.muted, text_style: text_style.WRAP })
      const main = { x: CENTER_X - 125, y: 262, w: 250, h: 74 }
      const second = { x: CENTER_X - 90, y: 352, w: 180, h: 60, text_size: 28 }
      if (canResend) {
        this.addButton('再試一次', main, [COLOR.blue, COLOR.bluePress], () => this.ask())
        this.addButton('重新錄', second, [COLOR.grey, COLOR.greyPress], () => this.record())
      } else {
        this.addButton('重新錄', main, [COLOR.blue, COLOR.bluePress], () => this.record())
      }
    },

    // ---- steps ----

    // Warns about a missing key or phone before a question is spoken for nothing.
    checkPhone() {
      const turn = this.turn
      const hint = (code) => {
        if (turn === this.turn) this.showIdle(describeError(code).title, COLOR.redLine)
      }
      this.request({ method: METHOD.STATUS }, { timeout: STATUS_TIMEOUT_MS }).then(
        (reply) => {
          if (!reply || !reply.hasKey) hint('NO_KEY')
        },
        () => hint('PHONE_LOST'),
      )
    },

    record() {
      const turn = ++this.turn
      this.bytes = null
      const start = () => {
        if (turn !== this.turn) return
        keepAwake(AWAKE_MS)
        if (!startRecording()) {
          this.showError('MIC_FAILED')
          return
        }
        this.recording = true
        this.startedAt = Date.now()
        this.showRecording()
        this.timer = setInterval(() => this.tick(), 250)
      }
      withMic(start, () => {
        if (turn === this.turn) this.showError('MIC_DENIED')
      })
    },

    tick() {
      const ms = Date.now() - this.startedAt
      const seconds = Math.min(Math.floor(ms / 1000), MAX_RECORD_SECONDS)
      this.status.setProperty(prop.TEXT, `${clock(seconds)} / ${clock(MAX_RECORD_SECONDS)}`)
      this.moveRing(-90, -90 + Math.min(ms / (MAX_RECORD_SECONDS * 1000), 1) * 360)
      if (ms >= MAX_RECORD_SECONDS * 1000) this.finish()
    },

    finish() {
      if (!this.recording) return
      this.recording = false
      const turn = ++this.turn
      const tooShort = Date.now() - this.startedAt < MIN_RECORD_MS
      this.showWaiting('收尾中', '…')
      stopRecording().then(() => {
        if (turn !== this.turn) return
        const bytes = tooShort ? null : readRecording()
        removeRecording()
        if (!bytes) {
          this.showError('EMPTY_RECORDING')
        } else if (bytes.length > MAX_AUDIO_BYTES) {
          this.showError('TOO_LONG')
        } else {
          this.bytes = bytes
          this.ask()
        }
      })
    },

    ask() {
      const turn = ++this.turn
      keepAwake(AWAKE_MS)
      this.showWaiting('傳到手機', '0%')
      askPhone({
        send: (message, options) => this.request(message, options),
        bytes: this.bytes,
        id: `${Date.now()}-${turn}`,
        isCurrent: () => turn === this.turn,
        onProgress: (part) => {
          this.status.setProperty(prop.TEXT, `${Math.round(part * 100)}%`)
          this.moveRing(-90, -90 + part * 360)
        },
        onSent: () => this.showThinking(),
      }).then((reply) => {
        if (!reply) return
        if (!reply.ok) {
          this.showError(reply.code)
          return
        }
        this.stopTimer()
        const shared = getApp().globalData
        shared.question = reply.question
        shared.answer = reply.answer
        replace({ url: 'page/answer' })
      })
    },

    showThinking() {
      this.showWaiting('Gemini 思考中', '0 秒')
      const since = Date.now()
      let angle = -90
      this.timer = setInterval(() => {
        angle = (angle + 24) % 360
        this.moveRing(angle, angle + 90)
        this.status.setProperty(prop.TEXT, `${Math.floor((Date.now() - since) / 1000)} 秒`)
      }, 200)
    },

    cancel() {
      this.turn += 1
      allowSleep()
      if (this.recording) {
        this.recording = false
        stopRecording().then(removeRecording)
      }
      this.bytes = null
      this.showIdle('已取消')
    },
  }),
)
