/** A date as "2027-01-31T09:00:00Z". The fraction is dropped, as jq's fromdate reads no date with one. */
export const isoDateOf = (msec: number): string => new Date(msec).toISOString().replace(/\.\d+Z$/, "Z")
