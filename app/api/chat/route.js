import { currentUser, userId } from "@/lib/auth";
import { callClaude } from "@/lib/claude";
import { getMemory } from "@/lib/store";
import { buildSystemPrompt, SESSION_START_PROMPT } from "@/lib/persona";

export const maxDuration = 30;

export async function POST(req) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Not signed in" }, { status: 401 });

  const { messages = [] } = await req.json().catch(() => ({}));
  const { profile, sessions } = await getMemory(userId(user));
  const system = buildSystemPrompt({ userName: user, profile, sessions: sessions.slice(0, 5) });

  // Keep the last ~30 turns so long sessions stay cheap.
  const trimmed = messages.slice(-30).map((m) => ({ role: m.role, content: String(m.content).slice(0, 4000) }));
  const convo = [{ role: "user", content: SESSION_START_PROMPT(user) }, ...trimmed];

  // The API needs alternating roles; merge any consecutive same-role turns.
  const merged = [];
  for (const m of convo) {
    const last = merged[merged.length - 1];
    if (last && last.role === m.role) last.content += "\n" + m.content;
    else merged.push({ ...m });
  }

  try {
    const reply = await callClaude({ system, messages: merged, maxTokens: 350 });
    return Response.json({ reply });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "The coach couldn't respond just now. Try again." }, { status: 500 });
  }
}
