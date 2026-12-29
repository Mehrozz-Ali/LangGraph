import { useEffect, useRef, useState } from "react";
import Header from "./components/Header.jsx";
import Message from "./components/Message.jsx";
import InputBar from "./components/InputBar.jsx";
import { streamChat } from "./api.js";
import "./App.css";

export default function App() {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const checkpointId = useRef(null); // conversation memory
  const bottom = useRef(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // apply a change to the last (bot) message
  function updateBot(change) {
    setMessages((prev) => [...prev.slice(0, -1), change(prev.at(-1))]);
  }

  function handleEvent(event) {
    if (event.type === "checkpoint") checkpointId.current = event.checkpoint_id;
    if (event.type === "content")
      updateBot((m) => ({ ...m, text: m.text + event.content }));
    if (event.type === "search_start")
      updateBot((m) => ({ ...m, query: event.query }));
    if (event.type === "search_results")
      updateBot((m) => ({ ...m, urls: [...new Set([...m.urls, ...event.urls])] }));
    if (event.type === "error")
      updateBot((m) => ({ ...m, error: event.message }));
  }

  async function sendMessage(text, file) {
    // the screen shows the file name, the model also gets the file text
    const shown = file ? `${text}\n📎 ${file.name}` : text;
    const sent = file ? `${text}\n\nAttached file "${file.name}":\n${file.content}` : text;

    setLoading(true);
    setMessages((prev) => [
      ...prev,
      { role: "user", text: shown },
      { role: "bot", text: "", query: "", urls: [], error: "" },
    ]);

    try {
      await streamChat(sent, checkpointId.current, handleEvent);
    } catch (err) {
      updateBot((m) => ({ ...m, error: err.message }));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page">
      <div className="window">
        <Header />
        <main className="chat">
          {messages.length === 0 && <p className="empty">Ask me anything</p>}
          {messages.map((m, i) => (
            <Message key={i} message={m} active={loading && i === messages.length - 1} />
          ))}
          <div ref={bottom} />
        </main>
        <InputBar onSend={sendMessage} loading={loading} />
      </div>
    </div>
  );
}