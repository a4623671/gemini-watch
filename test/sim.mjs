import './hooks.mjs'
import { readFileSync } from 'node:fs'

const ROOT = new URL('../', import.meta.url)
let runs = 0

export const recording = () => new Uint8Array(readFileSync(new URL('fixtures/tone.opus', import.meta.url)))

export const geminiSays = (question, answer) => ({
  status: 200,
  body: {
    candidates: [
      { content: { parts: [{ text: JSON.stringify({ question, answer }) }] }, finishReason: 'STOP' },
    ],
  },
})

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// Starts the whole app with a fake watch, phone and Google. Only one runs at a time.
export async function startApp(options = {}) {
  const run = ++runs
  const world = {
    width: 466,
    height: 466,
    widgets: [],
    files: new Map(),
    settings: new Map([['apiKey', 'test-key']]),
    messages: [],
    calls: [],
    mic: 2,
    micAnswer: 2,
    maxTimeoutMs: 200,
    recordingBytes: recording(),
    gemini: async () => geminiSays('今天星期幾', '今天是星期五。'),
    ...options,
  }
  globalThis.__world = world
  globalThis.getApp = () => ({ globalData: world.globalData })
  globalThis.App = (app) => (world.globalData = app.globalData)
  globalThis.AppSideService = (service) => (world.service = service)
  globalThis.Page = (page) => (world.nextPage = page)
  globalThis.fetch = (request) => {
    world.calls.push(request)
    return world.gemini(request)
  }
  const load = (path) => import(new URL(`${path}.js?run=${run}`, ROOT).href)

  const pages = {}
  world.open = async (url) => {
    if (world.page && world.page.onDestroy) world.page.onDestroy()
    world.widgets = []
    if (!pages[url]) {
      await load(url)
      pages[url] = world.nextPage
    }
    world.page = Object.create(pages[url])
    world.url = url
    if (world.page.onInit) world.page.onInit()
    world.page.build()
  }

  await load('app')
  await load('app-side/index')
  await world.open('page/index')

  const texts = () => world.widgets.map((item) => item.options.text).filter(Boolean)
  return {
    world,
    texts,
    sees: (text) => texts().some((item) => item.includes(text)),
    async tap(text) {
      const button = world.widgets.find((item) => item.type === 'BUTTON' && item.options.text === text)
      if (!button) throw new Error(`no button "${text}" on screen, only: ${texts().join(' | ')}`)
      button.options.click_func()
      await wait(10)
    },
    async until(text, ms = 4000) {
      const end = Date.now() + ms
      while (!texts().some((item) => item.includes(text))) {
        if (Date.now() > end) throw new Error(`"${text}" never appeared, screen shows: ${texts().join(' | ')}`)
        await wait(5)
      }
    },
    async askOnce() {
      await this.tap('說話')
      await wait(600)
      await this.tap('說完了')
    },
    close: () => world.page.onDestroy && world.page.onDestroy(),
  }
}
