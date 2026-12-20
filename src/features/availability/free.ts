import type { MemberAvailability } from './availability.types'

/** A member's busy blocks as numbers, read once per answer. */
export type ParsedMember = MemberAvailability & {
  spans: Array<[number, number]>
}

export const parseMembers = (members: readonly MemberAvailability[]) =>
  members.map((member): ParsedMember => ({
    ...member,
    spans: member.blocks.map((block) => [
      Date.parse(block.start),
      Date.parse(block.end),
    ]),
  }))

/**
 * Free from `start` to `end` (ms): has a schedule and nothing booked then.
 * Someone with no schedule yet is never counted as free.
 */
export const isFree = (member: ParsedMember, start: number, end: number) =>
  member.status === 'ok' &&
  !member.spans.some(([from, to]) => from < end && to > start)
