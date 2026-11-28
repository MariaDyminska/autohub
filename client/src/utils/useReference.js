import { useEffect, useState } from 'react';
import { api } from '../api/client.js';

let cache = null;

/** Довідник марок/моделей і метадані (опції, курс) з кешуванням між сторінками. */
export function useReference() {
  const [data, setData] = useState(cache);
  useEffect(() => {
    if (cache) return;
    Promise.all([api('/brands'), api('/brands/meta')]).then(([brands, meta]) => {
      cache = { brands, meta };
      setData(cache);
    });
  }, []);
  return data;
}

export function resetReferenceCache() {
  cache = null;
}
