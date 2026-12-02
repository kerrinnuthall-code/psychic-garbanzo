"use client";
import { useState } from "react";

export default function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    setBusy(false);
    if (res.ok) window.location.href = "/";
    else setError("That name or password isn't right.");
  }

  return (
    <main className="login">
      <h1>Welcome back</h1>
      <form onSubmit={submit}>
        <input placeholder="Name" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} />
        <input placeholder="Password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <button disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        {error && <p className="error">{error}</p>}
      </form>
    </main>
  );
}
