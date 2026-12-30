import { connection } from "next/server";
import { requireUnlocked } from "@/lib/auth";
import { errorResponse } from "@/lib/chat";
import { getDialStatus } from "@/lib/dial";

export const maxDuration = 60;

export async function GET(request: Request) {
  await connection();
  const locked = requireUnlocked(request);
  if (locked) return locked;
  try {
    return Response.json(await getDialStatus());
  } catch (error) {
    return errorResponse(error);
  }
}
