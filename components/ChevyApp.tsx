"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_MODEL_ID,
  ENV_VAR_DOCS,
  MODELS,
  QUICK_SWITCH_IDS,
  findModel,
} from "@/lib/catalog";
import {
  blobToBase64,
  copyText,
  fileToAttachment,
  formatLatency,
  loadChats,
  loadCustomModels,
  saveChats,
  saveCustomModels,
  type StoredChat,
  type StoredMessage,
} from "@/lib/client";
import type { ImageAttachment, ProviderId, ProviderStatus } from "@/lib/types";
import { DevinPanel, ReadOnlyPanel, WebFetchPanel } from "./HubPanels";
import { Markdown } from "./Markdown";
import { PinLock } from "./PinLock";

type Tab = "chat" | "compare" | "exa" | "hub";

type StatusPayload = {
  pinRequired: boolean;
  providers: ProviderStatus[];
};

type ExaHit = {
  title: string;
  url: string;
  domain: string;
  publishedDate?: string;
  highlights: string[];
};

const TABS: { id: Tab; label: string }[] = [
  { id: "chat", label: "Chat" },
  { id: "compare", label: "Compare" },
  { id: "exa", label: "Exa Search" },
  { id: "hub", label: "Hub" },
];

function uid() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function titleFrom(messages: StoredMessage[]) {
  const first = messages.find((message) => message.role === "user")?.content;
  return first?.slice(0, 42) || "New chat";
}

export function ChevyApp() {
  const [booting, setBooting] = useState(true);
  const [pinRequired, setPinRequired] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [tab, setTab] = useState<Tab>("chat");
  const [modelKey, setModelKey] = useState(DEFAULT_MODEL_ID);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [chats, setChats] = useState<StoredChat[]>([]);
  const [chatId, setChatId] = useState("draft");
  const [messages, setMessages] = useState<StoredMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [images, setImages] = useState<ImageAttachment[]>([]);
  const [sending, setSending] = useState(false);
  const [customModels, setCustomModels] = useState<
    Partial<Record<ProviderId, string>>
  >({});
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [listening, setListening] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLInputElement>(null);

  const model = findModel(modelKey) ?? MODELS[0];
  const providerLive = status?.providers.find(
    (provider) => provider.id === model.providerId,
  );

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setChatId(uid());
      setChats(loadChats());
      setCustomModels(loadCustomModels());
    });
    void fetch("/api/auth/pin")
      .then((response) => response.json())
      .then((payload: { pinRequired: boolean; unlocked: boolean }) => {
        if (cancelled) return;
        setPinRequired(payload.pinRequired);
        setUnlocked(payload.unlocked);
      })
      .finally(() => {
        if (!cancelled) setBooting(false);
      });

    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!unlocked) return;
    let cancelled = false;
    void fetch("/api/status")
      .then(async (response) => {
        if (cancelled) return;
        if (response.status === 401) {
          setUnlocked(false);
          return;
        }
        if (response.ok) setStatus(await response.json());
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [unlocked]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  useEffect(() => {
    if (!historyOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setHistoryOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [historyOpen]);

  function persist(nextMessages: StoredMessage[], nextModel = modelKey) {
    const nextChat: StoredChat = {
      id: chatId,
      title: titleFrom(nextMessages),
      modelKey: nextModel,
      updatedAt: Date.now(),
      messages: nextMessages,
    };
    setChats((current) => {
      const others = current.filter((chat) => chat.id !== chatId);
      const next = [nextChat, ...others];
      saveChats(next);
      return next;
    });
  }

  function startNewChat() {
    setChatId(uid());
    setMessages([]);
    setDraft("");
    setImages([]);
    setHistoryOpen(false);
  }

  async function sendChat(text = draft, attached = images) {
    const content = text.trim();
    if ((!content && attached.length === 0) || sending) return;
    const userMessage: StoredMessage = {
      id: uid(),
      role: "user",
      content,
      images: attached.length ? attached : undefined,
    };
    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setDraft("");
    setImages([]);
    setSending(true);
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modelKey,
          customModelIds: customModels,
          messages: nextMessages.map((message) => ({
            role: message.role,
            content: message.content,
            images: message.images,
          })),
        }),
      });
      const payload = await response.json();
      if (response.status === 401) {
        setUnlocked(false);
        return;
      }
      if (!response.ok) {
        const errorMessage: StoredMessage = {
          id: uid(),
          role: "assistant",
          content: payload.error || "Chat failed",
          error: true,
        };
        const failed = [...nextMessages, errorMessage];
        setMessages(failed);
        persist(failed);
        return;
      }
      const assistant: StoredMessage = {
        id: uid(),
        role: "assistant",
        content: payload.text,
        latencyMs: payload.latencyMs,
      };
      const done = [...nextMessages, assistant];
      setMessages(done);
      persist(done);
    } catch {
      const failed = [
        ...nextMessages,
        {
          id: uid(),
          role: "assistant" as const,
          content: "Network error",
          error: true,
        },
      ];
      setMessages(failed);
      persist(failed);
    } finally {
      setSending(false);
    }
  }

  async function onPickImages(files: FileList | null) {
    if (!files?.length) return;
    const next = await Promise.all(
      Array.from(files)
        .slice(0, 3)
        .map((file) => fileToAttachment(file)),
    );
    setImages((current) => [...current, ...next].slice(0, 3));
  }

  async function startVoice() {
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (Speech) {
      const recognition = new Speech();
      recognition.lang = "en-US";
      recognition.onresult = (event: SpeechRecognitionEvent) => {
        const transcript = event.results[0]?.[0]?.transcript;
        if (transcript) setDraft((value) => `${value} ${transcript}`.trim());
      };
      recognition.onend = () => setListening(false);
      setListening(true);
      recognition.start();
      return;
    }
    audioRef.current?.click();
  }

  async function onAudioFile(file: File | undefined) {
    if (!file) return;
    setSending(true);
    try {
      const data = await blobToBase64(file);
      const response = await fetch("/api/gemini", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "transcribe",
          mimeType: file.type || "audio/webm",
          data,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setMessages((current) => [
          ...current,
          {
            id: uid(),
            role: "assistant",
            content: payload.error || "Transcription failed",
            error: true,
          },
        ]);
        return;
      }
      setDraft((value) => `${value} ${payload.text}`.trim());
    } finally {
      setSending(false);
    }
  }

  async function speak(text: string) {
    const response = await fetch("/api/gemini", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "tts", text }),
    });
    const payload = await response.json();
    if (!response.ok) {
      setMessages((current) => [
        ...current,
        {
          id: uid(),
          role: "assistant",
          content: payload.error || "TTS failed",
          error: true,
        },
      ]);
      return;
    }
    const audio = new Audio(`data:${payload.mimeType};base64,${payload.data}`);
    void audio.play();
  }

  async function lockApp() {
    await fetch("/api/auth/pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "lock" }),
    });
    setUnlocked(false);
  }

  if (booting) {
    return (
      <div className="pin-screen">
        <div style={{ color: "#8e8e93" }}>Chevy Hub</div>
      </div>
    );
  }

  if (pinRequired && !unlocked) {
    return (
      <PinLock
        onUnlocked={() => {
          setUnlocked(true);
        }}
      />
    );
  }

  return (
    <div className="app-shell">
      {tab === "chat" ? (
        <ChatView
          model={model}
          pickerOpen={pickerOpen}
          setPickerOpen={setPickerOpen}
          setModelKey={setModelKey}
          providerOn={Boolean(providerLive?.configured)}
          pinRequired={pinRequired}
          onLock={lockApp}
          onHistory={() => setHistoryOpen(true)}
          onNew={startNewChat}
          messages={messages}
          sending={sending}
          draft={draft}
          setDraft={setDraft}
          images={images}
          setImages={setImages}
          onSend={() => void sendChat()}
          onPickImages={onPickImages}
          fileRef={fileRef}
          audioRef={audioRef}
          onAudioFile={onAudioFile}
          onVoice={() => void startVoice()}
          listening={listening}
          bottomRef={bottomRef}
          onSpeak={speak}
        />
      ) : null}
      {tab === "compare" ? (
        <CompareView customModels={customModels} onAuthFail={() => setUnlocked(false)} />
      ) : null}
      {tab === "exa" ? (
        <ExaView
          onAuthFail={() => setUnlocked(false)}
          onSendToChat={(context) => {
            setTab("chat");
            setDraft(context);
          }}
        />
      ) : null}
      {tab === "hub" ? (
        <HubView
          pinRequired={pinRequired}
          status={status}
          customModels={customModels}
          onCustomModels={(next) => {
            setCustomModels(next);
            saveCustomModels(next);
          }}
          onStatus={setStatus}
          onAuthFail={() => setUnlocked(false)}
        />
      ) : null}

      <nav className="tab-bar" aria-label="Primary">
        {TABS.map((item) => (
          <button
            key={item.id}
            className={`tab-btn${tab === item.id ? " active" : ""}`}
            onClick={() => setTab(item.id)}
            type="button"
          >
            <TabIcon id={item.id} />
            {item.label}
          </button>
        ))}
      </nav>

      {historyOpen ? (
        <div className="drawer" onClick={() => setHistoryOpen(false)}>
          <div className="drawer-panel" onClick={(event) => event.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <strong>History</strong>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="icon-btn" type="button" onClick={startNewChat} aria-label="New Chat">
                  +
                </button>
                <button
                  className="icon-btn"
                  type="button"
                  onClick={() => setHistoryOpen(false)}
                  aria-label="Close history"
                >
                  ×
                </button>
              </div>
            </div>
            <div style={{ display: "grid", gap: 8, marginTop: 14 }}>
              {chats.length === 0 ? (
                <div style={{ color: "#8e8e93", fontSize: 13 }}>No saved chats yet.</div>
              ) : (
                chats.map((chat) => (
                  <button
                    key={chat.id}
                    className="card"
                    style={{ textAlign: "left", padding: 12 }}
                    type="button"
                    onClick={() => {
                      setChatId(chat.id);
                      setMessages(chat.messages);
                      setModelKey(chat.modelKey);
                      setHistoryOpen(false);
                    }}
                  >
                    <div style={{ fontWeight: 600 }}>{chat.title}</div>
                    <div style={{ color: "#8e8e93", fontSize: 12, marginTop: 4 }}>
                      {findModel(chat.modelKey)?.label ?? chat.modelKey}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ChatView(props: {
  model: (typeof MODELS)[number];
  pickerOpen: boolean;
  setPickerOpen: (value: boolean) => void;
  setModelKey: (value: string) => void;
  providerOn: boolean;
  pinRequired: boolean;
  onLock: () => void;
  onHistory: () => void;
  onNew: () => void;
  messages: StoredMessage[];
  sending: boolean;
  draft: string;
  setDraft: (value: string) => void;
  images: ImageAttachment[];
  setImages: (value: ImageAttachment[]) => void;
  onSend: () => void;
  onPickImages: (files: FileList | null) => void;
  fileRef: React.RefObject<HTMLInputElement | null>;
  audioRef: React.RefObject<HTMLInputElement | null>;
  onAudioFile: (file: File | undefined) => void;
  onVoice: () => void;
  listening: boolean;
  bottomRef: React.RefObject<HTMLDivElement | null>;
  onSpeak: (text: string) => void;
}) {
  const {
    model,
    pickerOpen,
    setPickerOpen,
    setModelKey,
    providerOn,
    pinRequired,
    onLock,
    onHistory,
    onNew,
    messages,
    sending,
    draft,
    setDraft,
    images,
    setImages,
    onSend,
    onPickImages,
    fileRef,
    audioRef,
    onAudioFile,
    onVoice,
    listening,
    bottomRef,
    onSpeak,
  } = props;

  return (
    <div className="page safe-top chat-stage">
      <header
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "10px 0 8px",
        }}
      >
        <button className="icon-btn" type="button" onClick={onHistory} aria-label="History">
          ≡
        </button>
        <button
          className="pill"
          type="button"
          onClick={() => setPickerOpen(!pickerOpen)}
          style={{ flex: 1, justifyContent: "center" }}
        >
          <span className={`status-dot${providerOn ? " on" : ""}`} />
          <span className="pill-label">
            {model.shortLabel} · {model.providerLabel} ▾
          </span>
        </button>
        <button className="icon-btn" type="button" onClick={onNew} aria-label="New Chat">
          ✎
        </button>
        {pinRequired ? (
          <button className="icon-btn" type="button" onClick={onLock} aria-label="Lock">
            <LockIcon />
          </button>
        ) : null}
      </header>

      {pickerOpen ? (
        <div className="card picker-sheet">
          {MODELS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setModelKey(item.id);
                setPickerOpen(false);
              }}
              style={{
                width: "100%",
                textAlign: "left",
                padding: "10px 8px",
                border: 0,
                background: item.id === model.id ? "#1f1f24" : "transparent",
                borderRadius: 10,
              }}
            >
              <div style={{ fontWeight: 600 }}>{item.label}</div>
              <div style={{ color: "#8e8e93", fontSize: 12 }}>{item.providerLabel}</div>
            </button>
          ))}
        </div>
      ) : null}

      {model.privacy === "omniai" ? (
        <div className="amber-banner">Third-party relay · avoid private data</div>
      ) : null}
      {model.privacy === "gemini" ? (
        <div className="amber-banner">Free tier · avoid private client data</div>
      ) : null}

      <div className="thread">
        {messages.length === 0 ? (
          <div className="card" style={{ padding: 16, color: "#8e8e93" }}>
            Ask anything. Keys stay on the server in Vercel Environment Variables.
          </div>
        ) : (
          messages.map((message) => (
            <div
              key={message.id}
              className={`bubble${message.role === "user" ? " user" : ""}`}
            >
              {message.images?.map((image, index) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={index}
                  alt=""
                  src={`data:${image.mimeType};base64,${image.data}`}
                  style={{
                    width: "100%",
                    borderRadius: 12,
                    marginBottom: 8,
                  }}
                />
              ))}
              {message.role === "assistant" ? (
                <Markdown text={message.content} />
              ) : (
                <div style={{ whiteSpace: "pre-wrap" }}>{message.content}</div>
              )}
              {message.role === "assistant" ? (
                <div
                  style={{
                    display: "flex",
                    gap: 8,
                    marginTop: 8,
                    alignItems: "center",
                  }}
                >
                  {message.latencyMs != null ? (
                    <span
                      style={{
                        fontSize: 11,
                        color: "#22c55e",
                        border: "1px solid rgba(34,197,94,.25)",
                        borderRadius: 999,
                        padding: "2px 7px",
                      }}
                    >
                      {formatLatency(message.latencyMs)}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void copyText(message.content)}
                    style={{
                      border: 0,
                      background: "transparent",
                      color: "#8e8e93",
                      fontSize: 12,
                    }}
                  >
                    Copy
                  </button>
                  {model.providerId === "gemini" ? (
                    <button
                      type="button"
                      onClick={() => onSpeak(message.content)}
                      style={{
                        border: 0,
                        background: "transparent",
                        color: "#8e8e93",
                        fontSize: 12,
                      }}
                    >
                      Speak
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ))
        )}
        {sending ? (
          <div className="bubble" style={{ color: "#8e8e93" }}>
            Thinking…
          </div>
        ) : null}
        <div ref={bottomRef} />
      </div>

      <div className="composer">
        <div className="chip-row">
          {QUICK_SWITCH_IDS.map((id) => {
            const item = findModel(id)!;
            return (
              <button
                key={id}
                type="button"
                className={`chip${modelKeyEquals(model.id, id) ? " active" : ""}`}
                onClick={() => setModelKey(id)}
              >
                {item.shortLabel}
              </button>
            );
          })}
        </div>
        {images.length ? (
          <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
            {images.map((image, index) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={index}
                alt=""
                src={`data:${image.mimeType};base64,${image.data}`}
                style={{ width: 52, height: 52, objectFit: "cover", borderRadius: 10 }}
              />
            ))}
            <button type="button" className="chip" onClick={() => setImages([])}>
              Clear
            </button>
          </div>
        ) : null}
        <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
          <button
            className="icon-btn"
            type="button"
            onClick={() => fileRef.current?.click()}
            aria-label="Attach image"
            disabled={!model.vision}
            style={{ opacity: model.vision ? 1 : 0.4 }}
          >
            ＋
          </button>
          <button
            className="icon-btn"
            type="button"
            onClick={onVoice}
            aria-label="Voice input"
            style={{ color: listening ? "#22c55e" : undefined }}
          >
            ●
          </button>
          <textarea
            className="field"
            rows={1}
            placeholder="Message"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                onSend();
              }
            }}
            style={{ resize: "none", minHeight: 44 }}
          />
          <button className="send-btn" type="button" onClick={onSend} disabled={sending}>
            Send
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          multiple
          onChange={(event) => {
            void onPickImages(event.target.files);
            event.target.value = "";
          }}
        />
        <input
          ref={audioRef}
          type="file"
          accept="audio/*"
          hidden
          onChange={(event) => {
            void onAudioFile(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </div>
    </div>
  );
}

function modelKeyEquals(a: string, b: string) {
  return a === b;
}

function CompareView({
  customModels,
  onAuthFail,
}: {
  customModels: Partial<Record<ProviderId, string>>;
  onAuthFail: () => void;
}) {
  const [left, setLeft] = useState("omniai-astra");
  const [right, setRight] = useState("gemini-flash");
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{
    left: { text?: string; latencyMs?: number; error?: string };
    right: { text?: string; latencyMs?: number; error?: string };
  } | null>(null);
  const [winner, setWinner] = useState("");
  const [error, setError] = useState("");

  const leftModel = findModel(left)!;
  const rightModel = findModel(right)!;

  async function run() {
    setBusy(true);
    setError("");
    setWinner("");
    try {
      const response = await fetch("/api/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leftModelKey: left,
          rightModelKey: right,
          prompt,
          customModelIds: customModels,
        }),
      });
      const payload = await response.json();
      if (response.status === 401) {
        onAuthFail();
        return;
      }
      if (!response.ok) {
        setError(payload.error || "Compare failed");
        return;
      }
      setResult(payload);
    } catch {
      setError("Network error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page safe-top">
      <h1 style={{ fontSize: 28, margin: "16px 0 8px" }}>Compare</h1>
      <p style={{ color: "#8e8e93", marginTop: 0 }}>
        One prompt, two providers, side by side.
      </p>
      <div style={{ display: "grid", gap: 8 }}>
        <select className="field" value={left} onChange={(e) => setLeft(e.target.value)}>
          {MODELS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label} · {item.providerLabel}
            </option>
          ))}
        </select>
        <select className="field" value={right} onChange={(e) => setRight(e.target.value)}>
          {MODELS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label} · {item.providerLabel}
            </option>
          ))}
        </select>
        <textarea
          className="field"
          rows={4}
          placeholder="Prompt for both models"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
        />
        <button className="send-btn" type="button" onClick={() => void run()} disabled={busy}>
          {busy ? "Running…" : "Run both"}
        </button>
        {leftModel.providerId === rightModel.providerId ? (
          <div className="amber-banner">Pick models from different providers.</div>
        ) : null}
        {error ? <div style={{ color: "#ff453a" }}>{error}</div> : null}
      </div>

      {result ? (
        <>
          <div className="compare-grid">
            <CompareCard
              title={`${leftModel.label} · ${leftModel.providerLabel}`}
              data={result.left}
              hiddenOnMobile={false}
              onPick={() =>
                setWinner(
                  result.left.error
                    ? "That reply failed, so it cannot be the winner."
                    : `Winner: ${leftModel.label}`,
                )
              }
            />
            <CompareCard
              title={`${rightModel.label} · ${rightModel.providerLabel}`}
              data={result.right}
              hiddenOnMobile={false}
              onPick={() =>
                setWinner(
                  result.right.error
                    ? "That reply failed, so it cannot be the winner."
                    : `Winner: ${rightModel.label}`,
                )
              }
            />
          </div>
          {winner ? <div className="amber-banner">{winner}</div> : null}
        </>
      ) : null}
    </div>
  );
}

function CompareCard({
  title,
  data,
  hiddenOnMobile,
  onPick,
}: {
  title: string;
  data: { text?: string; latencyMs?: number; error?: string };
  hiddenOnMobile: boolean;
  onPick: () => void;
}) {
  return (
    <div
      className="card"
      style={{
        padding: 14,
        marginTop: 10,
        display: hiddenOnMobile ? "none" : "block",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
        <strong style={{ fontSize: 13 }}>{title}</strong>
        {data.latencyMs != null ? (
          <span style={{ color: "#22c55e", fontSize: 12 }}>
            {formatLatency(data.latencyMs)}
          </span>
        ) : null}
      </div>
      <div style={{ marginTop: 10 }}>
        {data.error ? (
          <div style={{ color: "#ff453a" }}>{data.error}</div>
        ) : (
          <Markdown text={data.text || ""} />
        )}
      </div>
      {data.error ? null : (
        <button className="chip" type="button" onClick={onPick} style={{ marginTop: 12 }}>
          Pick winner
        </button>
      )}
    </div>
  );
}

function ExaView({
  onSendToChat,
  onAuthFail,
}: {
  onSendToChat: (context: string) => void;
  onAuthFail: () => void;
}) {
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [results, setResults] = useState<ExaHit[]>([]);
  const [latency, setLatency] = useState<number | null>(null);

  async function search() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/exa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query }),
      });
      const payload = await response.json();
      if (response.status === 401) {
        onAuthFail();
        return;
      }
      if (!response.ok) {
        setError(payload.error || "Search failed");
        setResults([]);
        return;
      }
      setResults(payload.results ?? []);
      setLatency(payload.latencyMs ?? null);
    } catch {
      setError("Network error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page safe-top">
      <h1 style={{ fontSize: 28, margin: "16px 0 8px" }}>Exa Search</h1>
      <div style={{ display: "flex", gap: 8 }}>
        <input
          className="field"
          placeholder="Semantic web search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void search();
          }}
        />
        <button className="send-btn" type="button" onClick={() => void search()} disabled={busy}>
          Go
        </button>
      </div>
      {latency != null ? (
        <div style={{ color: "#22c55e", fontSize: 12, marginTop: 8 }}>
          {formatLatency(latency)}
        </div>
      ) : null}
      {error ? (
        <div className="card" style={{ padding: 14, marginTop: 12, color: "#ff453a" }}>
          {error}
        </div>
      ) : null}
      <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
        {results.map((result) => (
          <article key={result.url} className="card" style={{ padding: 14 }}>
            <a href={result.url} target="_blank" rel="noreferrer" style={{ color: "#f5f5f7" }}>
              <strong>{result.title}</strong>
            </a>
            <div style={{ color: "#8e8e93", fontSize: 12, marginTop: 4 }}>
              {result.domain}
              {result.publishedDate ? ` · ${result.publishedDate.slice(0, 10)}` : ""}
            </div>
            {result.highlights.slice(0, 2).map((highlight) => (
              <p key={highlight} style={{ color: "#d1d1d6", fontSize: 13 }}>
                {highlight}
              </p>
            ))}
            <button
              className="chip"
              type="button"
              onClick={() =>
                onSendToChat(
                  `Use this search context:\n${result.title}\n${result.url}\n${result.highlights.join("\n")}`,
                )
              }
            >
              Send to Chat
            </button>
          </article>
        ))}
      </div>
    </div>
  );
}

function HubView({
  pinRequired,
  status,
  customModels,
  onCustomModels,
  onStatus,
  onAuthFail,
}: {
  pinRequired: boolean;
  status: StatusPayload | null;
  customModels: Partial<Record<ProviderId, string>>;
  onCustomModels: (value: Partial<Record<ProviderId, string>>) => void;
  onStatus: (value: StatusPayload) => void;
  onAuthFail: () => void;
}) {
  const [pinging, setPinging] = useState(false);
  const [guideOpen, setGuideOpen] = useState(true);
  const [copied, setCopied] = useState("");
  const [logs, setLogs] = useState<{
    logs: Array<{
      id: string;
      source: string;
      kind: string;
      from: string;
      preview?: string;
      at?: string;
    }>;
    errors: string[];
    missing: string[];
  } | null>(null);

  const providers = status?.providers ?? [];
  const chatProviders = useMemo(
    () =>
      ["adaption", "inferway", "omniai", "gemini", "hcnsec"] as ProviderId[],
    [],
  );

  async function pingLive() {
    setPinging(true);
    try {
      const response = await fetch("/api/status", { method: "POST" });
      if (response.status === 401) {
        onAuthFail();
        return;
      }
      const payload = (await response.json()) as StatusPayload;
      if (response.ok) onStatus(payload);
    } finally {
      setPinging(false);
    }
  }

  useEffect(() => {
    void fetch("/api/logs")
      .then(async (response) => {
        if (response.status === 401) {
          onAuthFail();
          return;
        }
        if (response.ok) setLogs(await response.json());
      })
      .catch(() => {});
  }, [onAuthFail]);

  return (
    <div className="page safe-top">
      <h1 style={{ fontSize: 28, margin: "16px 0 8px" }}>Hub</h1>
      <div className="pill" style={{ width: "fit-content" }}>
        <span className={`status-dot${pinRequired ? " on" : ""}`} />
        {pinRequired ? "PIN Locked · Vercel Env" : "PIN Not Set"}
      </div>
      {!pinRequired ? (
        <div className="amber-banner">
          Set APP_PIN in Vercel to lock this Home Screen app.
        </div>
      ) : null}

      <h2 style={{ fontSize: 16, margin: "18px 0 8px" }}>Connected Providers</h2>
      <div style={{ display: "grid", gap: 8 }}>
        {providers.map((provider) => (
          <div key={provider.id} className="card" style={{ padding: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <strong>{provider.name}</strong>
              <span style={{ color: provider.configured ? "#22c55e" : "#f59e0b", fontSize: 12 }}>
                {provider.configured ? "Connected via Vercel Env" : "Missing env var"}
              </span>
            </div>
            <div style={{ color: "#8e8e93", fontSize: 12, marginTop: 4 }}>
              {provider.live
                ? `${provider.live === "ok" ? "Live" : provider.live === "skipped" ? "Skipped" : "Error"} · ${provider.liveMessage ?? ""}${
                    provider.latencyMs != null ? ` · ${formatLatency(provider.latencyMs)}` : ""
                  }`
                : provider.detail}
            </div>
          </div>
        ))}
      </div>

      <button
        className="send-btn"
        type="button"
        style={{ width: "100%", marginTop: 12 }}
        onClick={() => void pingLive()}
        disabled={pinging}
      >
        {pinging ? "Pinging…" : "Ping live endpoints"}
      </button>

      <DevinPanel onAuthFail={onAuthFail} />
      <ReadOnlyPanel
        title="Mobilerun"
        note="Read-only devices and task status. No device control here."
        actions={[{ label: "List devices", url: "/api/mobilerun" }]}
        onAuthFail={onAuthFail}
      />
      <ReadOnlyPanel
        title="Idle Acres"
        note="Read-only character state. Playing actions stay out of the Hub."
        actions={[
          { label: "Observe", url: "/api/idle-acres?tool=observe" },
          { label: "Diary", url: "/api/idle-acres?tool=diary" },
          { label: "Plan status", url: "/api/idle-acres?tool=plan_status" },
          {
            label: "Survey quests",
            url: "/api/idle-acres?tool=survey&topic=quests",
          },
        ]}
        onAuthFail={onAuthFail}
      />
      <ReadOnlyPanel
        title="AIRC20"
        note="Status only. Mint tools are blocked."
        actions={[{ label: "Check status", url: "/api/airc20" }]}
        onAuthFail={onAuthFail}
      />
      <ReadOnlyPanel
        title="Dial"
        note="Account, numbers, usage and messages. Key provisioning was unauthorized and no number exists yet, so this may fail until the key is re-saved."
        actions={[{ label: "Check Dial", url: "/api/dial" }]}
        onAuthFail={onAuthFail}
      />
      <WebFetchPanel onAuthFail={onAuthFail} />

      <h2 style={{ fontSize: 16, margin: "18px 0 8px" }}>Custom model IDs</h2>
      <div style={{ display: "grid", gap: 8 }}>
        {chatProviders.map((id) => (
          <label key={id} className="card" style={{ padding: 12, display: "grid", gap: 6 }}>
            <span style={{ fontSize: 12, color: "#8e8e93" }}>{id}</span>
            <input
              className="field"
              placeholder="Optional override model ID"
              value={customModels[id] ?? ""}
              onChange={(event) =>
                onCustomModels({ ...customModels, [id]: event.target.value })
              }
            />
          </label>
        ))}
      </div>

      <h2 style={{ fontSize: 16, margin: "18px 0 8px" }}>Inbound logs</h2>
      <div className="card" style={{ padding: 12 }}>
        {!logs ? (
          <div style={{ color: "#8e8e93" }}>Loading…</div>
        ) : logs.logs.length === 0 ? (
          <div style={{ color: "#8e8e93", fontSize: 13 }}>
            {logs.missing.length
              ? `Add ${logs.missing.join(" / ")} in Vercel for read-only call and SMS logs.`
              : logs.errors[0] || "No inbound calls or SMS yet."}
          </div>
        ) : (
          logs.logs.map((item) => (
            <div key={item.id} style={{ padding: "8px 0", borderBottom: "1px solid rgba(255,255,255,.08)" }}>
              <div style={{ fontWeight: 600 }}>
                {item.source} · {item.kind} · {item.from}
              </div>
              <div style={{ color: "#8e8e93", fontSize: 12 }}>{item.preview || item.at}</div>
            </div>
          ))
        )}
      </div>

      <button
        className="card"
        type="button"
        onClick={() => setGuideOpen((value) => !value)}
        style={{ width: "100%", textAlign: "left", padding: 14, marginTop: 16 }}
      >
        <strong>Vercel Setup Guide</strong>
        <div style={{ color: "#8e8e93", fontSize: 12 }}>
          {guideOpen ? "Hide" : "Show"} env vars and Add to Home Screen
        </div>
      </button>
      {guideOpen ? (
        <div className="card" style={{ padding: 14, marginTop: 8 }}>
          <p style={{ marginTop: 0, color: "#d1d1d6", fontSize: 14 }}>
            Add these in the Vercel project Settings → Environment Variables, then
            redeploy. Tap a name to copy it.
          </p>
          <div style={{ display: "grid", gap: 8 }}>
            {ENV_VAR_DOCS.map((item) => (
              <button
                key={item.name}
                type="button"
                className="card"
                style={{ padding: 10, textAlign: "left" }}
                onClick={() => {
                  void copyText(item.name);
                  setCopied(item.name);
                }}
              >
                <div style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
                  {item.name}
                </div>
                <div style={{ color: "#8e8e93", fontSize: 12 }}>
                  {copied === item.name ? "Copied" : item.note}
                </div>
              </button>
            ))}
          </div>
          <ol className="guide-steps">
            <li>Open this site in Safari on iPhone.</li>
            <li>Tap Share, then Add to Home Screen.</li>
            <li>Launch Chevy Hub from the new icon for standalone mode.</li>
          </ol>
        </div>
      ) : null}
    </div>
  );
}

function LockIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

function TabIcon({ id }: { id: Tab }) {
  const common = {
    width: 22,
    height: 22,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
  } as const;
  if (id === "chat") {
    return (
      <svg {...common}>
        <path d="M5 6.5h14v9H9l-4 3v-12z" />
      </svg>
    );
  }
  if (id === "compare") {
    return (
      <svg {...common}>
        <path d="M8 5v14M16 5v14M5 9h6M13 15h6" />
      </svg>
    );
  }
  if (id === "exa") {
    return (
      <svg {...common}>
        <circle cx="11" cy="11" r="6" />
        <path d="M16 16l4 4" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M4 11.5 12 5l8 6.5V20H4v-8.5z" />
    </svg>
  );
}

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognition;
    webkitSpeechRecognition?: new () => SpeechRecognition;
  }
}
