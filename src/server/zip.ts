import { crc32 } from 'node:zlib'

export type ZipEntry = { name: string; data: Buffer }

export function uniqueEntryName(rawName: string, used: Set<string>, extension = '.pdf') {
  const cleaned = rawName.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/\s+/g, ' ').trim() || 'document'
  const base = cleaned.toLowerCase().endsWith(extension) ? cleaned.slice(0, -extension.length) : cleaned
  const trimmed = base.slice(0, 120).replace(/[\uD800-\uDBFF]$/, '').trim() || 'document'
  let candidate = trimmed + extension
  let counter = 2
  while (used.has(candidate.toLowerCase())) {
    candidate = `${trimmed} (${counter++})${extension}`
  }
  used.add(candidate.toLowerCase())
  return candidate
}

function dosTimeDate(now = new Date()) {
  const year = Math.max(1980, now.getFullYear())
  const dosTime = ((now.getHours() & 0x1f) << 11) | ((now.getMinutes() & 0x3f) << 5) | ((now.getSeconds() >> 1) & 0x1f)
  const dosDate = (((year - 1980) & 0x7f) << 9) | (((now.getMonth() + 1) & 0x0f) << 5) | (now.getDate() & 0x1f)
  return { dosTime, dosDate }
}

export function buildZip(entries: ZipEntry[]): Buffer {
  const locals: Buffer[] = []
  const centrals: Buffer[] = []
  const { dosTime, dosDate } = dosTimeDate()
  let offset = 0

  for (const entry of entries) {
    const nameBytes = Buffer.from(entry.name, 'utf8')
    const data = entry.data
    const sum = crc32(data)

    const local = Buffer.alloc(30 + nameBytes.length)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0x0800, 6)
    local.writeUInt16LE(0, 8)
    local.writeUInt16LE(dosTime, 10)
    local.writeUInt16LE(dosDate, 12)
    local.writeUInt32LE(sum >>> 0, 14)
    local.writeUInt32LE(data.length >>> 0, 18)
    local.writeUInt32LE(data.length >>> 0, 22)
    local.writeUInt16LE(nameBytes.length, 26)
    local.writeUInt16LE(0, 28)
    nameBytes.copy(local, 30)

    const central = Buffer.alloc(46 + nameBytes.length)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0x0800, 8)
    central.writeUInt16LE(0, 10)
    central.writeUInt16LE(dosTime, 12)
    central.writeUInt16LE(dosDate, 14)
    central.writeUInt32LE(sum >>> 0, 16)
    central.writeUInt32LE(data.length >>> 0, 20)
    central.writeUInt32LE(data.length >>> 0, 24)
    central.writeUInt16LE(nameBytes.length, 28)
    central.writeUInt16LE(0, 30)
    central.writeUInt16LE(0, 32)
    central.writeUInt16LE(0, 34)
    central.writeUInt16LE(0, 36)
    central.writeUInt32LE(0, 38)
    central.writeUInt32LE(offset >>> 0, 42)
    nameBytes.copy(central, 46)

    locals.push(local, data)
    centrals.push(central)
    offset += local.length + data.length
  }

  const centralDir = Buffer.concat(centrals)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(centralDir.length >>> 0, 12)
  eocd.writeUInt32LE(offset >>> 0, 16)
  eocd.writeUInt16LE(0, 20)

  return Buffer.concat([...locals, centralDir, eocd])
}
