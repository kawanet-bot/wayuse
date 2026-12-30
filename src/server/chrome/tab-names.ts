import {HttpError} from "../http-error.ts"
import {checkTabId} from "./chrome-request.ts"

/** A name while a client has it. */
export interface TakenName {
    /** From here on, the name finds the tab. */
    assign(id: string): void
    release(): void
}

/** The names that clients give to the tabs they hold. */
export interface TabNames {
    /** Refuses a name that another client has. */
    take(name: string): TakenName
    /** The id of a tab, from its id or its name. */
    idOf(tab: string): string
    nameOf(id: string): string | undefined
}

export const createTabNames = (): TabNames => {
    // A name is taken before its tab opens, and has no id until then.
    const ids = new Map<string, string | undefined>()

    return {
        take: name => {
            if (ids.has(name)) throw new HttpError(409, `Tab name in use: ${name}`)
            ids.set(name, undefined)
            return {
                assign: id => void ids.set(name, id),
                release: () => void ids.delete(name),
            }
        },

        idOf: tab => {
            if (!tab.startsWith("@")) return checkTabId(tab)
            const id = ids.get(tab)
            if (!id) throw new HttpError(404, `Tab not found: ${tab}`)
            return id
        },

        nameOf: id => [...ids].find(([, named]) => named === id)?.[0],
    }
}
