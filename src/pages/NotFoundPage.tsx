import { Link } from 'react-router';
import { SleepingCat } from '../components/pixel/SleepingCat';
import { useI18n } from '../i18n';

export function NotFoundPage() {
  const { t } = useI18n();
  return (
    <div className="flex flex-col items-center py-16 text-center">
      <SleepingCat scale={4} />
      <h1 className="mt-8 text-lg font-semibold text-ink">{t('notFound.title')}</h1>
      <Link to="/" className="mt-3 font-medium text-accent hover:underline">
        {t('notFound.back')}
      </Link>
    </div>
  );
}
