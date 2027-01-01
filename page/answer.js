import { replace } from '@zos/router'
import { align, createWidget, getTextLayout, text_style, widget } from '@zos/ui'
import { splitForDisplay } from '../shared/text.js'
import { COLOR, HEIGHT, WIDTH, allowSleep, keepAwake } from '../utils/screen.js'

const MARGIN = 46
const TEXT_WIDTH = WIDTH - MARGIN * 2
const READING_MS = 60000

// Draws wrapped text and returns where the next block starts. The page itself scrolls.
function addBlock(text, y, size, color) {
  const layout = getTextLayout(text, { text_size: size, text_width: TEXT_WIDTH, wrapped: 1 })
  createWidget(widget.TEXT, {
    x: MARGIN,
    y,
    w: TEXT_WIDTH,
    h: layout.height,
    text,
    text_size: size,
    color,
    align_h: align.LEFT,
    align_v: align.TOP,
    text_style: text_style.WRAP,
  })
  return y + layout.height
}

Page({
  build() {
    const { question, answer } = getApp().globalData
    keepAwake(READING_MS)

    let y = Math.round(HEIGHT * 0.17)
    if (question) y = addBlock(question, y, 26, COLOR.muted) + 16
    splitForDisplay(answer).forEach((text) => {
      y = addBlock(text, y, 34, COLOR.text) + 8
    })

    createWidget(widget.BUTTON, {
      x: WIDTH / 2 - 125,
      y: y + 24,
      w: 250,
      h: 74,
      radius: 37,
      text: '再問一題',
      text_size: 32,
      color: COLOR.text,
      normal_color: COLOR.blue,
      press_color: COLOR.bluePress,
      click_func: () => {
        getApp().globalData.recordOnOpen = true
        replace({ url: 'page/index' })
      },
    })
    // Empty space below, so the button can be scrolled clear of the round edge.
    createWidget(widget.FILL_RECT, { x: 0, y: y + 98, w: WIDTH, h: 96, color: COLOR.background })
  },

  onDestroy() {
    allowSleep()
  },
})
