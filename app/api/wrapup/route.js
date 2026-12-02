import { currentUser, userId } from "@/lib/auth";
import { callClaude } from "@/lib/claude";
import { getMemory, saveMemory } from "@/lib/store";
import { buildWrapUpPrompt, COACH_NAME } from "@/lib/persona";

export const maxDuration = 30;

export async function POST(req) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Not signed in" }, { status: 401 });

  const { messages = [] } = await req.json().catch(() => ({}));
  if (!messages.some((m) => m.role === "user")) return Response.json({ ok: true, skipped: true });

  const id = userId(user);
  const { profile } = await getMemory(id);
  const transcript = messages
    .map((m) => `${m.role === "user" ? user : COACH_NAME}: ${m.content}`)
    .join("\n")
    .slice(-30000);

  try {
    const raw = await callClaude({
      system: "You output only valid JSON.",
      messages: [{ role: "user", content: buildWrapUpPrompt({ userName: user, profile, transcript }) }],
      maxTokens: 900,
    });
    const json = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
    const session = {
      date: new Date().toLocaleDateString("en-AU", { timeZone: process.env.TZ_DISPLAY || "Australia/Sydney", day: "numeric", month: "short", year: "numeric" }),
      summary: String(json.summary || ""),
      commitments: Array.isArray(json.commitments) ? json.commitments.map(String) : [],
    };
    await saveMemory(id, { profile: String(json.profile || profile), session });
    return Response.json({ ok: true, session });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Couldn't save this session to memory." }, { status: 500 });
  }
}
