const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";


export async function streamChat(message, checkpointId, onEvent) {
  let url = `${API_URL}/chat_stream/${encodeURIComponent(message)}`;
  if (checkpointId) url += `?checkpoint_id=${checkpointId}`;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Server returned ${res.status}`);

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const parts = buffer.split("\n\n");
    buffer = parts.pop();
    for (const part of parts) {
      if (part.startsWith("data: ")) onEvent(JSON.parse(part.slice(6)));
    }
  }
}