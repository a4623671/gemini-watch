import {
  pauseDropWristScreenOff,
  resetDropWristScreenOff,
  resetPageBrightTime,
  setPageBrightTime,
} from '@zos/display'
import { getDeviceInfo } from '@zos/device'

export const COLOR = {
  background: 0x000000,
  text: 0xffffff,
  muted: 0xa8adb5,
  track: 0x23262b,
  blue: 0x1a66d9,
  bluePress: 0x134fa8,
  blueLine: 0x6ea8ff,
  red: 0xd23b30,
  redPress: 0xa12a21,
  redLine: 0xff8a80,
  grey: 0x2b2f36,
  greyPress: 0x3b4049,
}

const device = getDeviceInfo()
export const WIDTH = device.width
export const HEIGHT = device.height

// The watch closes an app soon after its screen turns off, which would lose the question.
export function keepAwake(ms) {
  setPageBrightTime({ brightTime: ms })
  pauseDropWristScreenOff({ duration: ms })
}

export function allowSleep() {
  resetPageBrightTime()
  resetDropWristScreenOff()
}
