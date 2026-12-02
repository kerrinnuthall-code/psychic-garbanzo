"use client";
const SILENT = "data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YSADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==";
import { useEffect, useRef, useState } from "react";

// status: idle | starting | listening | thinking | speaking
export default function Coach() {
  const [config, setConfig] = useState(null);
  const [messages, setMessages] = useState([]);
  const [status, setStatus] = useState("idle");
  const [interim, setInterim] = useState("");
  const [handsFree, setHandsFree] = useState(true);
  const [typed, setTyped] = useState("");
  const [notice, setNotice] = useState("");
  const [sttSupported, setSttSupported] = useState(true);

  const messagesRef = useRef([]);
  const recRef = useRef(null);
  const audioRef = useRef(null);
  const voiceRef = useRef(null);
  const handsFreeRef = useRef(true);
  const statusRef = useRef("idle");
  const scrollRef = useRef(null);

  useEffect(() => { messagesRef.current = messages; scrollRef.current?.scrollTo(0, 1e9); }, [messages]);
  useEffect(() => { handsFreeRef.current = handsFree; }, [handsFree]);
  useEffect(() => { statusRef.current = status; }, [status]);

  useEffect(() => {
    fetch("/api/config").then((r) => (r.status === 401 ? (window.location.href = "/login") : r.json())).then(setConfig);
    const SR = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
    setSttSupported(!!SR);
    // Pick the best free built-in voice: Irish English female first (e.g. "Moira" on iPhone).
    const pickVoice = () => {
      const voices = window.speechSynthesis?.getVoices() || [];
      const by = (fn) => voices.find(fn);
      voiceRef.current =
        by((v) => v.lang?.toLowerCase().startsWith("en-ie") && /moira|female|woman/i.test(v.name)) ||
        by((v) => v.lang?.toLowerCase().startsWith("en-ie")) ||
        by((v) => /moira/i.test(v.name)) ||
        by((v) => v.lang?.toLowerCase().startsWith("en-gb") && /female|kate|serena|stephanie|martha/i.test(v.name)) ||
        by((v) => v.lang?.toLowerCase().startsWith("en-gb")) ||
        null;
    };
    pickVoice();
    if (window.speechSynthesis) window.speechSynthesis.onvoiceschanged = pickVoice;
  }, []);

  function addMessage(m) {
    const next = [...messagesRef.current, m];
    messagesRef.current = next;
    setMessages(next);
    return next;
  }

  // ---------- speaking ----------
  function stopSpeaking() {
    window.speechSynthesis?.cancel();
    if (audioRef.current) { audioRef.current.pause(); audioRef.current.onended = null; }
  }

  async function speak(text) {
    setStatus("speaking");
    const done = () => {
      if (statusRef.current !== "speaking") return;
      setStatus("idle");
      if (handsFreeRef.current) setTimeout(listen, 250);
    };

    if (config?.cloudVoice) {
      try {
        const res = await fetch("/api/tts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
        if (res.status === 200) {
          const url = URL.createObjectURL(await res.blob());
          const a = audioRef.current;
          a.src = url;
          a.onended = () => { URL.revokeObjectURL(url); done(); };
          await a.play();
          return;
        }
      } catch (e) { console.warn("Cloud voice failed, using phone voice", e); }
    }

    if (!window.speechSynthesis) return done();
    const u = new SpeechSynthesisUtterance(text);
    if (voiceRef.current) { u.voice = voiceRef.current; u.lang = voiceRef.current.lang; } else u.lang = "en-IE";
    u.rate = 1.0;
    u.pitch = 1.05;
    u.onend = done;
    u.onerror = done;
    window.speechSynthesis.speak(u);
  }

  // ---------- thinking ----------
  async function send(text) {
    const clean = text.trim();
    if (!clean) { setStatus("idle"); return; }
    const history = addMessage({ role: "user", content: clean });
    await getReply(history);
  }

  async function getReply(history) {
    setStatus("thinking");
    try {
      const res = await fetch("/api/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ messages: history }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Something went wrong");
      addMessage({ role: "assistant", content: data.reply });
      await speak(data.reply);
    } catch (e) {
      setNotice(e.message);
      setStatus("idle");
    }
  }

  // ---------- listening ----------
  function listen() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { setStatus("idle"); return; }
    stopSpeaking();
    const rec = new SR();
    recRef.current = rec;
    rec.lang = "en-AU";
    rec.interimResults = true;
    rec.continuous = false;
    let finalText = "";
    rec.onresult = (e) => {
      let interimText = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) finalText += e.results[i][0].transcript;
        else interimText += e.results[i][0].transcript;
      }
      setInterim(finalText + interimText);
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed") setNotice("Microphone access is blocked. Allow it in your browser settings.");
    };
    rec.onend = () => {
      recRef.current = null;
      setInterim("");
      if (statusRef.current !== "listening") return;
      if (finalText.trim()) send(finalText);
      else setStatus("idle");
    };
    setStatus("listening");
    try { rec.start(); } catch { setStatus("idle"); }
  }

  // ---------- controls ----------
  function unlockAudio() {
    // Phones only allow audio after a tap; prime both audio paths on first tap.
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.playsInline = true;
    }
    audioRef.current.src = SILENT;
    audioRef.current.play().catch(() => {});
    if (window.speechSynthesis) {
      const u = new SpeechSynthesisUtterance(" ");
      u.volume = 0;
      window.speechSynthesis.speak(u);
    }
  }

  async function startSession() {
    unlockAudio();
    setNotice("");
    setStatus("thinking");
    await getReply([]);
  }

  function onMainButton() {
    unlockAudio();
    if (status === "listening") { statusRef.current = "listening"; recRef.current?.stop(); return; }
    if (status === "speaking") { statusRef.current = "idle"; stopSpeaking(); setStatus("idle"); listen(); return; }
    if (status === "thinking") return;
    if (!sttSupported) { setNotice("Voice input isn't supported in this browser. Type below, or open in Safari/Chrome."); return; }
    listen();
  }

  async function wrapUp() {
    stopSpeaking();
    statusRef.current = "thinking";
    recRef.current?.abort();
    setStatus("thinking");
    const res = await fetch("/api/wrapup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ messages: messagesRef.current }) });
    const data = await res.json().catch(() => ({}));
    setStatus("idle");
    if (res.ok) {
      setNotice(data.session?.commitments?.length ? `Saved. Your commitments: ${data.session.commitments.join("; ")}` : "Session saved to memory.");
      setMessages([]);
      messagesRef.current = [];
    } else setNotice(data.error || "Couldn't save the session.");
  }

  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    window.location.href = "/login";
  }

  const coach = config?.coachName || "Niamh";
  const started = messages.length > 0;
  const label = { idle: "Tap to talk", listening: "Listening… tap when done", thinking: "Thinking…", speaking: "Tap to interrupt", starting: "…" }[status];

  return (
    <main className="coach">
      <header>
        <div>
          <h1>{coach}</h1>
          <p className="sub">Your coach{config && !config.persistentMemory ? " · memory not connected" : ""}</p>
        </div>
        <button className="link" onClick={logout}>Sign out</button>
      </header>

      <section className="transcript" ref={scrollRef}>
        {!started && status === "idle" && (
          <div className="empty">
            <p>Hi {config?.user || ""}. Ready when you are.</p>
            <button className="primary" onClick={startSession}>Start a session</button>
          </div>
        )}
        {messages.map((m, i) => (
          <p key={i} className={m.role === "user" ? "me" : "them"}>{m.content}</p>
        ))}
        {interim && <p className="me interim">{interim}</p>}
      </section>

      {notice && <p className="notice" onClick={() => setNotice("")}>{notice}</p>}

      {(started || status !== "idle") && (
        <section className="controls">
          <button className={`mic ${status}`} onClick={onMainButton} aria-label={label}>
            <span className="ring" />
            <svg viewBox="0 0 24 24" width="40" height="40" fill="currentColor"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2Z" /></svg>
          </button>
          <p className="status">{label}</p>

          <form className="typebox" onSubmit={(e) => { e.preventDefault(); unlockAudio(); stopSpeaking(); const t = typed; setTyped(""); send(t); }}>
            <input placeholder="Or type here…" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </form>

          <div className="row">
            <label className="toggle">
              <input type="checkbox" checked={handsFree} onChange={(e) => setHandsFree(e.target.checked)} /> Hands-free
            </label>
            <button className="secondary" onClick={wrapUp} disabled={status === "thinking"}>Wrap up &amp; save</button>
          </div>
        </section>
      )}

      <footer>Coaching, not therapy. In crisis call Lifeline 13 11 14, or 000 in an emergency.</footer>
    </main>
  );
}
