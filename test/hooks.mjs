// Sends '@zos/*' and '@zeppos/zml/*' imports to the stand-ins in fakes.mjs, and gives every
// simulated watch its own copy of the app's modules.
import { registerHooks } from 'node:module'

const FAKES = new URL('./fakes.mjs', import.meta.url).href

registerHooks({
  resolve(specifier, context, next) {
    if (/^@zos\/|^@zeppos\//.test(specifier)) return { url: FAKES, shortCircuit: true }
    const result = next(specifier, context)
    const run = new URL(context.parentURL || 'file:///').searchParams.get('run')
    if (run && result.url.startsWith('file:') && result.url !== FAKES) {
      return { ...result, url: `${result.url.split('?')[0]}?run=${run}` }
    }
    return result
  },
})
