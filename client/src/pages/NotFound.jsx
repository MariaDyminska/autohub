import { Link } from 'react-router-dom';
import { EmptyState } from '../components/ui.jsx';

export default function NotFound() {
  return (
    <div className="container-page py-16">
      <EmptyState title="Сторінку не знайдено" text="Можливо, посилання застаріло або сторінку видалено." action={<Link to="/" className="btn-primary">На головну</Link>} />
    </div>
  );
}
