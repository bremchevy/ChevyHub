"use client";

import { useState } from "react";

type PanelProps = { onAuthFail: () => void };

async function apiJson(
  url: string,
  init: RequestInit | undefined,
  onAuthFail: () => void,
): Promise<unknown> {
  const response = await fetch(url, init);
  if (response.status === 401) {
    onAuthFail();
    throw new Error("PIN required");
  }
  const payload = (await response.json().catch(() => ({}))) as {
    error?: string;
  };
  if (!response.ok) {
    throw new Error(payload.error || `Request failed (${response.status})`);
  }
  return payload;
}

function pretty(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value;
  const record = value as { text?: string; data?: unknown };
  if (typeof record.text === "string" && record.text) {
    return record.data != null
      ? JSON.stringify(record.data, null, 2)
      : record.text;
  }
  return JSON.stringify(value, null, 2);
}

function ResultBox({ value, error }: { value: string; error: string }) {
  if (error) return <div className="amber-banner">{error}</div>;
  if (!value) return null;
  return (
    <pre
      style={{
        whiteSpace: "pre-wrap",
        wordBreak: "break-word",
        fontSize: 12,
        maxHeight: 320,
        overflow: "auto",
        margin: "8px 0 0",
        color: "#d1d1d6",
      }}
    >
      {value}
    </pre>
  );
}

export function DevinPanel({ onAuthFail }: PanelProps) {
  const [prompt, setPrompt] = useState("");
  const [title, setTitle] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const [result, setResult] = useState("");
  const [error, setError] = useState("");

  async function run(kind: string, action: () => Promise<unknown>) {
    setBusy(kind);
    setError("");
    try {
      setResult(pretty(await action()));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Devin request failed");
    } finally {
      setBusy("");
    }
  }

  return (
    <section>
      <h2 style={{ fontSize: 16, margin: "18px 0 8px" }}>Devin</h2>
      <div className="card" style={{ padding: 12, display: "grid", gap: 8 }}>
        <div className="amber-banner" style={{ margin: 0 }}>
          New sessions are blocked by the failed payment (Dec 19/22) until
          billing is resolved. Creating a session consumes ACUs.
        </div>
        <button
          className="send-btn"
          type="button"
          disabled={Boolean(busy)}
          onClick={() =>
            void run("list", () => apiJson("/api/devin?limit=10", undefined, onAuthFail))
          }
        >
          {busy === "list" ? "Loading…" : "List sessions"}
        </button>
        <input
          className="field"
          placeholder="Session title (optional)"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
        <textarea
          className="field"
          placeholder="Task prompt for a new Devin session"
          value={prompt}
          rows={3}
          onChange={(event) => setPrompt(event.target.value)}
        />
        <button
          className="send-btn"
          type="button"
          disabled={Boolean(busy) || !prompt.trim()}
          onClick={() =>
            void run("create", () =>
              apiJson(
                "/api/devin",
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ prompt, title }),
                },
                onAuthFail,
              ),
            )
          }
        >
          {busy === "create" ? "Creating…" : "Create session"}
        </button>
        <input
          className="field"
          placeholder="Session ID for follow-up"
          value={sessionId}
          onChange={(event) => setSessionId(event.target.value)}
        />
        <textarea
          className="field"
          placeholder="Follow-up message"
          value={message}
          rows={2}
          onChange={(event) => setMessage(event.target.value)}
        />
        <button
          className="send-btn"
          type="button"
          disabled={Boolean(busy) || !sessionId.trim() || !message.trim()}
          onClick={() =>
            void run("message", () =>
              apiJson(
                "/api/devin/message",
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ sessionId, message }),
                },
                onAuthFail,
              ),
            )
          }
        >
          {busy === "message" ? "Sending…" : "Send follow-up"}
        </button>
        <ResultBox value={result} error={error} />
      </div>
    </section>
  );
}

export function ReadOnlyPanel({
  title,
  note,
  actions,
  onAuthFail,
}: PanelProps & {
  title: string;
  note: string;
  actions: Array<{ label: string; url: string }>;
}) {
  const [busy, setBusy] = useState("");
  const [result, setResult] = useState("");
  const [error, setError] = useState("");

  async function run(action: { label: string; url: string }) {
    setBusy(action.label);
    setError("");
    try {
      setResult(pretty(await apiJson(action.url, undefined, onAuthFail)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setBusy("");
    }
  }

  return (
    <section>
      <h2 style={{ fontSize: 16, margin: "18px 0 8px" }}>{title}</h2>
      <div className="card" style={{ padding: 12, display: "grid", gap: 8 }}>
        <div style={{ color: "#8e8e93", fontSize: 12 }}>{note}</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {actions.map((action) => (
            <button
              key={action.label}
              className="chip"
              type="button"
              disabled={Boolean(busy)}
              onClick={() => void run(action)}
            >
              {busy === action.label ? "Loading…" : action.label}
            </button>
          ))}
        </div>
        <ResultBox value={result} error={error} />
      </div>
    </section>
  );
}

export function WebFetchPanel({ onAuthFail }: PanelProps) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  const [error, setError] = useState("");

  async function run() {
    setBusy(true);
    setError("");
    try {
      const payload = (await apiJson(
        "/api/webfetch",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url }),
        },
        onAuthFail,
      )) as { title?: string; text?: string; url?: string };
      setResult(
        [payload.title, payload.url, payload.text].filter(Boolean).join("\n\n"),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Fetch failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h2 style={{ fontSize: 16, margin: "18px 0 8px" }}>Web Fetch</h2>
      <div className="card" style={{ padding: 12, display: "grid", gap: 8 }}>
        <div style={{ color: "#8e8e93", fontSize: 12 }}>
          Scrapling stand-in: readable text from one public URL. Private and
          local hosts are blocked.
        </div>
        <input
          className="field"
          placeholder="https://example.com/article"
          inputMode="url"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
        />
        <button
          className="send-btn"
          type="button"
          disabled={busy || !url.trim()}
          onClick={() => void run()}
        >
          {busy ? "Fetching…" : "Fetch page"}
        </button>
        <ResultBox value={result} error={error} />
      </div>
    </section>
  );
}
