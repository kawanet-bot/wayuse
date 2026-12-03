// Bytes that come faster than a writer can write them out: the output of exec to a client, or its stdin to the command. Web standards alone.

export interface OutputFlowOptions {
    /** The bytes waiting, above which the sender is asked to pause. */
    high: number
    /** The bytes waiting, at or below which it is asked to go on. */
    low: number
    pause(): void
    resume(): void
}

/**
 * Counts the bytes handed to an output and not yet written out. Each count returns the function to call once those bytes are out.
 */
export const createOutputFlow = ({high, low, pause, resume}: OutputFlowOptions) => {
    // Two marks, so it goes on before the output runs dry, and does not ask at every chunk.
    let waiting = 0
    let paused = false

    return (bytes: number): (() => void) => {
        waiting += bytes
        if (!paused && waiting > high) {
            paused = true
            pause()
        }

        return () => {
            waiting -= bytes
            if (paused && waiting <= low) {
                paused = false
                resume()
            }
        }
    }
}
