/**
 * Whether bytes are safe to show as text. It takes a byte that UTF-8 text never has for a sign of binary data, and does not check the rest.
 */
export const isText = (bytes: Uint8Array): boolean => !bytes.some(byte =>
    (byte < 0x20 && byte !== 0x09 && byte !== 0x0a && byte !== 0x0d) || byte === 0x7f || byte === 0xc0 || byte === 0xc1 || byte >= 0xf5)
