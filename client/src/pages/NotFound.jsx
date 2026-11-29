import { Link } from 'react-router-dom';
import { EmptyState } from '../components/ui.jsx';

export default function NotFound() {
  return (
    <div className="container-page py-16">
      <EmptyState
        mood="oops"
        title="Ця сторінка поїхала на СТО"
        text="Гайка пошукала під капотом, але такої сторінки немає. Можливо, посилання застаріло."
        action={<Link to="/" className="btn-primary">На головну</Link>}
      />
    </div>
  );
}
