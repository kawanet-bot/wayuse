import {createSerializer} from "./serialize.ts"

/**
 * Makes a queue for each key. Calls with the same key run one at a time, in their order. Another key does not wait for them.
 */
export const createSerializerByKey = () => {
    const queues = new Map<string, {serialize: ReturnType<typeof createSerializer>, calls: number}>()

    return async <T>(key: string, fn: () => Promise<T>): Promise<T> => {
        const queue = queues.get(key) ?? {serialize: createSerializer(), calls: 0}
        queues.set(key, queue)
        queue.calls++
        try {
            return await queue.serialize(fn)
        } finally {
            // A key such as the id of a tab never comes again.
            if (!--queue.calls) queues.delete(key)
        }
    }
}
