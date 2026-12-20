import {type KeyObject, createPublicKey, verify} from "node:crypto"
import type {WayuseClient} from "wayuse"
import {JWT_HEADER} from "./jwt-format.ts"

type Claims = WayuseClient.JwtClaims

export interface AuthOptions {
    /** Without a key no token can be verified, so every API behind the check is refused. */
    publicKey?: KeyObject
    audience: string
}

export const parsePublicKey = (base64: string): KeyObject => {
    const key = createPublicKey({key: Buffer.from(base64, "base64"), format: "der", type: "spki"})
    // verify() below names no algorithm, so the key's own type is what fixes it.
    if (key.asymmetricKeyType !== "ed25519") throw new Error(`the public key must be Ed25519: ${key.asymmetricKeyType}`)
    return key
}

export const bearerOf = (header?: string): string | undefined => header?.match(/^Bearer\s+(\S+)$/i)?.[1]

/**
 * The claims of a token this server accepts, or undefined for any other.
 */
export const verifyJwt = (jwt: string, {publicKey, audience}: AuthOptions, now: number = Date.now()): Claims | undefined => {
    if (!publicKey) return

    const [header, payload, signature, ...rest] = jwt.split(".")
    if (header !== JWT_HEADER || !payload || !signature || rest.length) return

    if (!verify(null, Buffer.from(`${header}.${payload}`), publicKey, Buffer.from(signature, "base64url"))) return

    let claims: Claims
    try {
        claims = JSON.parse(Buffer.from(payload, "base64url").toString())
    } catch {
        return
    }

    if (claims?.aud !== audience || typeof claims.sub !== "string" || !claims.sub) return

    // exp is optional, but one that is given is honored, as any JWT library would.
    if (claims.exp != null && !(typeof claims.exp === "number" && now < claims.exp * 1000)) return

    return claims
}
