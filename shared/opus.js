// The watch's recorder writes bare Opus packets, not a normal audio file:
//   repeat { uint32 BE length, uint32 BE encoder state, <length> bytes of Opus }
// Gemini needs a real container, so the packets are wrapped in Ogg (RFC 3533, RFC 7845).

const MAX_PACKET_BYTES = 1500
const PACKETS_PER_PAGE = 50
const PRE_SKIP = 312
const SERIAL = 0x57415443

function readU32BE(bytes, at) {
  return ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0
}

function ascii(text) {
  const out = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i += 1) out[i] = text.charCodeAt(i)
  return out
}

function startsWith(bytes, text) {
  if (bytes.length < text.length) return false
  for (let i = 0; i < text.length; i += 1) {
    if (bytes[i] !== text.charCodeAt(i)) return false
  }
  return true
}

export function concat(parts) {
  let size = 0
  for (const part of parts) size += part.length
  const out = new Uint8Array(size)
  let at = 0
  for (const part of parts) {
    out.set(part, at)
    at += part.length
  }
  return out
}

// Packet length in samples at 48 kHz, read from the packet's first bytes (RFC 6716, 3.1).
// 0 means the bytes cannot be an Opus packet.
export function packetSamples(packet) {
  const config = packet[0] >> 3
  const code = packet[0] & 3
  let frame
  if (config < 12) frame = [480, 960, 1920, 2880][config & 3]
  else if (config < 16) frame = [480, 960][config & 1]
  else frame = [120, 240, 480, 960][config & 3]
  const count = code === 0 ? 1 : code === 3 ? (packet.length > 1 ? packet[1] & 63 : 0) : 2
  const total = frame * count
  return total <= 5760 ? total : 0 // an Opus packet holds at most 120 ms
}

// Returns [] when the bytes are not in the recorder's format. A cut-off last packet is dropped,
// because stopping the recorder can leave one behind.
export function readWatchPackets(bytes) {
  const packets = []
  let at = 0
  while (at + 8 < bytes.length) {
    const length = readU32BE(bytes, at)
    if (length === 0) break
    if (length > MAX_PACKET_BYTES) return []
    if (at + 8 + length > bytes.length) break
    const packet = bytes.subarray(at + 8, at + 8 + length)
    if (packetSamples(packet) === 0) return []
    packets.push(packet)
    at += 8 + length
  }
  return packets
}

const CRC = (() => {
  const table = new Array(256)
  for (let i = 0; i < 256; i += 1) {
    let value = (i << 24) >>> 0
    for (let bit = 0; bit < 8; bit += 1) {
      value = (value & 0x80000000 ? (value << 1) ^ 0x04c11db7 : value << 1) >>> 0
    }
    table[i] = value
  }
  return table
})()

function crc32(bytes) {
  let crc = 0
  for (let i = 0; i < bytes.length; i += 1) {
    crc = ((crc << 8) ^ CRC[((crc >>> 24) ^ bytes[i]) & 255]) >>> 0
  }
  return crc
}

function oggPage(packets, flags, granule, sequence) {
  const lacing = []
  for (const packet of packets) {
    let left = packet.length
    while (left >= 255) {
      lacing.push(255)
      left -= 255
    }
    lacing.push(left)
  }
  const head = new Uint8Array(27 + lacing.length)
  const view = new DataView(head.buffer)
  head.set(ascii('OggS'), 0)
  head[5] = flags
  view.setUint32(6, granule, true) // far below 2^32 for a recording this short
  view.setUint32(14, SERIAL, true)
  view.setUint32(18, sequence, true)
  head[26] = lacing.length
  head.set(lacing, 27)
  const page = concat([head, ...packets])
  new DataView(page.buffer).setUint32(22, crc32(page), true)
  return page
}

function segments(packet) {
  return Math.floor(packet.length / 255) + 1
}

export function wrapInOgg(packets) {
  const head = new Uint8Array(19)
  const view = new DataView(head.buffer)
  head.set(ascii('OpusHead'), 0)
  head[8] = 1 // version
  head[9] = 1 // mono
  view.setUint16(10, PRE_SKIP, true)
  view.setUint32(12, 16000, true) // rate of the original recording, for information only

  const vendor = ascii('gemini-watch')
  const tags = new Uint8Array(16 + vendor.length)
  tags.set(ascii('OpusTags'), 0)
  new DataView(tags.buffer).setUint32(8, vendor.length, true)
  tags.set(vendor, 12)

  const pages = [oggPage([head], 2, 0, 0), oggPage([tags], 0, 0, 1)]
  let granule = 0
  let sequence = 2
  let at = 0
  while (at < packets.length) {
    const batch = []
    let used = 0
    while (at < packets.length && batch.length < PACKETS_PER_PAGE) {
      const need = segments(packets[at])
      if (used + need > 255) break
      used += need
      granule += packetSamples(packets[at])
      batch.push(packets[at])
      at += 1
    }
    pages.push(oggPage(batch, at >= packets.length ? 4 : 0, granule, sequence))
    sequence += 1
  }
  return concat(pages)
}

// Turns whatever the recorder wrote into an Ogg file, or null when the format is not recognised.
export function recordingToOgg(bytes) {
  if (startsWith(bytes, 'OggS')) return { ogg: bytes, ms: null }
  const packets = readWatchPackets(bytes)
  if (packets.length === 0) return null
  let samples = 0
  for (const packet of packets) samples += packetSamples(packet)
  return { ogg: wrapInOgg(packets), ms: Math.round(samples / 48) }
}
