import { useState } from "react";
import { KEY_STORAGE, getApiKey } from "./extract";

/** Bring-your-own-key settings. The key is stored only in this browser's localStorage. */
export default function Settings({ reason, onClose }: { reason?: string; onClose: () => void }) {
  const [key, setKey] = useState(getApiKey());
  const saved = getApiKey();

  const save = () => {
    const k = key.trim();
    if (k) localStorage.setItem(KEY_STORAGE, k);
    onClose();
  };
  const remove = () => {
    localStorage.removeItem(KEY_STORAGE);
    setKey("");
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-label="Settings">
        <div className="modal-head">
          <h2>AI extraction settings</h2>
          <button className="close" onClick={onClose} aria-label="Close settings">
            ×
          </button>
        </div>
        {reason && <p className="modal-reason">{reason}</p>}
        <p>
          To read new leases, this dashboard sends each PDF to Claude using <strong>your own Anthropic API key</strong>. The 10
          sample leases work without one.
        </p>
        <label className="field">
          <span>Anthropic API key</span>
          <input
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder="sk-ant-…"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && save()}
          />
        </label>
        <ul className="fine">
          <li>Stored only in this browser. It is sent only to Anthropic's API (api.anthropic.com), never to this site.</li>
          <li>Each lease you add is billed to that key's Anthropic account.</li>
          <li>
            Get a key at{" "}
            <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noreferrer">
              console.anthropic.com
            </a>
            .
          </li>
        </ul>
        <div className="modal-actions">
          {saved && (
            <button className="btn-text danger" onClick={remove}>
              Remove saved key
            </button>
          )}
          <button className="btn-solid" onClick={save} disabled={!key.trim()}>
            Save key
          </button>
        </div>
      </div>
    </div>
  );
}
