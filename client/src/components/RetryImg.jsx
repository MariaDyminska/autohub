import { useEffect, useState } from 'react';

/**
 * Зображення з повторними спробами.
 * Фото з Wikimedia Commons завантажуються через сервер AutoHub (/api/img), який
 * отримує їх по кілька штук і кешує, — так Wikimedia не відхиляє запити, коли
 * сторінка показує багато фото одночасно.
 * Поки фото не завантажилось, елемент прозорий (видно те, що під ним, — ілюстрацію),
 * тож «биту» картинку з підписом користувач не бачить. Після помилки — ще дві
 * спроби (через 1,5 і 4 секунди), потім onFail.
 */
const DELAYS = [1500, 4000];
const WIKIMEDIA = /^https:\/\/upload\.wikimedia\.org\//;

export function imageSrc(src) {
  return src && WIKIMEDIA.test(src) ? `/api/img?u=${encodeURIComponent(src)}` : src;
}

export default function RetryImg({ src, onFail, className = '', ...props }) {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    setAttempt(0);
    setLoaded(false);
  }, [src]);
  const onError = () => {
    setLoaded(false);
    if (attempt < DELAYS.length) setTimeout(() => setAttempt((a) => a + 1), DELAYS[attempt]);
    else onFail?.();
  };
  // key змушує браузер створити новий елемент і повторити запит
  return (
    <img
      key={`${src}#${attempt}`}
      src={imageSrc(src)}
      referrerPolicy="no-referrer"
      onLoad={() => setLoaded(true)}
      onError={onError}
      className={`${className} transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
      {...props}
    />
  );
}
