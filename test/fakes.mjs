// Stand-ins for the watch and phone APIs. They do what the docs say and nothing more.
const world = () => globalThis.__world

// @zos/ui
export const widget = { TEXT: 'TEXT', BUTTON: 'BUTTON', ARC: 'ARC', FILL_RECT: 'FILL_RECT' }
export const align = { LEFT: 'left', CENTER_H: 'center', CENTER_V: 'middle', TOP: 'top' }
export const text_style = { WRAP: 'wrap', NONE: 'none' }
export const prop = { MORE: 'MORE', TEXT: 'TEXT' }

export function createWidget(type, options) {
  const item = {
    type,
    options: { ...options },
    alive: true,
    setProperty(name, value) {
      if (!this.alive) throw new Error(`setProperty on a deleted ${type}`)
      if (name === prop.TEXT) this.options.text = value
      else Object.assign(this.options, value)
    },
  }
  world().widgets.push(item)
  return item
}

export function deleteWidget(item) {
  if (!item.alive) throw new Error('widget deleted twice')
  item.alive = false
  world().widgets = world().widgets.filter((other) => other !== item)
}

// Full-width characters take one text size, others about half.
export function getTextLayout(text, { text_size, text_width }) {
  let rows = 1
  let width = 0
  for (const char of text) {
    const step = char.charCodeAt(0) > 0x2e7f ? text_size : text_size * 0.55
    if (width + step > text_width) {
      rows += 1
      width = 0
    }
    width += step
  }
  return { width: text_width, height: Math.ceil(rows * text_size * 1.35), rows, result: 0, text }
}

// @zos/router
export const replace = ({ url }) => world().open(url)

// @zos/device
export const getDeviceInfo = () => ({ width: world().width, height: world().height })

// @zos/display
export const setPageBrightTime = ({ brightTime }) => (world().awakeMs = brightTime)
export const resetPageBrightTime = () => (world().awakeMs = 0)
export const pauseDropWristScreenOff = () => 0
export const resetDropWristScreenOff = () => 0

// @zos/app
export const queryPermission = () => [world().mic]
export function requestPermission({ callback }) {
  if (world().micCannotAsk) return 1
  setTimeout(() => {
    world().mic = world().micAnswer
    callback([world().micAnswer])
  }, 5)
  return 0
}

// @zos/fs
const same = (path) => path.replace('data://', '')
export function rmSync({ path }) {
  if (!world().files.delete(same(path))) throw new Error('no such file')
}
export const statSync = ({ path }) => {
  const file = world().files.get(same(path))
  return file && { size: file.byteLength }
}
export const readFileSync = ({ path }) => world().files.get(same(path))

// @zos/media
export const codec = { OPUS: 'OPUS' }
export const id = { RECORDER: 'RECORDER' }
export function create() {
  const listeners = {}
  let target = null
  return {
    event: { START: 'START', STOP: 'STOP' },
    addEventListener: (name, callback) => (listeners[name] = callback),
    setFormat: (kind, options) => (target = same(options.target_file)),
    start() {
      if (world().micBroken) throw new Error('busy')
      if (world().files.has(target)) throw new Error('would append to the old recording')
      world().recording = true
    },
    stop() {
      if (!world().recording) throw new Error('not recording')
      world().recording = false
      const data = world().recordingBytes
      world().files.set(target, data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength))
      setTimeout(() => listeners.STOP && listeners.STOP(), 5)
    },
  }
}

// @zeppos/zml: messages are turned into JSON, as they are on the Bluetooth link.
export const BasePage = (page) => ({
  ...page,
  request(message, { timeout } = {}) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timeout')), Math.min(timeout, world().maxTimeoutMs))
      world().messages.push(message)
      if (world().phoneGone) return
      const wire = JSON.parse(JSON.stringify(message))
      setTimeout(() => {
        world().service.onRequest(wire, (error, reply) => {
          clearTimeout(timer)
          if (error) reject(error)
          else resolve(JSON.parse(JSON.stringify(reply)))
        })
      }, 1)
    })
  },
})
export const BaseSideService = (service) => service
export const BaseApp = (app) => app
export const settingsLib = {
  getItem: (key) => world().settings.get(key),
  setItem: (key, value) => world().settings.set(key, value),
}
