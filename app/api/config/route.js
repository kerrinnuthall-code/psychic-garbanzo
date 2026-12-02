import { currentUser } from "@/lib/auth";
import { COACH_NAME } from "@/lib/persona";
import { hasPersistentStore } from "@/lib/store";

export async function GET() {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Not signed in" }, { status: 401 });
  return Response.json({
    user,
    coachName: COACH_NAME,
    cloudVoice: !!(process.env.ELEVENLABS_API_KEY && process.env.ELEVENLABS_VOICE_ID),
    persistentMemory: hasPersistentStore,
  });
}
