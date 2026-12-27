/** The Kit reads the demo clock from here. This app always uses real time. */
export const DEMO_NOW: Date | null = null

export function currentTime(): Date {
  return new Date()
}
