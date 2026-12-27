import type {WayuseClient} from "wayuse"
import {HttpError} from "../http-error.ts"
import {type CDP, checkTarget} from "./cdp.ts"

type Cookie = WayuseClient.ChromeCookie

/** What is read here of CDP's Network.Cookie. */
export interface CdpCookie {
    name: string
    value: string
    domain: string
    path: string
    expires: number
    session: boolean
    httpOnly: boolean
    secure: boolean
    sameSite?: string
    partitionKey?: object
}

// CDP counts in seconds. The fraction is dropped, as jq's fromdate reads no date with one.
const dateOf = (seconds: number): string => new Date(seconds * 1000).toISOString().replace(/\.\d+Z$/, "Z")

export const cookieOf = ({name, domain, path, expires, session, httpOnly, secure, sameSite}: CdpCookie): Cookie =>
    ({name, domain, path, expires: session ? undefined : dateOf(expires), httpOnly, secure, sameSite})

// The cookies Chrome sends to the tab's own URL. Those of a frame of another site stay out, so a clear leaves its sign-in.
const cookiesOf = async (cdp: CDP, targetId: string): Promise<{sessionId: string, cookies: CdpCookie[]}> => {
    await checkTarget(cdp, targetId)
    const {targetInfo} = await cdp.send("Target.getTargetInfo", {targetId})
    const {sessionId} = await cdp.send("Target.attachToTarget", {targetId, flatten: true})
    const {cookies} = await cdp.send("Network.getCookies", {urls: [targetInfo.url]}, sessionId)
    return {sessionId, cookies}
}

// A name is not one cookie: a domain and each of its hosts may have their own.
const named = (cookies: CdpCookie[], name: string): CdpCookie[] => {
    const found = cookies.filter(cookie => cookie.name === name)
    if (!found.length) throw new HttpError(404, `Cookie not found: ${name}`)
    return found
}

export const getChromeCookies = async (cdp: CDP, targetId: string): Promise<Cookie[]> => (await cookiesOf(cdp, targetId)).cookies.map(cookieOf)

export const getChromeCookie = async (cdp: CDP, targetId: string, name: string): Promise<WayuseClient.ChromeCookieWithValue[]> =>
    named((await cookiesOf(cdp, targetId)).cookies, name).map(cookie => ({...cookieOf(cookie), value: cookie.value}))

/** Deletes the cookies of the name, or without one every cookie of the tab's page, and resolves to what they were. */
export const deleteChromeCookies = async (cdp: CDP, targetId: string, name?: string): Promise<Cookie[]> => {
    const {sessionId, cookies} = await cookiesOf(cdp, targetId)
    const found = name == null ? cookies : named(cookies, name)
    for (const {name, domain, path, partitionKey} of found) {
        // Each is named by all that tells it apart: without its partitionKey, a partitioned cookie stays.
        await cdp.send("Network.deleteCookies", {name, domain, path, partitionKey}, sessionId)
    }
    return found.map(cookieOf)
}
