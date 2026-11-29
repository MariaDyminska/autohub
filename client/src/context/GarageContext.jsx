import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { unlock } from '../utils/stickers.js';

/**
 * «Обране» і «Порівняння» — списки ідентифікаторів авто.
 * Зберігаються в localStorage браузера, тому доступні і без входу в систему.
 */
const GarageContext = createContext(null);
export const COMPARE_LIMIT = 3;

function readList(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(value) ? value.filter((v) => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function writeList(key, list) {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // сховище недоступне — списки житимуть до перезавантаження сторінки
  }
}

export function GarageProvider({ children }) {
  const [favorites, setFavorites] = useState(() => readList('autohub_favorites'));
  const [compare, setCompare] = useState(() => readList('autohub_compare'));
  const [notice, setNotice] = useState('');

  useEffect(() => { writeList('autohub_favorites', favorites); }, [favorites]);
  useEffect(() => { writeList('autohub_compare', compare); }, [compare]);
  // наліпки Гайки
  useEffect(() => {
    if (favorites.length >= 1) unlock('first-fav');
    if (favorites.length >= 5) unlock('garage-5');
  }, [favorites]);
  useEffect(() => { if (compare.length >= 3) unlock('compare-3'); }, [compare]);
  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => setNotice(''), 3000);
    return () => clearTimeout(t);
  }, [notice]);

  const toggleFavorite = useCallback((id) => {
    setFavorites((list) => (list.includes(id) ? list.filter((x) => x !== id) : [id, ...list]));
  }, []);

  const toggleCompare = useCallback((id) => {
    setCompare((list) => {
      if (list.includes(id)) return list.filter((x) => x !== id);
      if (list.length >= COMPARE_LIMIT) {
        setNotice(`Порівнювати можна до ${COMPARE_LIMIT} авто. Приберіть одне зі списку.`);
        return list;
      }
      return [...list, id];
    });
  }, []);

  const value = useMemo(
    () => ({
      favorites,
      compare,
      notice,
      isFavorite: (id) => favorites.includes(id),
      inCompare: (id) => compare.includes(id),
      toggleFavorite,
      toggleCompare,
      removeFavorite: (id) => setFavorites((l) => l.filter((x) => x !== id)),
      removeCompare: (id) => setCompare((l) => l.filter((x) => x !== id)),
      clearCompare: () => setCompare([]),
    }),
    [favorites, compare, notice, toggleFavorite, toggleCompare],
  );
  return <GarageContext.Provider value={value}>{children}</GarageContext.Provider>;
}

export const useGarage = () => useContext(GarageContext);
