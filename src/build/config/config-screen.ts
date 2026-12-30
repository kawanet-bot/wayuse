// screen of the configuration, which describes the screens of the container.

import type {WayuseBuild} from "@wayuse/build"
import type {WayuseClient} from "wayuse"
import {hasScreen} from "../../config/features.ts"
import {outputsProblemOf} from "../../screen/outputs.ts"
import {ConfigError, recordOf, stringOf} from "./config-check.ts"

// Chrome makes no window narrower than 500. Up to 1920x1080, turned either way, as a larger screen takes more of /dev/shm.
const DEFAULT_SCREEN = {outputs: 1, width: 1280, height: 960, minWidth: 500, minHeight: 500, maxWidth: 1920, maxHeight: 1920}

// swaybg takes six digits alone, with no shorter form and no name.
const COLOR = /^#[0-9A-Fa-f]{6}$/

const DEFAULT_BG_COLOR = "#94B5FF"

/**
 * Refuses an application that draws on a screen, in an image without one.
 */
export const checkScreen = (path: string, config: Partial<WayuseClient.Config>): void => {
    if (!hasScreen(config)) throw new ConfigError(`config.screen.outputs is 0, and ${path} is set. It needs a screen. Leave one of them out.`)
}

// The default is checked like a given value. A bound given alone may leave it outside.
const integerOf = (value: unknown, path: string, min: number, max: number, fallback: number): number => {
    const n = value ?? fallback
    if (Number.isInteger(n) && (n as number) >= min && (n as number) <= max) return n as number
    const range = max === Infinity ? `of ${min} or more` : `from ${min} to ${max}`
    throw new ConfigError(`${path} must be an integer ${range}: ${JSON.stringify(n)}`)
}

/**
 * The screens of the resolved configuration, or undefined for an image without a screen.
 */
export const screenOf = (value: unknown): WayuseClient.Config["screen"] => {
    const screen = recordOf<WayuseBuild.ScreenConfig>(value, "config.screen", [...Object.keys(DEFAULT_SCREEN) as (keyof typeof DEFAULT_SCREEN)[], "bgColor"])
    const of = (key: keyof typeof DEFAULT_SCREEN, min: number, max: number): number =>
        integerOf(screen[key], `config.screen.${key}`, min, max, DEFAULT_SCREEN[key])

    const outputs = screen.outputs ?? DEFAULT_SCREEN.outputs
    const problem = outputsProblemOf("config.screen.outputs", outputs, 0)
    if (problem) throw new ConfigError(problem)

    // The other items describe a screen, so an image without one has no use for them.
    if (outputs === 0) return undefined

    const minWidth = of("minWidth", 1, Infinity)
    const minHeight = of("minHeight", 1, Infinity)
    const maxWidth = of("maxWidth", minWidth, Infinity)
    const maxHeight = of("maxHeight", minHeight, Infinity)
    return {
        outputs: outputs as number,
        width: of("width", minWidth, maxWidth),
        height: of("height", minHeight, maxHeight),
        minWidth, minHeight, maxWidth, maxHeight,
        bgColor: stringOf(screen.bgColor, "config.screen.bgColor", COLOR, DEFAULT_BG_COLOR),
    }
}
