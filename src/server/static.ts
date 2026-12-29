import {serveStatic} from "@hono/node-server/serve-static"
import {Hono} from "hono"
import {existsSync} from "node:fs"
import {basename, join, normalize} from "node:path"

/**
 * The files of the htdocs directory, the console among them. They carry no secret, and a browser cannot send a token to load a page.
 */
export const createStaticApp = (htdocsDir: string): Hono => {
    const app = new Hono()

    // @wayuse/build puts the directory into the image. Outside an image there is none, and the server has its API alone.
    if (!existsSync(htdocsDir)) return app

    // A relative link in a page resolves against the directory only when its URL ends with the slash.
    // The Location is relative, as a reverse proxy may have the server under a prefix. Without "./", "a:b/" would be a URL of its own.
    app.get("*", async (c, next) => {
        const {path, url} = c.req
        // A path with ".." in it never leads out of the directory.
        if (path.endsWith("/") || path !== normalize(path) || !existsSync(join(htdocsDir, path, "index.html"))) return next()
        return c.redirect(`./${encodeURI(basename(path))}/${new URL(url).search}`)
    })

    // A file answers before the API does, so the directory has none at a path of the API.
    app.use(serveStatic({root: htdocsDir}))

    return app
}
