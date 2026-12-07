import { Globe } from 'lucide-react';
import { useTranslation } from './i18n';

/* Reusable Soomaali / English switcher.
   - `variant="light"` (default) for the public header on light backgrounds.
   - `variant="onDark"` for dark footers / hero areas.
   - `variant="admin"` for the admin dashboard header.
   Labels are always shown as "Soomaali" and "English" (not translated). */

const base =
  'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border p-0.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400';

const tones = {
  light: 'border-zinc-300 bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800',
  onDark: 'border-white/30 bg-white/10',
  admin: 'border-zinc-300 bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800',
};

export default function LanguageSwitcher({ variant = 'light', className = '' }) {
  const { lang, setLang } = useTranslation();
  const activeCls = 'bg-lime-400 text-zinc-950';
  const idleCls =
    variant === 'onDark'
      ? 'text-white/80 hover:text-white'
      : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white';

  return (
    <div className={`${base} ${tones[variant] || tones.light} ${className}`} role="group" aria-label="Language / Luqadda">
      <Globe className="mx-1 h-4 w-4 shrink-0 opacity-70" aria-hidden="true" />
      <button
        type="button"
        onClick={() => setLang('so')}
        aria-pressed={lang === 'so'}
        className={`rounded-md px-2 py-1 transition ${lang === 'so' ? activeCls : idleCls}`}
      >
        Soomaali
      </button>
      <button
        type="button"
        onClick={() => setLang('en')}
        aria-pressed={lang === 'en'}
        className={`rounded-md px-2 py-1 transition ${lang === 'en' ? activeCls : idleCls}`}
      >
        English
      </button>
    </div>
  );
}