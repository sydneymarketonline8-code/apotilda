import "server-only";
import { connection } from "next/server";

/** Current time for a dynamic request (keeps render functions pure for the React compiler lint). */
export async function requestTime(): Promise<number> {
  await connection();
  return Date.now();
}
