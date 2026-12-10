import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes } from 'node:crypto'

export interface TeamKeys {
  authToken: string // hex
  roomId: string // hex, sha256 of the authToken hex string (UTF-8)
  payloadKey: Buffer // 32 bytes
}

export function deriveTeamKeys(secretHex: string): TeamKeys {
  if (!/^[0-9a-f]{64}$/.test(secretHex)) throw new Error('invalid team secret')
  const secret = Buffer.from(secretHex, 'hex')
  const authToken = createHmac('sha256', secret).update('deskknock-auth').digest('hex')
  const roomId = createHash('sha256').update(authToken, 'utf8').digest('hex')
  const payloadKey = Buffer.from(hkdfSync('sha256', secret, 'deskknock', 'payload', 32))
  return { authToken, roomId, payloadKey }
}

/** base64(nonce12 || ciphertext || tag16), AES-256-GCM. */
export function seal(key: Buffer, plaintext: string): string {
  const nonce = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, nonce)
  const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  return Buffer.concat([nonce, ct, cipher.getAuthTag()]).toString('base64')
}

/** Returns null on any failure; never throws. */
export function open(key: Buffer, sealed: string): string | null {
  try {
    const buf = Buffer.from(sealed, 'base64')
    if (buf.length < 28) return null
    const decipher = createDecipheriv('aes-256-gcm', key, buf.subarray(0, 12))
    decipher.setAuthTag(buf.subarray(buf.length - 16))
    return Buffer.concat([decipher.update(buf.subarray(12, buf.length - 16)), decipher.final()]).toString('utf8')
  } catch {
    return null
  }
}
