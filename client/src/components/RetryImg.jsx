import { useEffect, useState } from 'react';

/**
 * Зображення з повторними спробами: сервер Wikimedia інколи не встигає одразу віддати
 * мініатюру (особливо коли сторінка запитує багато фото разом), тож перед тим як
 * показати запасний варіант, пробуємо ще двічі — через 1,5 і 4 секунди.
 */
const DELAYS = [1500, 4000];

export default function RetryImg({ src, onFail, ...props }) {
  const [attempt, setAttempt] = useState(0);
  useEffect(() => setAttempt(0), [src]);
  const onError = () => {
    if (attempt < DELAYS.length) setTimeout(() => setAttempt((a) => a + 1), DELAYS[attempt]);
    else onFail?.();
  };
  // key змушує браузер створити новий елемент і повторити запит
  return <img key={`${src}#${attempt}`} src={src} referrerPolicy="no-referrer" onError={onError} {...props} />;
}
