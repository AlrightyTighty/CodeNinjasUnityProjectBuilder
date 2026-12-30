export const BuildState = {
    QUEUED: "Queued",
    BUILDING: "Building",
    BUILT: "Built",
    FAILED: "Failed"
} as const;

export type BuildState = (typeof BuildState)[keyof typeof BuildState]

export interface Build {
    pk1: string,
    sk1: string,
    ninjaLogin: string,
    buildId: string,
    zipKey: string,
    buildState: BuildState
}