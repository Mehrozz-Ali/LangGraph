export default function Message({ message, active }) {
  const { role, text, query, urls, error } = message;

  if (role === "user") return <div className="bubble user">{text}</div>;

  const links = urls.filter((url) => /^https?:\/\//.test(url));

  return (
    <div className="bot-block">
      {(query || links.length > 0) && (
        <div className="steps">
          {query && (
            <Step title="Searching the web" active={active && !links.length && !text}>
              <span className="chip">{query}</span>
            </Step>
          )}
          {links.length > 0 && (
            <Step title="Reading" active={active && !text}>
              {links.map((url) => (
                <a key={url} className="chip" href={url} target="_blank" rel="noreferrer" title={url}>
                  {url}
                </a>
              ))}
            </Step>
          )}
          {text && <Step title="Writing answer" active={active} />}
        </div>
      )}

      {active && !text && !error && (
        <div className="bubble bot thinking" role="status">
          Thinking <i /><i /><i />
        </div>
      )}
      {text && <div className="bubble bot">{text}</div>}
      {error && <div className="bubble bot error">{error}</div>}
    </div>
  );
}

function Step({ title, active, children }) {
  return (
    <div className={`step ${active ? "active" : ""}`}>
      <div>{title}</div>
      {children && <div className="chips">{children}</div>}
    </div>
  );
}