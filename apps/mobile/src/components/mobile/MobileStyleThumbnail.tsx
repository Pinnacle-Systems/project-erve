import { useEffect, useState } from 'react';
import type { StylePrimaryImageView } from '@erve/types';
import { apiClient } from '../../lib/api-client.js';

/** Authenticated image bytes use the existing client/session, never a public image URL. */
export function MobileStyleThumbnail({
  styleId,
  image,
  label,
}: {
  styleId: string;
  image: StylePrimaryImageView | null;
  label: string;
}) {
  const key = image ? `${styleId}/${image.id}/${image.updatedAt}` : '';
  const [loaded, setLoaded] = useState({ key: '', url: '' });
  useEffect(() => {
    if (!image) return;
    const controller = new AbortController();
    let url = '';
    void apiClient
      .get<Blob>(`/styles/${styleId}/images/${image.id}/content`, {
        responseType: 'blob',
        signal: controller.signal,
      })
      .then((response) => {
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(response.data);
        setLoaded({ key, url });
      })
      .catch(() => {
        /* A readable fallback keeps the transaction usable offline. */
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [styleId, image, key]);
  return (
    <span className="mobile-style-thumbnail">
      {loaded.key === key && loaded.url ? (
        <img src={loaded.url} alt={label} loading="lazy" />
      ) : (
        <span aria-label={`${label}: image unavailable`}>Style</span>
      )}
    </span>
  );
}
