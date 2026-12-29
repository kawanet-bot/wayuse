import {Hono} from "hono"
import {hasChrome, hasOpencode, hasVscode} from "../../config/features.ts"
import type {ServerDeps} from "../deps.ts"
import {HttpError} from "../http-error.ts"

/**
 * The routes of /app/: those of each application the image has, and an answer for one it has not.
 */
export const createAppsApp = async (deps: ServerDeps): Promise<Hono> => {
    const app = new Hono()
    const installed = new Set<string>()
    const mount = (name: string, routes: Hono) => {
        installed.add(name)
        app.route("/", routes)
    }

    // Decided when the image is built: one that was not installed is not started either, and trying it would only time out.
    // Imported only then, so an image without an application loads neither its code nor what that depends on.
    if (hasChrome(deps.config)) mount("chrome", (await import("../chrome/chrome-api.ts")).createChromeApp(deps))
    if (hasOpencode(deps.config)) mount("opencode", (await import("../opencode/opencode-api.ts")).createOpencodeApp(deps))
    if (hasVscode(deps.config)) mount("vscode", (await import("../vscode/vscode-api.ts")).createVscodeApp(deps))

    // Said in words, so a caller does not take it for a path that was misspelled.
    app.all("/app/:name/*", (c, next) => {
        const name = c.req.param("name")
        if (installed.has(name)) return next()
        throw new HttpError(404, `Application not installed: ${name}`)
    })

    return app
}
