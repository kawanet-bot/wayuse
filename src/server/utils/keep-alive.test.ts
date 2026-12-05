import assert from "node:assert/strict"
import {EventEmitter} from "node:events"
import {describe, it} from "node:test"
import type {WebSocket} from "ws"
import {KEEPALIVE_MSEC, keepAlive} from "./keep-alive.ts"

const TITLE = "server/utils/keep-alive.test.ts"

describe(TITLE, () => {
    it("pings every 30 seconds until the WebSocket closes", t => {
        t.mock.timers.enable({apis: ["setInterval"]})
        let pings = 0
        const ws = Object.assign(new EventEmitter(), {ping: () => pings++})
        keepAlive(ws as unknown as WebSocket)

        t.mock.timers.tick(KEEPALIVE_MSEC - 1)
        assert.equal(pings, 0)
        t.mock.timers.tick(1)
        assert.equal(pings, 1)
        ws.emit("pong")
        t.mock.timers.tick(KEEPALIVE_MSEC)
        assert.equal(pings, 2)
        ws.emit("pong")

        ws.emit("close")
        t.mock.timers.tick(KEEPALIVE_MSEC)
        assert.equal(pings, 2)
    })

    it("terminates a WebSocket that gave no pong for the last ping", t => {
        t.mock.timers.enable({apis: ["setInterval"]})
        let pings = 0
        let terminated = 0
        const ws = Object.assign(new EventEmitter(), {ping: () => pings++, terminate: () => terminated++})
        keepAlive(ws as unknown as WebSocket)

        t.mock.timers.tick(KEEPALIVE_MSEC)
        assert.equal(pings, 1)
        ws.emit("pong")
        t.mock.timers.tick(KEEPALIVE_MSEC)
        assert.equal(pings, 2)
        assert.equal(terminated, 0)

        t.mock.timers.tick(KEEPALIVE_MSEC)
        assert.equal(pings, 2)
        assert.equal(terminated, 1)
    })
})
