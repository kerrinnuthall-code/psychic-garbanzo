import { checkLogin, setSession } from "@/lib/auth";

export async function POST(req) {
  const { username, password } = await req.json().catch(() => ({}));
  const name = checkLogin(username, password);
  if (!name) return Response.json({ error: "Wrong name or password" }, { status: 401 });
  await setSession(name);
  return Response.json({ ok: true });
}
