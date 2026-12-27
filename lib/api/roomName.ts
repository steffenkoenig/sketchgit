import { z } from "zod";

export const MAX_ROOM_NAME = 80;

/** Control characters and the ones that reverse the direction of the text around them. */
const NOT_IN_A_NAME = /[\p{Cc}\u202A-\u202E\u2066-\u2069]/u;

/** 1–80 characters after trimming; empty and null both mean "no name". */
export const RoomNameSchema = z
  .string()
  .trim()
  .refine((name) => [...name].length <= MAX_ROOM_NAME, `A name has at most ${MAX_ROOM_NAME} characters.`)
  .refine((name) => !NOT_IN_A_NAME.test(name), "A name cannot contain control characters.")
  .transform((name) => name || null)
  .nullable();
