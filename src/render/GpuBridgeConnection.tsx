import { useState } from 'react';
import {
  DEFAULT_LOCAL_BRIDGE_URL,
  getLocalBridgeConfig,
  setLocalBridgeConfig,
  type LocalBridgeHealth,
} from './localBridge';

export function GpuBridgeConnection({
  bridge,
  disabled,
  onRecheck,
}: {
  bridge?: LocalBridgeHealth;
  disabled?: boolean;
  onRecheck: () => unknown;
}) {
  const initial = getLocalBridgeConfig();
  const [url, setUrl] = useState(initial.url);
  const [token, setToken] = useState(initial.token);
  const [savedNotice, setSavedNotice] = useState('');

  const saveAndCheck = async () => {
    const next = setLocalBridgeConfig({ url, token });
    setUrl(next.url);
    setToken(next.token);
    setSavedNotice('Tarkistetaan yhteyttä…');
    await onRecheck();
    setSavedNotice('');
  };

  const resetLocal = async () => {
    const next = setLocalBridgeConfig({ url: DEFAULT_LOCAL_BRIDGE_URL, token: '' });
    setUrl(next.url);
    setToken(next.token);
    await onRecheck();
  };

  return (
    <details className="gpu-bridge-connection">
      <summary>
        Etä-GPU / mobiiliyhteys
        {url !== DEFAULT_LOCAL_BRIDGE_URL ? ` · ${url.replace(/^https?:\/\//, '')}` : ''}
      </summary>
      <p className="muted">
        Voit yhdistää myös tabletilla tai toiselta laitteelta oman koneesi RTX-siltaan: käynnistä
        pöytäkoneella <code>npm run render:gpu:lan</code> ja syötä konsolin osoite sekä parituskoodi
        alle.
      </p>
      <label>
        GPU-sillan osoite
        <input
          type="url"
          aria-label="GPU-sillan osoite"
          placeholder={DEFAULT_LOCAL_BRIDGE_URL}
          disabled={disabled}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
      </label>
      <label>
        Parituskoodi (token, valinnainen)
        <input
          type="password"
          aria-label="GPU-sillan parituskoodi"
          placeholder="Tarvitaan LAN-tilassa"
          disabled={disabled}
          value={token}
          onChange={(e) => setToken(e.target.value)}
        />
      </label>
      <div className="trace-buttons">
        <button
          type="button"
          className="button outlined"
          disabled={disabled}
          onClick={() => void saveAndCheck()}
        >
          Tallenna ja testaa
        </button>
        {url !== DEFAULT_LOCAL_BRIDGE_URL && (
          <button
            type="button"
            className="button subtle"
            disabled={disabled}
            onClick={() => void resetLocal()}
          >
            Paikallinen (127.0.0.1)
          </button>
        )}
      </div>
      {savedNotice && <p className="muted">{savedNotice}</p>}
      {bridge?.authRequired && !bridge.ok && (
        <p className="render-error" role="alert">
          {bridge.error || 'Parituskoodi puuttuu tai on virheellinen.'}
        </p>
      )}
    </details>
  );
}
