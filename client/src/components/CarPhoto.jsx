import { useEffect, useState } from 'react';
import CarImage from './CarImage.jsx';
import RetryImg from './RetryImg.jsx';

/**
 * Фото авто: власне фото оголошення (галерея з Wikimedia Commons або посилання менеджера).
 * Якщо власного фото немає або воно не завантажилось — векторна ілюстрація кузова
 * в кольорі авто (фото моделі не показуємо: воно може бути іншого кольору чи покоління).
 * large — повнорозмірне фото (сторінка авто), інакше — мініатюра (картки, таблиці).
 */
export default function CarPhoto({ car, large = false, className = '' }) {
  const src = large ? car.photoUrl || car.photoThumb : car.photoThumb || car.photoUrl;
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);

  if (!src || failed) return <CarImage bodyType={car.bodyType} color={car.color} className={className} />;
  return (
    <div className={`overflow-hidden bg-slate-100 ${className}`}>
      <RetryImg
        src={src}
        alt={car.title || 'Фото автомобіля'}
        loading="lazy"
        className="h-full w-full object-cover"
        onFail={() => setFailed(true)}
      />
    </div>
  );
}
