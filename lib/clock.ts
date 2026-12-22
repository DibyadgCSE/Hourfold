/**
 * The time now. A device's own clock can be minutes off, which would make a
 * timer that was started on another device jump, so the server's time counts
 * when the two differ by more than a slow connection explains.
 */
const WORTH_CORRECTING = 10_000;

let correction = 0;

export const now = () => Date.now() + correction;

/** `asked` and `answered` are this device's times around the request. */
export function compareWithServer(serverTime: string, asked: number, answered: number) {
  const difference = Date.parse(serverTime) - (asked + answered) / 2;
  correction = Math.abs(difference) > WORTH_CORRECTING ? difference : 0;
}
