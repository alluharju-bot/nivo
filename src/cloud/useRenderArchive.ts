import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { downloadFile } from '../storage/projects';
import { cloudClient } from './client';
import {
  forgetRender,
  queueRender,
  queuedRender,
  queuedRenderIds,
  renderScope,
  uploadRender,
} from './renderLibrary';

type ArchiveRender = (blob: Blob, filename: string) => void;
export const RenderArchiveContext = createContext<ArchiveRender | undefined>(undefined);
export function useDownloadRender() {
  const archive = useContext(RenderArchiveContext);
  return useCallback(
    (blob: Blob, filename: string, mime: string) => {
      downloadFile(blob, filename, mime);
      archive?.(blob, filename);
    },
    [archive],
  );
}
function errorText(error: unknown) {
  return typeof error === 'object' && error && 'message' in error
    ? String(error.message)
    : String(error);
}
export function useRenderArchive(owner?: string) {
  const active = useRef(owner);
  active.current = owner;
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const worker = useMemo(() => {
    let running = false,
      requested = false;
    const show = (message: string) => {
      if (owner === active.current) setNotice(message);
    };
    const upload = async () => {
      if (!owner || active.current !== owner) return;
      requested = true;
      if (running) return;
      running = true;
      try {
        while (requested && active.current === owner) {
          requested = false;
          const ids = await queuedRenderIds(renderScope(owner));
          for (const id of ids) {
            if (active.current !== owner) return;
            const file = await queuedRender(id);
            if (!file) continue;
            show('Tallennetaan pilveen · ' + file.filename);
            await uploadRender(await cloudClient(), file);
            await forgetRender(file.id);
            if (active.current === owner) {
              setRevision((value) => value + 1);
              show('Tallessa pilvessä · ' + file.filename);
            }
          }
        }
      } catch (error) {
        show('Renderin pilvitallennus odottaa · ' + errorText(error));
      } finally {
        running = false;
      }
    };
    const archive = owner
      ? (blob: Blob, filename: string) => {
          void queueRender({
            id: crypto.randomUUID(),
            scope: renderScope(owner),
            owner,
            filename,
            blob,
          })
            .then(upload)
            .catch((error) => show('Renderin pilvitallennus epäonnistui · ' + errorText(error)));
        }
      : undefined;
    return { archive, upload };
  }, [owner]);
  useEffect(() => {
    setNotice('');
    void worker.upload();
    window.addEventListener('online', worker.upload);
    return () => window.removeEventListener('online', worker.upload);
  }, [worker]);
  return { save: worker.archive, retry: worker.upload, notice, revision };
}
