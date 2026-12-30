"use client";

import { useState } from "react";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"];

export function PinLock({
  onUnlocked,
}: {
  onUnlocked: () => void;
}) {
  const [digits, setDigits] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(next: string) {
    if (next.length < 4) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: next }),
      });
      if (!response.ok) {
        setDigits("");
        setError("Incorrect PIN");
        return;
      }
      onUnlocked();
    } catch {
      setError("Could not reach Chevy Hub");
    } finally {
      setBusy(false);
    }
  }

  function press(key: string) {
    if (busy) return;
    if (key === "⌫") {
      setDigits((value) => value.slice(0, -1));
      setError("");
      return;
    }
    if (!key) return;
    setDigits((value) => {
      if (value.length >= 8) return value;
      const next = value + key;
      if (next.length >= 4) void submit(next);
      return next;
    });
  }

  return (
    <div className="pin-screen">
      <div style={{ fontSize: 13, color: "#8e8e93", fontWeight: 600 }}>
        Chevy Hub
      </div>
      <h1 style={{ margin: "8px 0 0", fontSize: 28, fontWeight: 700 }}>
        Enter PIN
      </h1>
      <div className="pin-dots" aria-label="PIN digits">
        {Array.from({ length: Math.max(4, digits.length) }).map((_, index) => (
          <span
            key={index}
            className={`pin-dot${index < digits.length ? " filled" : ""}`}
          />
        ))}
      </div>
      <div style={{ minHeight: 28, marginBottom: 8, color: "#ff453a", fontSize: 13 }}>
        {error}
      </div>
      <div className="keypad">
        {KEYS.map((key, index) => (
          <button
            key={`${key}-${index}`}
            className="key"
            style={{ visibility: key ? "visible" : "hidden" }}
            onClick={() => press(key)}
            type="button"
          >
            {key}
          </button>
        ))}
      </div>
    </div>
  );
}
