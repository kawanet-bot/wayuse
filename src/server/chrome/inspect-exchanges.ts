// Puts the Network events of Chrome together as exchanges. It knows neither the connection nor the output.

export type HeaderMap = Record<string, string>

interface NetworkRequest {
    method: string
    url: string
    headers: HeaderMap
    hasPostData?: boolean
    /** The body in base64. Chrome leaves it out for a file. */
    postDataEntries?: {bytes?: string}[]
}

interface NetworkResponse {
    status: number
    statusText: string
    protocol?: string
    headers: HeaderMap
    fromDiskCache?: boolean
    /** Set for a prefetch itself as well as for the page that uses it. */
    fromPrefetchCache?: boolean
}

/** A request and its response. A redirect ends one and begins another. */
export interface Exchange {
    /** Counted from 1, in the order of the requests. */
    no: number
    /** Every exchange of a redirect has the same one. */
    requestId: string
    /** The session that sent the request. */
    sessionId?: string
    request: NetworkRequest
    /** In seconds since the epoch, as every time here. */
    time: number
    /** Resolves once Chrome has the whole response, with the session to ask for its body. A response cut short has none. */
    finished: Promise<{sessionId?: string} | undefined>
}

export interface ExchangeResponse {
    time: number
    status: number
    statusText: string
    protocol?: string
    headers: HeaderMap
    /** The head as it came. Only HTTP/1 has one. */
    headersText?: string
    cached: boolean
}

/** Each exchange tells its request first, and then its response, its failure or both. */
export interface ExchangeHandlers {
    /** The headers are those on the wire, with the cookies. */
    onRequest(exchange: Exchange, headers: HeaderMap): void
    onResponse(exchange: Exchange, response: ExchangeResponse): void
    onFailure(exchange: Exchange, time: number, reason: string): void
}

interface Hop {
    exchange: Exchange
    finish: (end: {sessionId?: string} | undefined) => void
    /** What to add to a time of Chrome for the one of the clock. */
    offset: number
    response?: NetworkResponse & {time: number, extra: boolean}
    failure?: {time: number, reason: string}
    cached?: boolean
    requestExtra?: {headers: HeaderMap}
    responseExtra?: {headers: HeaderMap, statusCode: number, headersText?: string}
    ended?: boolean
    requested?: boolean
    responded?: boolean
    failed?: boolean
}

interface Chain {
    hops: Hop[]
    // Chrome sends them ahead of the event they belong to as well as after it.
    requestExtras: NonNullable<Hop["requestExtra"]>[]
    responseExtras: NonNullable<Hop["responseExtra"]>[]
}

// They reach no network.
const LOCAL = /^(data|blob):/i

/**
 * Takes the Network events of any session of one tab. One request may have its events on two of them, so the requestId alone tells it.
 */
export const createExchanges = ({onRequest, onResponse, onFailure}: ExchangeHandlers) => {
    let count = 0
    const chains = new Map<string, Chain>()

    const chainOf = (requestId: string): Chain => {
        const chain = chains.get(requestId) ?? {hops: [], requestExtras: [], responseExtras: []}
        chains.set(requestId, chain)
        return chain
    }

    // Without force, a request waits for its headers on the wire, and so does a response.
    const settle = (hop: Hop, chain: Chain, force?: boolean) => {
        const {exchange, response, failure} = hop
        // A cached response may still say that headers on the wire come, but they came with the first one.
        if (response && hop.cached) response.extra = false
        if (response?.extra !== false) hop.requestExtra ??= chain.requestExtras.shift()
        if (response?.extra) hop.responseExtra ??= chain.responseExtras.shift()

        if (!hop.requested && (hop.requestExtra || response?.extra === false || failure || force)) {
            hop.requested = true
            onRequest(exchange, hop.requestExtra?.headers ?? exchange.request.headers)
        }
        if (hop.requested && response && !hop.responded && (hop.responseExtra || !response.extra || failure || force)) {
            hop.responded = true
            const {statusCode = response.status, headers = response.headers, headersText} = {...hop.responseExtra}
            const {time, statusText, protocol} = response
            onResponse(exchange, {time, status: statusCode, statusText, protocol, headers, headersText, cached: Boolean(response.fromDiskCache || hop.cached)})
        }
        if (failure && !hop.failed) {
            hop.failed = true
            onFailure(exchange, failure.time, failure.reason)
        }
    }

    const settleAll = (requestId: string, force?: boolean) => {
        const chain = chains.get(requestId)
        if (!chain) return
        for (const hop of chain.hops) settle(hop, chain, force)

        // Nothing more comes for it, and a page may go on for hours.
        const last = chain.hops.at(-1)
        if (last?.failed || last?.responded && last.ended) chains.delete(requestId)
    }

    const lastOf = (requestId: string): Hop | undefined => chains.get(requestId)?.hops.at(-1)

    const events: Record<string, (params: any, sessionId?: string) => void> = {
        requestWillBeSent: ({requestId, request, wallTime, timestamp, redirectResponse, redirectHasExtraInfo}, sessionId) => {
            if (LOCAL.test(request.url)) return
            const last = lastOf(requestId)
            if (last && redirectResponse) {
                last.response = {...redirectResponse, time: wallTime, extra: Boolean(redirectHasExtraInfo)}
                last.finish(undefined)
            }
            let finish: Hop["finish"]
            const finished: Exchange["finished"] = new Promise(resolve => {
                finish = resolve
            })
            const exchange = {no: ++count, requestId, sessionId, request, time: wallTime, finished}
            chainOf(requestId).hops.push({exchange, finish: finish!, offset: wallTime - timestamp})
        },
        requestWillBeSentExtraInfo: params => void chainOf(params.requestId).requestExtras.push(params),
        responseReceivedExtraInfo: params => void chainOf(params.requestId).responseExtras.push(params),
        requestServedFromCache: ({requestId}) => {
            const hop = lastOf(requestId)
            if (hop) hop.cached = true
        },
        responseReceived: ({requestId, type, response, timestamp, hasExtraInfo}) => {
            const hop = lastOf(requestId)
            if (!hop) return
            hop.response = {...response, time: timestamp + hop.offset, extra: Boolean(hasExtraInfo)}
            // The prefetch went through every redirect, and the page that uses it takes them all from there.
            if (response.fromPrefetchCache && type !== "Prefetch") for (const step of chains.get(requestId)!.hops) step.cached = true
        },
        loadingFinished: ({requestId}, sessionId) => {
            const hop = lastOf(requestId)
            if (!hop) return
            hop.ended = true
            hop.finish({sessionId})
        },
        loadingFailed: ({requestId, errorText, timestamp}) => {
            const hop = lastOf(requestId)
            if (!hop) return
            hop.failure = {time: timestamp + hop.offset, reason: errorText}
            hop.finish(undefined)
        },
    }

    return {
        /** The events to pass on, by their names in the Network domain. */
        names: Object.keys(events),
        event: (name: string, params: any, sessionId?: string): void => {
            events[name]?.(params, sessionId)
            settleAll(params.requestId)
        },
        /** Tells what is still waiting, as no more events come. */
        end: (): void => {
            for (const [requestId, {hops}] of chains) {
                for (const hop of hops) hop.finish(undefined)
                settleAll(requestId, true)
            }
        },
    }
}
