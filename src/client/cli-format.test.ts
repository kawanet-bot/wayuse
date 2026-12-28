import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {formatOf} from "./cli-format.ts"
import type {CLIIO, Env} from "./cli-io.ts"
import {runCLI} from "./cli.ts"

const TITLE = "client/cli-format.test.ts"

describe(TITLE, () => {
    // A server that answers every request with the same JSON.
    const answering = (body: unknown): CLIIO["fetch"] => async () => Response.json(body)

    const run = async (args: string[], env: Env = {}, fetch?: CLIIO["fetch"]) => {
        const out: (string | Uint8Array)[] = []
        const err: string[] = []
        const code = await runCLI(args, {env, stdout: {write: data => out.push(data)}, stderr: {write: data => err.push(String(data))}, fetch})
        return {code, stdout: out.join(""), stderr: err.join("")}
    }

    // A header and a payload of JSON, and a signature, each in base64url.
    const JWT = /eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+/

    const keygen = async (): Promise<Env> => {
        const {privateKey, publicKey} = JSON.parse((await run(["jwt", "keygen", "--format", "json"])).stdout)
        return {WAYUSE_JWT_PRIVATE_KEY: privateKey, WAYUSE_JWT_PUBLIC_KEY: publicKey}
    }

    it("gives each command its default, and JSON to one that is not listed", () => {
        assert.equal(formatOf("jwt sign", undefined), "text")
        assert.equal(formatOf("jwt keygen", undefined), "env")
        assert.equal(formatOf("clipboard get", undefined), "text")
        assert.equal(formatOf("chrome eval", undefined), "json")
        assert.equal(formatOf("slot list", undefined), "json")
        assert.equal(formatOf("slot capture", undefined), undefined)
    })

    it("takes a form the command has, and names the ones it has for any other", () => {
        assert.equal(formatOf("jwt sign", "url"), "url")
        assert.equal(formatOf("slot list", "json"), "json")
        assert.throws(() => formatOf("jwt keygen", "url"), {message: "jwt keygen takes --format env, json: url"})
        assert.throws(() => formatOf("jwt sign", "yaml"), {message: "jwt sign takes --format text, env, url, json: yaml"})
        assert.throws(() => formatOf("slot list", "text"), {message: "slot list takes --format json: text"})
        assert.throws(() => formatOf("slot capture", "json"), {message: "slot capture takes no --format"})
    })

    it("prints a token alone, as a line for an .env file, as JSON, or as a link under WAYUSE_URL", async () => {
        const env = await keygen()
        // The form alone. What a token carries is tested where it is signed.
        const sign = async (format: string, more: Env = {}) => (await run(["jwt", "sign", "--sub", "alice", "--format", format], {...env, ...more})).stdout.replace(JWT, "<JWT>")

        assert.equal(await sign("text"), "<JWT>\n")
        assert.equal(await sign("env"), "WAYUSE_JWT=<JWT>\n")
        assert.equal(await sign("json"), `"<JWT>"\n`)
        assert.equal(await sign("url"), "http://127.0.0.1:9580/console/#!?jwt=<JWT>\n")
        assert.equal(await sign("url", {WAYUSE_URL: "https://wayuse.test/some/prefix"}), "https://wayuse.test/some/prefix/console/#!?jwt=<JWT>\n")
    })

    it("prints the public key alone, as a line for an .env file, or as JSON", async () => {
        const env = await keygen()
        const key = env.WAYUSE_JWT_PUBLIC_KEY
        assert.equal((await run(["jwt", "public-key", "--format", "text"], env)).stdout, `${key}\n`)
        assert.equal((await run(["jwt", "public-key", "--format", "env"], env)).stdout, `WAYUSE_JWT_PUBLIC_KEY=${key}\n`)
        assert.equal((await run(["jwt", "public-key", "--format", "json"], env)).stdout, `"${key}"\n`)
    })

    it("prints the value of chrome eval alone: a string as it is, and any other as JSON", async () => {
        const text = async (result: unknown) => (await run(["chrome", "eval", "x", "--tab", "T", "--format", "text"], {}, answering({result}))).stdout
        assert.equal(await text({type: "string", value: "two\nlines"}), "two\nlines\n")
        assert.equal(await text({type: "number", value: 3}), "3\n")
        assert.equal(await text({type: "object", value: {a: [1, 2]}}), `{"a":[1,2]}\n`)
        assert.equal(await text({type: "object", subtype: "null", value: null}), "null\n")
        assert.equal(await text({type: "bigint", description: "10n"}), "10n\n")
        assert.equal(await text({type: "undefined"}), "\n")
    })

    it("prints the clipboard as it is, or as a JSON string", async () => {
        const fetch = answering({text: "two\nlines"})
        assert.equal((await run(["clipboard", "get"], {}, fetch)).stdout, "two\nlines")
        assert.equal((await run(["clipboard", "get", "--format", "json"], {}, fetch)).stdout, `"two\\nlines"\n`)
    })

    it("takes --format json for a command that prints JSON alone", async () => {
        const fetch = answering({data: [{id: "HEADLESS-1"}]})
        assert.equal((await run(["slot", "list", "--format", "json"], {}, fetch)).stdout, (await run(["slot", "list"], {}, fetch)).stdout)
    })

    it("refuses a form the command does not have, before it calls the server", async () => {
        const fetch = async (): Promise<Response> => {
            throw new Error("the server was called")
        }
        for (const args of [["slot", "clear", "--format", "text"], ["chrome", "eval", "1", "--tab", "T", "--format", "env"], ["slot", "capture", "--format", "json"], ["clipboard", "set", "--format", "json"], ["jwt", "keygen", "--format", "url"]]) {
            const {code, stdout, stderr} = await run(args, {}, fetch)
            assert.equal(code, 95, args.join(" "))
            assert.equal(stdout, "", args.join(" "))
            assert.match(stderr, new RegExp(` takes (no )?--format.*\\nwayuse \\S+\\. Run "wayuse ${args[0]} --help"`), args.join(" "))
        }
    })
})
