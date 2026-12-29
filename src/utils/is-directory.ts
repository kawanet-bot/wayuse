import {statSync} from "node:fs"

export const isDirectory = (path: string): boolean => {
    try {
        return statSync(path).isDirectory()
    } catch {
        return false
    }
}
