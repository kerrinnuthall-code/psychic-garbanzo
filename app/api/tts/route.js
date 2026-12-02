// Optional premium voice via ElevenLabs. If ELEVENLABS_API_KEY isn't set,
// the app uses the phone's free built-in Irish voice instead.
import { currentUser } from "@/lib/auth";

export async function POST(req) {
  const user = await currentUser();
  if (!user) return new Response("Not signed in", { status: 401 });

  const key = process.env.ELEVENLABS_API_KEY;
  const voice = process.env.ELEVENLABS_VOICE_ID;
  if (!key || !voice) return new Response(null, { status: 204 });

  const { text = "" } = await req.json().catch(() => ({}));
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_64`, {
    method: "POST",
    headers: { "xi-api-key": key, "content-type": "application/json", accept: "audio/mpeg" },
    body: JSON.stringify({
      text: String(text).slice(0, 2500),
      model_id: process.env.ELEVENLABS_MODEL || "eleven_flash_v2_5",
      voice_settings: { stability: 0.5, similarity_boost: 0.75 },
    }),
  });
  if (!res.ok) {
    console.error("ElevenLabs error", res.status, await res.text());
    return new Response(null, { status: 204 });
  }
  return new Response(res.body, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
}
