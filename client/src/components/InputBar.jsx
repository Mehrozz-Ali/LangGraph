import { useRef, useState } from "react";

const EMOJIS = ["😀", "😂", "😍", "🤔", "👍", "🙏", "🔥", "🎉"];
const MAX_CHARS = 4000; // small local models can't read long files

export default function InputBar({ onSend, loading }) {
  const [text, setText] = useState("");
  const [file, setFile] = useState(null);
  const [showEmojis, setShowEmojis] = useState(false);
  const [notice, setNotice] = useState("");
  const fileInput = useRef(null);

  async function pickFile(e) {
    const picked = e.target.files[0];
    e.target.value = ""; // allows picking the same file again
    if (!picked) return;
    const content = await picked.text();
    setFile({ name: picked.name, content: content.slice(0, MAX_CHARS) });
    setNotice(content.length > MAX_CHARS ? `Only the first ${MAX_CHARS} characters will be sent.` : "");
  }

  function removeFile() {
    setFile(null);
    setNotice("");
  }

  function submit(e) {
    e.preventDefault();
    if (!text.trim() || loading) return;
    onSend(text.trim(), file);
    setText("");
    removeFile();
    setShowEmojis(false);
  }

  return (
    <div className="input-area">
      {file && (
        <div className="file-tag">
          📎 {file.name}
          <button type="button" onClick={removeFile} aria-label="Remove file">✕</button>
          <small>{notice}</small>
        </div>
      )}
      {showEmojis && (
        <div className="emojis">
          {EMOJIS.map((emoji) => (
            <button key={emoji} type="button" onClick={() => setText((t) => t + emoji)}>
              {emoji}
            </button>
          ))}
        </div>
      )}

      <form className="input-bar" onSubmit={submit}>
        <button type="button" className="icon" onClick={() => setShowEmojis((s) => !s)} aria-label="Emoji">☺</button>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a message" />
        <button type="button" className="icon" onClick={() => fileInput.current.click()} aria-label="Attach file">📎</button>
        <input ref={fileInput} type="file" accept=".txt,.md,.csv" onChange={pickFile} hidden />
        <button className="send" disabled={loading || !text.trim()} aria-label="Send">➤</button>
      </form>
    </div>
  );
}