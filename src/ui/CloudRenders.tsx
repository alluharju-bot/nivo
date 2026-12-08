import { useEffect, useState } from 'react';
import { cloudClient } from '../cloud/client';
import { listRenders, readRender, type RenderEntry } from '../cloud/renderLibrary';
import type { CloudController } from '../cloud/useCloud';
import { downloadFile } from '../storage/projects';

export function CloudRenders({ owner, media }: { owner: string; media: CloudController['media'] }) {
  const [entries, setEntries] = useState<RenderEntry[]>([]);
  const [refresh, setRefresh] = useState(0),
    [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(''),
    [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    void cloudClient()
      .then((client) => listRenders(client, owner))
      .then((rows) => {
        if (active) setEntries(rows);
      })
      .catch(() => {
        if (active) setError('Renderikirjaston lataus epäonnistui. Tarkista pilviyhteys.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [owner, refresh, media.revision]);
  const download = async (entry: RenderEntry) => {
    setDownloading(entry.id);
    setError('');
    try {
      const client = await cloudClient();
      const blob = await readRender(client, entry);
      if ((await client.auth.getSession()).data.session?.user.id === owner)
        downloadFile(blob, entry.filename, entry.mime);
    } catch {
      setError('Tiedoston lataus epäonnistui. Yritä uudelleen.');
    } finally {
      setDownloading('');
    }
  };
  return (
    <section aria-label="Renderikirjasto">
      <div className="cloud-heading">
        <strong>Renderöidyt kuvat ja videot</strong>
        <button
          disabled={loading}
          onClick={() => {
            void media.retry();
            setRefresh((n) => n + 1);
          }}
        >
          Päivitä renderikirjasto
        </button>
      </div>
      {entries.map((entry) => (
        <div key={entry.id} className="cloud-project-row">
          <div>
            <strong>{entry.filename}</strong>
            <small>
              {new Date(entry.created_at).toLocaleString('fi-FI')} ·{' '}
              {(entry.bytes / (1024 * 1024)).toLocaleString('fi-FI', { maximumFractionDigits: 1 })}{' '}
              Mt
            </small>
          </div>
          <button disabled={!!downloading} onClick={() => void download(entry)}>
            {downloading === entry.id ? 'Ladataan…' : 'Lataa'}
          </button>
        </div>
      ))}
      {error && <p role="alert">{error}</p>}
      {!entries.length && !error && (
        <p className="muted">
          {loading
            ? 'Ladataan renderikirjastoa…'
            : 'Uudet renderit tallentuvat tänne, kun olet kirjautunut sisään.'}
        </p>
      )}
      {media.notice && <p role="status">{media.notice}</p>}
    </section>
  );
}
