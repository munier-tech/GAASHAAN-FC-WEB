import { useEffect, useRef, useState } from 'react';
import {
  Link, NavLink, Outlet, Route, Routes, useLocation, useNavigate, useOutletContext, useParams,
} from 'react-router-dom';
import {
  ArrowRight, ArrowUpRight, Award, CalendarDays, ChevronDown, ChevronRight, Clock, Facebook, History,
  Image as ImageIcon, Instagram, Loader2, LogOut, Mail, MapPin, Menu, Moon, Newspaper, Phone,
  Repeat, Settings, Shield, Shirt, Star, Sun, Trophy, Twitter, Users, X, Youtube,
} from 'lucide-react';
import api, { getPublicContent, handleMediaError, resolveMediaURL, setAuthToken } from './api';
import { useSiteStore } from './store';
import { useTranslation, getActiveLocale } from './i18n';
import LanguageSwitcher from './LanguageSwitcher';
import AdminManager from './AdminManager';
import ClubSettingsManager from './ClubSettingsManager';
import ContactMessagesManager from './ContactMessagesManager';
import MediaLibrary from './MediaLibrary';

/* =====================================================================
   NAVIGATION  (only routes that exist in <Routes> below)
   ===================================================================== */
const navigation = [
  { label: 'Home', to: '/' },
  {
    label: 'Club',
    children: [
      { label: 'Club history', to: '/club', desc: 'The story of the club' },
      { label: 'About us', to: '/about', desc: 'Who we are' },
    ],
  },
  { label: 'Squad', to: '/players' },
  {
    label: 'Matches',
    children: [
      { label: 'Fixtures', to: '/fixtures', desc: 'Upcoming matches' },
      { label: 'Results', to: '/results', desc: 'Final scores by season' },
    ],
  },
  { label: 'News', to: '/news' },
  { label: 'Honors', to: '/honors' },
  { label: 'Contact', to: '/contact' },
];

/* =====================================================================
   THEME HOOK
   ===================================================================== */
function useTheme() {
  const [theme, setThemeState] = useState(() => {
    try {
      const s = localStorage.getItem('gaashaan-theme');
      if (s === 'light' || s === 'dark') return s;
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch { return 'light'; }
  });
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('theme-transition');
    root.classList.toggle('dark', theme === 'dark');
    try { localStorage.setItem('gaashaan-theme', theme); } catch { /* ignore */ }
    const t = setTimeout(() => root.classList.remove('theme-transition'), 300);
    return () => clearTimeout(t);
  }, [theme]);
  const toggle = () => setThemeState((t) => (t === 'dark' ? 'light' : 'dark'));
  return { theme, toggle };
}

/* =====================================================================
   DESIGN SYSTEM
   Fonts (Barlow Condensed + Barlow) load automatically via useFonts() below.
   ===================================================================== */
const DISPLAY = { fontFamily: "'Barlow Condensed', 'Oswald', 'Arial Narrow', Impact, sans-serif" };
const BODY_STACK = "'Barlow', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const FONTS_HREF = 'https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@0,600;0,700;0,800;1,700;1,800&family=Barlow:wght@400;500;600;700&display=swap';

/* Loads Barlow Condensed (headlines, scores, numbers) + Barlow (body, nav, buttons)
   automatically, so nothing needs to be added to index.html. */
function useFonts() {
  useEffect(() => {
    if (!document.querySelector('link[data-gaashaan-fonts]')) {
      const pre1 = document.createElement('link');
      pre1.rel = 'preconnect'; pre1.href = 'https://fonts.googleapis.com';
      const pre2 = document.createElement('link');
      pre2.rel = 'preconnect'; pre2.href = 'https://fonts.gstatic.com'; pre2.crossOrigin = 'anonymous';
      const css = document.createElement('link');
      css.rel = 'stylesheet'; css.href = FONTS_HREF; css.setAttribute('data-gaashaan-fonts', 'true');
      document.head.append(pre1, pre2, css);
    }
    const prev = document.body.style.fontFamily;
    document.body.style.fontFamily = BODY_STACK;
    document.body.style.textRendering = 'optimizeLegibility';
    return () => { document.body.style.fontFamily = prev; };
  }, []);
}

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-zinc-950';

const T = {
  page: 'bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100',
  alt: 'bg-zinc-50 dark:bg-zinc-900',
  card: 'rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900',
  cardAlt: 'rounded-xl border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950',
  cardHover: 'transition duration-300 hover:-translate-y-0.5 hover:border-lime-500 motion-reduce:transition-none motion-reduce:hover:translate-y-0',
  heading: 'text-zinc-900 dark:text-white',
  body: 'text-zinc-700 dark:text-zinc-300',
  muted: 'text-zinc-500 dark:text-zinc-400',
  border: 'border-zinc-200 dark:border-zinc-800',
  borderStrong: 'border-zinc-300 dark:border-zinc-700',
  accent: 'text-lime-700 dark:text-lime-400',
  focus: FOCUS,
  btnPrimary: `inline-flex items-center justify-center gap-2 rounded-lg bg-lime-400 px-5 py-3 text-sm font-bold text-zinc-950 transition hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS}`,
  btnOnDark: `inline-flex items-center justify-center gap-2 rounded-lg border border-white/50 px-5 py-3 text-sm font-bold text-white transition hover:bg-white/10 ${FOCUS}`,
  btnOutline: `inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-300 px-4 py-2.5 text-sm font-semibold text-zinc-800 transition hover:border-lime-500 hover:text-lime-700 dark:border-zinc-700 dark:text-zinc-200 dark:hover:text-lime-400 ${FOCUS}`,
  link: `inline-flex items-center gap-1.5 text-sm font-bold text-lime-700 transition hover:gap-2.5 dark:text-lime-400 ${FOCUS} rounded`,
  input: 'w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none transition placeholder-zinc-400 hover:border-zinc-400 focus:border-lime-500 focus:ring-2 focus:ring-lime-400/30 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder-zinc-500 dark:hover:border-zinc-600 dark:focus:border-lime-400',
};

/* =====================================================================
   HELPERS
   ===================================================================== */
const asList = (d) => (Array.isArray(d) ? d : Array.isArray(d?.items) ? d.items : []);
const isClubName = (name) => /gaashaan/i.test(name || '');

const fmtDate = (v, o = { day: 'numeric', month: 'short', year: 'numeric' }) => {
  if (!v) return '';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(getActiveLocale(), o);
};
const fmtTime = (v) => {
  if (!v) return '';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString(getActiveLocale(), { hour: '2-digit', minute: '2-digit' });
};

// Club timezone for official display. Fixtures may override it per-record.
const CLUB_TZ = 'Africa/Mogadishu';
const fmtDateTZ = (v, tz, o = { day: 'numeric', month: 'short', year: 'numeric' }) => {
  if (!v) return '';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(getActiveLocale(), { ...o, timeZone: tz || CLUB_TZ });
};
const fmtTimeTZ = (v, tz) => {
  if (!v) return '';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString(getActiveLocale(), { hour: '2-digit', minute: '2-digit', timeZone: tz || CLUB_TZ });
};
const kickoffMs = (i) => (i?.kickoff && !Number.isNaN(new Date(i.kickoff).getTime()) ? new Date(i.kickoff).getTime() : 0);
const sortByKickoff = (list, dir = 'asc') => [...list].sort((a, b) => (dir === 'asc' ? kickoffMs(a) - kickoffMs(b) : kickoffMs(b) - kickoffMs(a)));

function groupByMonth(list) {
  return list.reduce((acc, item) => {
    const d = item.kickoff ? new Date(item.kickoff) : null;
    const key = d && !Number.isNaN(d.getTime()) ? d.toLocaleString(getActiveLocale(), { month: 'long', year: 'numeric' }) : 'Date to be confirmed';
    (acc[key] = acc[key] || []).push(item);
    return acc;
  }, {});
}

function positionRank(p) {
  const s = String(p?.position || '');
  if (/goal|^gk/i.test(s)) return 0;
  if (/def|back|^cb|^lb|^rb/i.test(s)) return 1;
  if (/mid|^cm|^dm|^am/i.test(s)) return 2;
  if (/forw|strik|wing|attack|^st|^cf/i.test(s)) return 3;
  return 4;
}

const initials = (name = '') => name.split(/\s+/).map((w) => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();

function outcomeFor(item) {
  if (item.homeScore == null || item.awayScore == null) return null;
  const awayIsClub = isClubName(item.awayTeam);
  const homeIsClub = isClubName(item.homeTeam) || !awayIsClub;
  const clubScore = homeIsClub ? item.homeScore : item.awayScore;
  const oppScore = homeIsClub ? item.awayScore : item.homeScore;
  if (clubScore > oppScore) return { label: 'Win', cls: 'bg-lime-100 text-lime-800 dark:bg-lime-400/15 dark:text-lime-300' };
  if (clubScore < oppScore) return { label: 'Loss', cls: 'bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300' };
  return { label: 'Draw', cls: 'bg-zinc-200 text-zinc-800 dark:bg-zinc-500/20 dark:text-zinc-300' };
}

function normalizeLineup(raw) {
  const l = raw && !raw.starters && raw.data ? raw.data : raw;
  if (!l || l.published === false) return null;
  const starters = l.starters || l.startingEleven || l.players || [];
  if (!Array.isArray(starters)) return null;
  const filled = starters.filter((p) => p && (p.name || p.playerName));
  if (!filled.length) return null;
  const substitutes = Array.isArray(l.substitutes) ? l.substitutes.filter((p) => p && (p.name || p.playerName)) : [];
  return { formation: l.formation, starters: filled, substitutes };
}

/* Published lineups for one fixture, one per side (GET /fixtures/:id/lineup?side=home|away). */
function useLineups(fixtureId) {
  const homeQ = useFetch(fixtureId ? `/fixtures/${fixtureId}/lineup?side=home` : '');
  const awayQ = useFetch(fixtureId ? `/fixtures/${fixtureId}/lineup?side=away` : '');
  const lineups = [
    { side: 'home', lineup: normalizeLineup(homeQ.data) },
    { side: 'away', lineup: normalizeLineup(awayQ.data) },
  ].filter((l) => l.lineup);
  return { lineups, loading: homeQ.loading || awayQ.loading };
}

function useFetch(endpoint) {
  const [state, setState] = useState({ data: null, loading: Boolean(endpoint) });
  useEffect(() => {
    if (!endpoint) { setState({ data: null, loading: false }); return undefined; }
    let active = true;
    setState((st) => ({ ...st, loading: true }));
    getPublicContent(endpoint)
      .then(({ data }) => { if (active) setState({ data, loading: false }); })
      .catch(() => { if (active) setState({ data: null, loading: false }); });
    return () => { active = false; };
  }, [endpoint]);
  return state;
}

/* =====================================================================
   PRIMITIVES
   ===================================================================== */
const CREST_SIZES = { xs: 'h-8 w-8', sm: 'h-10 w-10', md: 'h-14 w-14 sm:h-16 sm:w-16', lg: 'h-24 w-24', xl: 'h-32 w-32 sm:h-44 sm:w-44' };

function Crest({ size = 'sm', source, useClubLogo = true, neutral = false, label = 'Gaashaan Football Club crest' }) {
  const { t } = useTranslation();
  const configuredLogo = useSiteStore((s) => s.clubSettings?.logoUrl);
  const logo = source || (useClubLogo ? configuredLogo : '');
  const dim = CREST_SIZES[size] || CREST_SIZES.sm;

  if (logo) {
    return <img src={resolveMediaURL(logo)} alt={label} loading="lazy" onError={handleMediaError} className={`${dim} shrink-0 rounded-full bg-white object-contain p-0.5 ring-2 ring-lime-400/60`} />;
  }
  if (neutral) {
    return (
      <div role="img" aria-label={t('Opponent badge not provided')} className={`${dim} flex shrink-0 items-center justify-center rounded-full border-2 border-dashed border-zinc-400 bg-zinc-100 text-zinc-500 dark:border-zinc-600 dark:bg-zinc-800`}>
        <span className="text-lg font-bold" style={DISPLAY}>?</span>
      </div>
    );
  }
  return (
    <div role="img" aria-label={t('Club crest placeholder')} className={`${dim} flex shrink-0 items-center justify-center rounded-full bg-lime-400 text-zinc-950 ring-2 ring-lime-300/60`}>
      <span className="text-2xl font-bold" style={DISPLAY}>G</span>
    </div>
  );
}

function Team({ name, crest, size = 'md', inline = false, reverse = false, align = 'center', onDark = false }) {
  const club = isClubName(name);
  const text = onDark ? 'text-white' : T.heading;
  const badge = <Crest size={size} source={club ? '' : crest} useClubLogo={club} neutral={!crest && !club} label={`${name || 'Team'} crest`} />;
  if (inline) {
    return (
      <div className={`flex min-w-0 items-center gap-3 ${reverse ? 'flex-row-reverse text-right' : ''}`}>
        {badge}
        <span className={`truncate text-base font-bold sm:text-lg ${text}`}>{name}</span>
      </div>
    );
  }
  return (
    <div className={`flex min-w-0 flex-col items-center gap-3 ${align === 'center' ? 'text-center' : ''}`}>
      {badge}
      <span className={`line-clamp-2 text-xl font-bold uppercase leading-tight sm:text-2xl ${text}`} style={DISPLAY}>{name}</span>
    </div>
  );
}

function Skeleton({ className = '' }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-lg bg-zinc-200 motion-reduce:animate-none dark:bg-zinc-800 ${className}`} />;
}

function CardSkeletons({ count = 3, tall = false }) {
  const { t } = useTranslation();
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label={t('Loading')}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className={`${T.card} overflow-hidden`}>
          <Skeleton className={`${tall ? 'aspect-[3/4]' : 'aspect-[16/10]'} rounded-none`} />
          <div className="space-y-3 p-5"><Skeleton className="h-3 w-1/3" /><Skeleton className="h-5 w-4/5" /><Skeleton className="h-3 w-full" /></div>
        </div>
      ))}
    </div>
  );
}

function ListSkeletons({ count = 4 }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3" role="status" aria-label={t('Loading')}>
      {Array.from({ length: count }).map((_, i) => <Skeleton key={i} className="h-24 w-full" />)}
    </div>
  );
}

function EmptyMessage({ title, message, Icon = CalendarDays }) {
  return (
    <div className={`flex items-start gap-4 rounded-xl border border-dashed p-6 ${T.borderStrong} ${T.alt}`}>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-lime-400/20 text-lime-700 dark:text-lime-400"><Icon className="h-5 w-5" /></span>
      <div>
        <b className={`block text-base font-bold ${T.heading}`}>{title}</b>
        <p className={`mt-1 text-sm ${T.muted}`}>{message}</p>
      </div>
    </div>
  );
}

function Reveal({ children, className = '' }) {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setShown(true); return undefined; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShown(true); io.disconnect(); } }, { threshold: 0.1 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={`transition duration-500 ease-out motion-reduce:transition-none ${shown ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'} ${className}`}>
      {children}
    </div>
  );
}

function Breadcrumbs({ items }) {
  const { t } = useTranslation();
  return (
    <nav aria-label={t('Breadcrumb')} className="mb-5">
      <ol className="flex flex-wrap items-center gap-1.5 text-sm text-zinc-300">
        {items.map((item, i) => {
          const last = i === items.length - 1;
          return (
            <li key={`${item.label}-${i}`} className="flex items-center gap-1.5">
              {item.to && !last ? <Link to={item.to} className="rounded transition hover:text-lime-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400">{item.label}</Link>
                : <span aria-current={last ? 'page' : undefined} className={last ? 'font-semibold text-white' : ''}>{item.label}</span>}
              {!last && <ChevronRight className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function PageHeader({ title, description, crumbs, compact = false }) {
  return (
    <section className="relative overflow-hidden border-b-4 border-lime-400 bg-zinc-950 text-white">
      <div aria-hidden="true" className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'repeating-linear-gradient(90deg, #fff 0 2px, transparent 2px 96px)' }} />
      <div className="relative mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        {crumbs && <Breadcrumbs items={crumbs} />}
        <h1 className={`max-w-4xl font-extrabold italic uppercase leading-[0.92] tracking-tight ${compact ? 'text-4xl sm:text-6xl' : 'text-6xl sm:text-8xl'}`} style={DISPLAY}>{title}</h1>
        {description && <p className="mt-4 max-w-2xl text-base text-zinc-300 sm:text-lg">{description}</p>}
      </div>
    </section>
  );
}

function SectionShell({ eyebrow, title, link, alt, dark, id, children }) {
  const bg = dark ? 'bg-zinc-900 text-white' : alt ? `${T.alt} ${T.page.split(' ')[1]}` : T.page;
  return (
    <section id={id} className={`${bg} py-14 sm:py-20`}>
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4 sm:mb-10">
          <div>
            {eyebrow && <p className={`mb-2 flex items-center gap-2 text-sm font-semibold ${dark ? 'text-lime-400' : T.accent}`}><span className="h-0.5 w-8 bg-lime-500" aria-hidden="true" />{eyebrow}</p>}
            <h2 className={`text-5xl font-extrabold uppercase leading-none tracking-tight sm:text-6xl ${dark ? 'text-white' : T.heading}`} style={DISPLAY}>{title}</h2>
          </div>
          {link && (
            <Link to={link.to} className={`group ${dark ? 'inline-flex items-center gap-1.5 rounded text-sm font-bold text-lime-400 transition hover:gap-2.5' : T.link}`}>
              {link.label} <ArrowUpRight className="h-4 w-4 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 motion-reduce:transition-none" />
            </Link>
          )}
        </div>
        <Reveal>{children}</Reveal>
      </div>
    </section>
  );
}

function PageSection({ width = 'max-w-7xl', children }) {
  return <section className={`${T.page} py-12 sm:py-16`}><div className={`mx-auto w-full ${width} px-4 sm:px-6 lg:px-8`}>{children}</div></section>;
}

function PageFade({ children }) {
  const [shown, setShown] = useState(false);
  useEffect(() => { const id = requestAnimationFrame(() => setShown(true)); return () => cancelAnimationFrame(id); }, []);
  return <div className={`transition-opacity duration-300 motion-reduce:transition-none ${shown ? 'opacity-100' : 'opacity-0'}`}>{children}</div>;
}

function ClubFacts({ settings, dark = false }) {
  const { t } = useTranslation();
  const items = [
    { Icon: Trophy, label: t('Founded year'), value: settings?.foundedYear },
    { Icon: Users, label: t('Squad'), value: settings?.squadSize },
    { Icon: MapPin, label: t('Stadium'), value: settings?.stadium?.trim?.() },
  ].filter((i) => i.value !== null && i.value !== undefined && i.value !== '');
  if (!items.length) return null;
  return (
    <dl className="flex flex-wrap gap-x-8 gap-y-4">
      {items.map(({ Icon, label, value }) => (
        <div key={label} className="flex items-center gap-3">
          <Icon className={`h-5 w-5 ${dark ? 'text-lime-400' : T.accent}`} aria-hidden="true" />
          <div>
            <dt className={`text-xs font-medium ${dark ? 'text-zinc-300' : T.muted}`}>{label}</dt>
            <dd className={`text-3xl font-bold leading-none ${dark ? 'text-white' : T.heading}`} style={DISPLAY}>{value}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}

/* =====================================================================
   CARDS
   ===================================================================== */
function NewsCard({ item, variant = 'default' }) {
  const { t } = useTranslation();
  const to = `/news/${item.slug || item.id}`;
  const date = fmtDate(item.publishedAt);
  const img = item.imageUrl ? (
    <img src={resolveMediaURL(item.imageUrl)} alt="" loading="lazy" onError={handleMediaError} className="h-full w-full object-cover transition duration-700 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100" />
  ) : (
    <div className={`flex h-full w-full items-center justify-center text-sm ${T.muted}`}>{t('No image')}</div>
  );
  const meta = (
    <div className="flex flex-wrap items-center gap-3 text-xs">
      <span className="rounded-full bg-lime-400/20 px-2.5 py-0.5 font-semibold text-lime-800 dark:text-lime-300">{item.category || t('Club news')}</span>
      {date && <span className={`inline-flex items-center gap-1 ${T.muted}`}><Clock className="h-3.5 w-3.5" aria-hidden="true" />{date}</span>}
    </div>
  );

  if (variant === 'compact') {
    return (
      <article className={`${T.card} ${T.cardHover} group overflow-hidden`}>
        <Link to={to} className={`grid grid-cols-[120px_1fr] sm:grid-cols-[180px_1fr] ${T.focus}`}>
          <div className="overflow-hidden bg-zinc-200 dark:bg-zinc-800">{img}</div>
          <div className="p-4 sm:p-5">
            {meta}
            <h3 className={`mt-2 line-clamp-2 text-base font-bold leading-snug sm:text-lg ${T.heading}`}>{item.headline}</h3>
            <p className={`mt-1 hidden line-clamp-2 text-sm sm:block ${T.muted}`}>{item.summary}</p>
          </div>
        </Link>
      </article>
    );
  }
  const featured = variant === 'featured';
  return (
    <article className={`${T.card} ${T.cardHover} group h-full overflow-hidden`}>
      <Link to={to} className={`flex h-full flex-col ${T.focus}`}>
        <div className={`overflow-hidden bg-zinc-200 dark:bg-zinc-800 ${featured ? 'aspect-[16/10]' : 'aspect-[16/10]'}`}>{img}</div>
        <div className={`flex flex-1 flex-col ${featured ? 'p-6 sm:p-8' : 'p-5'}`}>
          {meta}
          <h3 className={`mt-3 font-bold leading-snug ${T.heading} ${featured ? 'text-2xl sm:text-3xl' : 'text-lg'}`}>{item.headline}</h3>
          <p className={`mt-2 line-clamp-3 text-sm leading-relaxed ${T.muted}`}>{item.summary}</p>
          <span className={`mt-auto inline-flex items-center gap-1.5 pt-4 text-sm font-bold ${T.accent}`}>{t('Read more')} <ArrowUpRight className="h-4 w-4" aria-hidden="true" /></span>
        </div>
      </Link>
    </article>
  );
}

function PlayerCard({ player }) {
  const { t } = useTranslation();
  return (
    <article className={`${T.card} ${T.cardHover} group overflow-hidden`}>
      <Link to={`/players/${player.slug || player.id}`} className={`block ${T.focus}`}>
        <div className="relative aspect-[3/4] overflow-hidden bg-zinc-200 dark:bg-zinc-800">
          {player.photoUrl ? (
            <img src={resolveMediaURL(player.photoUrl)} alt={`${player.name}`} loading="lazy" onError={handleMediaError} className="h-full w-full object-cover object-top transition duration-700 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-6xl font-bold text-zinc-400 dark:text-zinc-600" style={DISPLAY} aria-hidden="true">{initials(player.name)}</div>
          )}
          <span className="absolute left-3 top-3 flex h-11 min-w-[2.75rem] items-center justify-center rounded-lg bg-lime-400 px-2 text-xl font-bold text-zinc-950" style={DISPLAY}>{player.number ?? '—'}</span>
        </div>
        <div className="p-4">
          <p className={`text-sm font-semibold ${T.accent}`}>{player.position || t('Player')}</p>
          <h3 className={`mt-0.5 text-2xl font-bold uppercase leading-tight ${T.heading}`} style={DISPLAY}>{player.name}</h3>
        </div>
      </Link>
    </article>
  );
}

function ResultCard({ item }) {
  const { t } = useTranslation();
  const outcome = outcomeFor(item);
  const tz = item.timezone || CLUB_TZ;
  const date = fmtDateTZ(item.kickoff, tz);
  const time = fmtTimeTZ(item.kickoff, tz);
  const end = item.endsAt ? fmtTimeTZ(item.endsAt, tz) : '';
  return (
    <div className={`${T.card} ${T.cardHover} border-l-4 p-4 sm:p-5 ${outcome?.label === 'Win' ? 'border-l-lime-500' : outcome?.label === 'Loss' ? 'border-l-red-500' : 'border-l-zinc-400'}`}>
      {item.posterUrl && (
        <div className="relative aspect-[16/9] mb-4 bg-zinc-200 dark:bg-zinc-800 rounded-lg overflow-hidden">
          <img src={resolveMediaURL(item.posterUrl)} alt={item.competition || t('Match poster')} loading="lazy" onError={handleMediaError} className="h-full w-full object-cover" />
        </div>
      )}
      <div className={`mb-4 flex flex-wrap items-center justify-between gap-2 text-sm ${T.muted}`}>
        <span className="font-semibold">{item.competition || t('Match')}{date ? ` · ${date}` : ''}{time ? ` · ${time}` : ''}{end ? `–${end}` : ''}</span>
        <span className="flex items-center gap-2">
          <span className="rounded-full bg-zinc-200 px-2.5 py-0.5 font-semibold text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200">{t('Full time')}</span>
          {outcome && <span className={`rounded-full px-2.5 py-0.5 font-semibold ${outcome.cls}`}>{t(outcome.label)}</span>}
        </span>
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <Team name={item.homeTeam} crest={item.homeCrestUrl} size="sm" inline reverse />
        <div className="rounded-lg bg-zinc-950 px-4 py-2 text-3xl font-bold tabular-nums text-white dark:bg-lime-400 dark:text-zinc-950" style={DISPLAY} aria-label={`Final score ${item.homeScore ?? 0} to ${item.awayScore ?? 0}`}>
          {item.homeScore ?? 0} – {item.awayScore ?? 0}
        </div>
        <Team name={item.awayTeam} crest={item.awayCrestUrl} size="sm" inline />
      </div>
    </div>
  );
}

function LiveCard({ item }) {
  const { t } = useTranslation();
  const now = useNow(true);
  const clock = matchClock(item, now);
  const tz = item.timezone || CLUB_TZ;
  const end = item.endsAt ? fmtTimeTZ(item.endsAt, tz) : '';
  const hasScore = item.homeScore != null && item.awayScore != null;
  return (
    <div className={`${T.card} border-l-4 border-l-red-500 p-4 sm:p-5`}>
      <div className={`mb-4 flex flex-wrap items-center justify-between gap-2 text-sm ${T.muted}`}>
        <span className="font-semibold">{item.competition || t('Match')}{item.venue ? ` · ${item.venue}` : ''}</span>
        <span className="inline-flex items-center gap-2 rounded-full bg-red-500/15 px-2.5 py-0.5 font-semibold text-red-600 dark:text-red-300">
          <span className="h-2 w-2 animate-pulse rounded-full bg-red-500 motion-reduce:animate-none" aria-hidden="true" />
          {item.paused ? t('Paused') : `${t(clock.period)} ${clock.clock}`}
        </span>
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <Team name={item.homeTeam} crest={item.homeCrestUrl} size="sm" inline reverse />
        <div className="rounded-lg bg-zinc-950 px-4 py-2 text-3xl font-bold tabular-nums text-white dark:bg-lime-400 dark:text-zinc-950" style={DISPLAY}>
          {hasScore ? `${item.homeScore} – ${item.awayScore}` : 'VS'}
        </div>
        <Team name={item.awayTeam} crest={item.awayCrestUrl} size="sm" inline />
      </div>
      <p className="mt-3 text-center text-xs text-zinc-500 dark:text-zinc-400">
        {t('Kickoff')} {fmtTimeTZ(item.kickoff, tz)}{end ? ` · ${t('End')} ${end}` : ''}{item.venue ? ` · ${item.venue}` : ''}
      </p>
    </div>
  );
}

/* =====================================================================
   LINEUP
   ===================================================================== */
function buildRows(starters, formation) {
  const parts = String(formation || '').split(/[-\s]/).map(Number).filter((n) => n > 0);
  if (starters.length !== 11 || parts.reduce((a, b) => a + b, 0) !== 10) return null;
  const sorted = [...starters].sort((a, b) => positionRank(a) - positionRank(b));
  const rows = [sorted.slice(0, 1)];
  let i = 1;
  parts.forEach((n) => { rows.push(sorted.slice(i, i + n)); i += n; });
  return rows.reverse();
}

const PITCH_BG = { backgroundImage: 'repeating-linear-gradient(0deg, rgba(255,255,255,.06) 0 40px, transparent 40px 80px)' };

function PitchPlayer({ p }) {
  const { t } = useTranslation();
  const name = p.name || p.playerName || t('Player');
  const num = p.number ?? p.shirtNumber ?? '';
  return (
    <div className="flex w-20 flex-col items-center text-center">
      <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-lime-400 text-base font-bold text-zinc-950 sm:h-10 sm:w-10" style={DISPLAY}>
        {num}
        {p.captain && <span className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-white text-[10px] font-bold text-zinc-950" title={t('Captain')}>C</span>}
      </span>
      <span className="mt-1 line-clamp-2 text-xs font-semibold leading-tight text-white">{name}</span>
    </div>
  );
}

function LineupPanel({ lineup, id, team, onDark = false }) {
  const { t } = useTranslation();
  const hasXY = lineup.starters.every((p) => typeof p.x === 'number' && typeof p.y === 'number');
  const rows = hasXY ? null : buildRows(lineup.starters, lineup.formation);
  const name = (p) => p.name || p.playerName || t('Player');
  const num = (p) => p.number ?? p.shirtNumber ?? '';
  const subs = lineup.substitutes || [];
  return (
    <div id={id} className={`border-t px-4 py-6 sm:px-8 ${onDark ? 'border-zinc-800' : T.border}`}>
      <h3 className={`mb-4 text-center text-3xl font-bold uppercase ${onDark ? 'text-white' : T.heading}`} style={DISPLAY}>
        {team ? `${team} · ` : ''}{t('Starting eleven')}{lineup.formation ? ` · ${lineup.formation}` : ''}
      </h3>
      {hasXY ? (
        <div className="relative mx-auto aspect-[3/4] max-w-md overflow-hidden rounded-xl border-2 border-white/25 bg-green-700" style={PITCH_BG}>
          <div aria-hidden="true" className="absolute inset-x-0 top-1/2 h-px bg-white/25" />
          <div aria-hidden="true" className="absolute left-1/2 top-1/2 h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/25" />
          <ul>
            {lineup.starters.map((p, i) => (
              <li key={`${name(p)}-${i}`} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${p.x}%`, top: `${p.y}%` }}>
                <PitchPlayer p={p} />
              </li>
            ))}
          </ul>
        </div>
      ) : rows ? (
        <div className="mx-auto flex aspect-[3/4] max-w-md flex-col justify-around rounded-xl border-2 border-white/25 bg-green-700 p-3" style={PITCH_BG}>
          {rows.map((row, r) => (
            <div key={r} className="flex justify-around">
              {row.map((p, k) => <PitchPlayer key={`${name(p)}-${k}`} p={p} />)}
            </div>
          ))}
        </div>
      ) : (
        <ul className="mx-auto grid max-w-2xl gap-2 sm:grid-cols-2">
          {lineup.starters.map((p, i) => (
            <li key={`${name(p)}-${i}`} className={`flex items-center gap-3 rounded-lg border px-3 py-2 ${onDark ? 'border-zinc-800 bg-zinc-900' : `${T.border} ${T.alt}`}`}>
              <span className="flex h-8 w-8 items-center justify-center rounded-md bg-lime-400 text-sm font-bold text-zinc-950">{num(p) || '–'}</span>
              <span className={`text-sm font-semibold ${onDark ? 'text-white' : T.heading}`}>{name(p)}{p.captain ? ` (${t('Captain')})` : ''}</span>
              {p.position && <span className={`ml-auto text-xs ${onDark ? 'text-zinc-400' : T.muted}`}>{p.position}</span>}
            </li>
          ))}
        </ul>
      )}
      {subs.length > 0 && (
        <div className="mx-auto mt-6 max-w-2xl">
          <h4 className={`mb-3 text-2xl font-bold uppercase ${onDark ? 'text-white' : T.heading}`} style={DISPLAY}>{t('Substitutes')}</h4>
          <ul className="flex flex-wrap gap-2">
            {subs.map((p, i) => (
              <li key={`${name(p)}-${i}`} className={`flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-sm font-semibold ${onDark ? 'border-zinc-700 bg-zinc-900 text-white' : `${T.borderStrong} ${T.alt} ${T.heading}`}`}>
                <span className="flex h-7 min-w-[1.75rem] items-center justify-center rounded-full bg-lime-400 px-1 text-sm font-bold text-zinc-950">{num(p) || '–'}</span>
                {name(p)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function LineupBoard({ fixture, lineups, id, onDark = false }) {
  const [side, setSide] = useState(lineups[0]?.side);
  const current = lineups.find((l) => l.side === side) || lineups[0];
  const teamOf = (l) => (l.side === 'home' ? fixture.homeTeam : fixture.awayTeam);
  return (
    <div id={id}>
      {lineups.length > 1 && (
        <div role="group" aria-label={t('Choose team lineup')} className="flex flex-wrap justify-center gap-2 px-4 pt-5">
          {lineups.map((l) => (
            <button
              key={l.side}
              type="button"
              aria-pressed={current.side === l.side}
              onClick={() => setSide(l.side)}
              className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition ${FOCUS} ${current.side === l.side ? 'border-lime-400 bg-lime-400 text-zinc-950' : onDark ? 'border-zinc-700 text-zinc-200 hover:border-lime-400' : `${T.borderStrong} ${T.body} hover:border-lime-500`}`}
            >
              {teamOf(l)}
            </button>
          ))}
        </div>
      )}
      <LineupPanel lineup={current.lineup} team={teamOf(current)} onDark={onDark} />
    </div>
  );
}

/* =====================================================================
   HEADER
   ===================================================================== */
function ThemeToggle({ theme, toggle, className = '' }) {
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`relative flex h-9 w-16 items-center rounded-full border bg-zinc-100 transition dark:bg-zinc-800 ${T.borderStrong} ${FOCUS} ${className}`}
    >
      <span className={`absolute flex h-7 w-7 items-center justify-center rounded-full bg-white shadow transition-transform duration-300 motion-reduce:transition-none ${theme === 'dark' ? 'translate-x-8' : 'translate-x-1'}`}>
        {theme === 'dark' ? <Moon className="h-4 w-4 text-zinc-900" /> : <Sun className="h-4 w-4 text-amber-600" />}
      </span>
    </button>
  );
}

function DesktopNav() {
  const { pathname } = useLocation();
  const { t } = useTranslation();
  const [open, setOpen] = useState(null);
  const wrap = useRef(null);
  const timer = useRef(null);

  useEffect(() => { setOpen(null); }, [pathname]);
  useEffect(() => {
    const onDown = (e) => { if (wrap.current && !wrap.current.contains(e.target)) setOpen(null); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(null); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); clearTimeout(timer.current); };
  }, []);

  const show = (label) => { clearTimeout(timer.current); setOpen(label); };
  const hideSoon = () => { clearTimeout(timer.current); timer.current = setTimeout(() => setOpen(null), 180); };
  const base = 'inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2 py-2 text-sm font-semibold transition xl:px-2.5';
  const idle = 'text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800 dark:hover:text-white';
  const active = 'bg-lime-400/20 text-lime-800 dark:text-lime-300';

  return (
    <nav ref={wrap} aria-label={t('Main')} className="hidden items-center gap-0.5 xl:flex">
      {navigation.map((item) => {
        if (!item.children) {
          return (
            <NavLink key={item.label} to={item.to} end={item.to === '/'} className={({ isActive }) => `${base} ${FOCUS} ${isActive ? active : idle}`}>
              {t(item.label)}
            </NavLink>
          );
        }
        const groupActive = item.children.some((c) => pathname.startsWith(c.to));
        const isOpen = open === item.label;
        return (
          <div
            key={item.label}
            className="relative"
            onMouseEnter={() => show(item.label)}
            onMouseLeave={hideSoon}
            onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(null); }}
          >
            <button
              type="button"
              aria-haspopup="true"
              aria-expanded={isOpen}
              onClick={() => setOpen(isOpen ? null : item.label)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  const root = e.currentTarget.parentElement;
                  setOpen(item.label);
                  setTimeout(() => root?.querySelector('a')?.focus(), 30);
                }
              }}
              className={`${base} ${FOCUS} ${groupActive || isOpen ? active : idle}`}
            >
              {t(item.label)}
              <ChevronDown className={`h-4 w-4 transition-transform duration-200 motion-reduce:transition-none ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            <div className={`absolute left-0 top-full z-50 w-64 pt-2 transition duration-200 motion-reduce:transition-none ${isOpen ? 'visible translate-y-0 opacity-100' : 'invisible -translate-y-1 opacity-0'}`}>
              <ul className={`rounded-xl border bg-white p-2 shadow-md dark:bg-zinc-900 ${T.border}`}>
                {item.children.map((c) => (
                  <li key={c.to}>
                    <NavLink to={c.to} className={({ isActive }) => `block rounded-lg px-3 py-2.5 transition ${FOCUS} ${isActive ? 'bg-lime-400/20' : 'hover:bg-zinc-100 dark:hover:bg-zinc-800'}`}>
                      {({ isActive }) => (
                        <>
                          <span className={`block text-sm font-semibold ${isActive ? 'text-lime-800 dark:text-lime-300' : T.heading}`}>{t(c.label)}</span>
                          <span className={`block text-xs ${T.muted}`}>{t(c.desc)}</span>
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        );
      })}
    </nav>
  );
}

function MobileNav({ open }) {
  const { pathname } = useLocation();
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(null);
  useEffect(() => {
    const g = navigation.find((i) => i.children?.some((c) => pathname.startsWith(c.to)));
    setExpanded(g ? g.label : null);
  }, [pathname]);

  const row = 'flex w-full items-center justify-between gap-3 rounded-lg px-3 py-3 text-base font-semibold transition';
  return (
    <div className={`grid transition-[grid-template-rows] duration-300 motion-reduce:transition-none xl:hidden ${open ? 'visible grid-rows-[1fr]' : 'invisible grid-rows-[0fr]'}`}>
      <div className="overflow-hidden">
        <nav aria-label={t('Mobile')} className={`border-t bg-white dark:bg-zinc-950 ${T.border}`}>
          <ul className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-4 sm:px-6">
            {navigation.map((item) => (
              <li key={item.label}>
                {item.children ? (
                  <>
                    <button type="button" aria-expanded={expanded === item.label} onClick={() => setExpanded(expanded === item.label ? null : item.label)} className={`${row} ${T.body} hover:bg-zinc-100 dark:hover:bg-zinc-800 ${FOCUS}`}>
                      <span className="min-w-0 break-words text-left leading-snug">{t(item.label)}</span>
                      <ChevronDown className={`h-5 w-5 shrink-0 transition-transform duration-200 motion-reduce:transition-none ${expanded === item.label ? 'rotate-180' : ''}`} aria-hidden="true" />
                    </button>
                    <div className={`grid transition-[grid-template-rows] duration-200 motion-reduce:transition-none ${expanded === item.label ? 'visible grid-rows-[1fr]' : 'invisible grid-rows-[0fr]'}`}>
                      <ul className="overflow-hidden">
                        {item.children.map((c) => (
                          <li key={c.to}>
                            <NavLink to={c.to} className={({ isActive }) => `ml-3 block break-words rounded-lg border-l-2 px-4 py-2.5 text-base leading-snug transition ${isActive ? 'border-lime-500 bg-lime-400/20 font-semibold text-lime-800 dark:text-lime-300' : `border-zinc-200 dark:border-zinc-800 ${T.body} hover:bg-zinc-100 dark:hover:bg-zinc-800`}`}>
                              {t(c.label)}
                            </NavLink>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </>
                ) : (
                  <NavLink to={item.to} end={item.to === '/'} className={({ isActive }) => `${row} break-words leading-snug ${isActive ? 'bg-lime-400/20 text-lime-800 dark:text-lime-300' : `${T.body} hover:bg-zinc-100 dark:hover:bg-zinc-800`}`}>
                    {t(item.label)}
                  </NavLink>
                )}
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}

function Header({ theme, toggle }) {
  const { menuOpen, setMenuOpen } = useSiteStore();
  const clubName = useSiteStore((s) => s.clubSettings?.name);
  const { t } = useTranslation();
  const { pathname } = useLocation();
  useEffect(() => setMenuOpen(false), [pathname, setMenuOpen]);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [setMenuOpen]);

  return (
    <header className={`sticky top-0 z-40 w-full border-b bg-white dark:bg-zinc-950 ${T.border}`}>
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link to="/" className={`flex min-w-0 items-center gap-3 rounded-lg ${FOCUS}`} aria-label={`${clubName} — ${t('Home')}`}>
          <Crest size="sm" />
          <span className="flex min-w-0 flex-col leading-none">
            <b className={`truncate text-xl font-bold uppercase tracking-wide ${T.heading}`} style={DISPLAY}>{clubName || 'Gaashaan'}</b>
            <span className={`truncate text-xs font-medium ${T.muted}`}>{t('Football Club')}</span>
          </span>
        </Link>

        <DesktopNav />

        <div className="flex shrink-0 items-center gap-2">
          <LanguageSwitcher className="hidden sm:inline-flex" />
          <ThemeToggle theme={theme} toggle={toggle} className="hidden sm:flex" />
          <Link to="/admin/dashboard" className={`${T.btnOutline} hidden !py-2 sm:inline-flex`}>{t('Admin')}</Link>
          <button
            type="button"
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition hover:bg-zinc-100 dark:hover:bg-zinc-800 xl:hidden ${T.borderStrong} ${T.body} ${FOCUS}`}
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label={menuOpen ? t('Close menu') : t('Open menu')}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      <MobileNav open={menuOpen} />
      {menuOpen && (
        <div className={`border-t px-4 py-3 sm:hidden ${T.border} bg-white dark:bg-zinc-950`}>
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
            <LanguageSwitcher />
            <ThemeToggle theme={theme} toggle={toggle} />
            <Link to="/admin/dashboard" className={T.btnOutline}>{t('Admin')}</Link>
          </div>
        </div>
      )}
    </header>
  );
}

/* =====================================================================
   FOOTER
   ===================================================================== */
function SponsorLogos({ sponsors, tone = 'light' }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {sponsors.map((s) => {
        const inner = s.logoUrl ? (
          <img src={resolveMediaURL(s.logoUrl)} alt={s.name} loading="lazy" onError={handleMediaError} className="max-h-14 w-auto max-w-full object-contain" />
        ) : (
          <span className="text-center text-sm font-bold text-zinc-800">{s.name}</span>
        );
        const tile = `flex h-24 flex-col items-center justify-center gap-1 rounded-xl border bg-white p-4 transition ${tone === 'dark' ? 'border-zinc-800' : 'border-zinc-200'}`;
        return (
          <li key={s.id || s.name}>
            {s.websiteUrl ? (
              <a href={s.websiteUrl} target="_blank" rel="noopener noreferrer" aria-label={`${s.name} (opens in a new tab)`} className={`${tile} hover:border-lime-500 ${FOCUS}`}>{inner}</a>
            ) : (
              <div className={tile}>{inner}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const fmtLong = (v) => fmtDate(v, { day: 'numeric', month: 'long', year: 'numeric' });
const byRecent = (a, b) => (Number(b.year) || 0) - (Number(a.year) || 0) || (new Date(b.awardDate || 0).getTime() || 0) - (new Date(a.awardDate || 0).getTime() || 0);

/* ---------- honors helpers ---------- */
function HonorsEmpty({ Icon = Award, title, message, dark = false }) {
  return (
    <div className={`flex items-start gap-4 rounded-xl border border-dashed p-6 ${dark ? 'border-zinc-700 bg-zinc-900/60' : 'border-zinc-300 bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900'}`}>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-lime-400/20 text-lime-700 dark:text-lime-400"><Icon className="h-5 w-5" aria-hidden="true" /></span>
      <div>
        <b className={`block text-base font-bold ${dark ? 'text-white' : T.heading}`}>{title}</b>
        <p className={`mt-1 text-sm ${dark ? 'text-zinc-400' : T.muted}`}>{message}</p>
      </div>
    </div>
  );
}

function FilterSelect({ label, value, onChange, options, allLabel }) {
  const id = `honor-filter-${label.toLowerCase()}`;
  return (
    <div className="flex flex-col">
      <label htmlFor={id} className={`mb-1.5 text-sm font-semibold ${T.body}`}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={`${T.input} !w-auto min-w-[10rem]`}>
        <option value="all">{allLabel}</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  );
}

/* ---------- Club achievement cards (dark "trophy cabinet") ---------- */
function MediaOrIcon({ honor, onOpenImage, ratio = 'aspect-[16/10]', big = false }) {
  const { t } = useTranslation();
  const img = honor.imageUrl || honor.certificateImageUrl;
  if (!img) {
    return (
      <div className={`flex ${ratio} w-full items-center justify-center bg-gradient-to-br from-lime-400/25 via-zinc-800 to-zinc-900`}>
        <Trophy className={`${big ? 'h-28 w-28' : 'h-14 w-14'} text-lime-400`} aria-hidden="true" />
      </div>
    );
  }
  return (
    <button type="button" onClick={() => onOpenImage(resolveMediaURL(img))} aria-label={`${t('View image')}: ${honor.title}`} className={`block w-full overflow-hidden bg-zinc-800 ${FOCUS}`}>
      <img src={resolveMediaURL(img)} alt={honor.title} loading="lazy" onError={handleMediaError} className={`${ratio} h-full w-full object-cover transition duration-700 hover:scale-105 motion-reduce:transition-none motion-reduce:hover:scale-100`} />
    </button>
  );
}

function FeaturedAchievement({ honor, onOpenImage }) {
  const { t } = useTranslation();
  const date = fmtLong(honor.awardDate);
  return (
    <article className="grid overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 dark:bg-zinc-950 md:grid-cols-2">
      <div className="min-h-[16rem]"><MediaOrIcon honor={honor} onOpenImage={onOpenImage} ratio="aspect-[4/3] md:aspect-auto md:h-full" big /></div>
      <div className="flex flex-col justify-center p-7 sm:p-10">
        <span className="inline-flex w-fit items-center gap-2 rounded-full bg-lime-400/15 px-3 py-1 text-sm font-semibold text-lime-300"><Star className="h-3.5 w-3.5" aria-hidden="true" />{t('Latest achievement')}</span>
        {honor.year && <p className="mt-4 text-8xl font-extrabold italic leading-none text-lime-400" style={DISPLAY}>{honor.year}</p>}
        <h3 className="mt-2 text-4xl font-bold uppercase leading-tight text-white sm:text-5xl" style={DISPLAY}>{honor.title}</h3>
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-zinc-300">
          {honor.competition && <span className="font-semibold">{honor.competition}</span>}
          {honor.category && <span>{honor.category}</span>}
          {date && <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-4 w-4 text-lime-400" aria-hidden="true" />{t('Achieved')} {date}</span>}
        </div>
        {honor.description && <p className="mt-4 line-clamp-4 leading-relaxed text-zinc-300">{honor.description}</p>}
      </div>
    </article>
  );
}

function AchievementCard({ honor, onOpenImage }) {
  const { t } = useTranslation();
  const date = fmtLong(honor.awardDate);
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 transition duration-300 hover:-translate-y-0.5 hover:border-lime-400 motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:bg-zinc-950">
      <div className="relative">
        <MediaOrIcon honor={honor} onOpenImage={onOpenImage} />
        {honor.year && <span className="absolute left-3 top-3 rounded-lg bg-lime-400 px-3 py-1 text-2xl font-bold leading-none text-zinc-950" style={DISPLAY}>{honor.year}</span>}
      </div>
      <div className="flex flex-1 flex-col p-5">
        {honor.category && <span className="w-fit rounded-full bg-lime-400/15 px-2.5 py-0.5 text-xs font-semibold text-lime-300">{honor.category}</span>}
        <h3 className="mt-3 text-3xl font-bold uppercase leading-tight text-white" style={DISPLAY}>{honor.title}</h3>
        {honor.competition && <p className="mt-1 text-sm font-semibold text-zinc-300">{honor.competition}</p>}
        {date && <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-zinc-400"><CalendarDays className="h-4 w-4 text-lime-400" aria-hidden="true" />{t('Achieved')} {date}</p>}
        {honor.description && <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-zinc-400">{honor.description}</p>}
      </div>
    </article>
  );
}

/* ---------- Award winner cards (light / theme aware) ---------- */
function WinnerCard({ honor, onOpenImage }) {
  const { t } = useTranslation();
  const img = honor.imageUrl;
  const date = fmtLong(honor.awardDate);
  return (
    <article className={`group flex h-full flex-col overflow-hidden rounded-2xl border border-l-4 border-l-lime-500 bg-white transition duration-300 hover:-translate-y-0.5 hover:border-lime-500 motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:bg-zinc-900 ${T.border}`}>
      {img && (
        <button type="button" onClick={() => onOpenImage(resolveMediaURL(img))} aria-label={`${t('View photo')}: ${honor.winnerName || honor.title}`} className={`block overflow-hidden bg-zinc-200 dark:bg-zinc-800 ${FOCUS}`}>
          <img src={resolveMediaURL(img)} alt={honor.winnerName || honor.title} loading="lazy" onError={handleMediaError} className="aspect-[4/3] w-full object-cover object-top transition duration-700 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100" />
        </button>
      )}
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-lime-400 text-zinc-950"><Award className="h-5 w-5" aria-hidden="true" /></span>
          <div className="min-w-0">
            <p className={`truncate text-sm font-bold ${T.accent}`}>{honor.title}</p>
            {honor.category && <p className={`truncate text-xs ${T.muted}`}>{honor.category}</p>}
          </div>
        </div>
        <h3 className={`mt-4 text-3xl font-bold uppercase leading-tight ${T.heading}`} style={DISPLAY}>{honor.winnerName || t('Winner to be announced')}</h3>
        {honor.winnerType && <span className="mt-2 w-fit rounded-full bg-lime-400/20 px-2.5 py-0.5 text-xs font-semibold text-lime-800 dark:text-lime-300">{honor.winnerType}</span>}
        {honor.competition && <p className={`mt-3 text-sm font-semibold ${T.body}`}>{honor.competition}</p>}
        {date && <p className={`mt-1 inline-flex items-center gap-1.5 text-sm ${T.muted}`}><CalendarDays className="h-4 w-4" aria-hidden="true" />{t('Awarded')} {date}</p>}
        {honor.description && <p className={`mt-3 line-clamp-3 text-sm leading-relaxed ${T.muted}`}>{honor.description}</p>}
        {honor.certificateImageUrl && (
          <button type="button" onClick={() => onOpenImage(resolveMediaURL(honor.certificateImageUrl))} className={`mt-auto inline-flex items-center gap-1.5 pt-4 text-sm font-bold ${T.accent} transition hover:gap-2.5 ${FOCUS} rounded`}>
            {t('View certificate')} <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </article>
  );
}

/* ---------- page ---------- */
function HonorsPage() {
  const state = useFetch('/honors');
  const { t } = useTranslation();
  const [mode, setMode] = useState('all');
  const [category, setCategory] = useState('all');
  const [year, setYear] = useState('all');
  const [winner, setWinner] = useState('all');
  const [lightbox, setLightbox] = useState('');

  useEffect(() => {
    if (!lightbox) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setLightbox(''); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [lightbox]);

  const classified = asList(state.data).filter((h) => h.recordType === 'award_winner' || h.recordType === 'club_achievement');
  const achievementsAll = classified.filter((h) => h.recordType === 'club_achievement').sort(byRecent);
  const winnersAll = classified.filter((h) => h.recordType === 'award_winner').sort(byRecent);

  const years = [...new Set(classified.map((h) => h.year).filter(Boolean))].sort((a, b) => b - a);
  const categories = [...new Set(classified.map((h) => h.category).filter(Boolean))].sort();
  const winnerNames = [...new Set(winnersAll.map((h) => h.winnerName).filter(Boolean))].sort();

  const passes = (h) => (category === 'all' || (h.category || 'Other') === category) && (year === 'all' || String(h.year) === String(year));
  const achievements = achievementsAll.filter(passes);
  const winners = winnersAll.filter((h) => passes(h) && (winner === 'all' || h.winnerName === winner));
  const hasFilters = category !== 'all' || year !== 'all' || winner !== 'all';

  const winnersByYear = winners.reduce((acc, h) => {
    const k = h.year || 'Earlier';
    (acc[k] = acc[k] || []).push(h);
    return acc;
  }, {});
  const [featured, ...restAchievements] = achievements;

  const showAchievements = mode === 'all' || mode === 'achievements';
  const showWinners = mode === 'all' || mode === 'winners';
  const modes = [['all', t('All honors'), classified.length], ['achievements', t('Club achievements'), achievementsAll.length], ['winners', t('Award winners'), winnersAll.length]];
  const stats = [
    { Icon: Trophy, label: t('Club achievements'), value: achievementsAll.length },
    { Icon: Award, label: t('Award winners'), value: winnersAll.length },
    { Icon: CalendarDays, label: t('Latest year'), value: years[0] || '—' },
  ];

  return (
    <>
      <PageHeader
        title={t('Honors')}
        description={t('Recognizing the people behind our awards and the milestones achieved by our club.')}
        crumbs={[{ label: t('Home'), to: '/' }, { label: t('Honors') }]}
      />

      {/* summary + controls */}
      <section className="bg-white py-10 dark:bg-zinc-950">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          {state.loading ? (
            <div role="status" aria-label={t('Loading honors')} className="grid gap-4 sm:grid-cols-3"><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /></div>
          ) : classified.length === 0 ? (
            <HonorsEmpty title={t('No honors published yet')} message={t('Club achievements and award winners will appear here once they are published.')} />
          ) : (
            <>
          <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
                {stats.map(({ Icon, label, value }) => (
                  <div key={label} className={`flex items-center gap-4 rounded-xl border bg-white p-5 dark:bg-zinc-900 ${T.border}`}>
                    <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-lime-400 text-zinc-950"><Icon className="h-6 w-6" aria-hidden="true" /></span>
                    <div>
                      <b className={`block text-4xl font-bold leading-none tabular-nums ${T.heading}`} style={DISPLAY}>{value}</b>
                      <span className={`text-sm ${T.muted}`}>{label}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
                <div role="group" aria-label={t('Choose what to show')} className={`inline-flex flex-wrap gap-1 rounded-xl border p-1 ${T.border}`}>
                  {modes.map(([key, label, count]) => (
                    <button key={key} type="button" aria-pressed={mode === key} onClick={() => setMode(key)} className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${FOCUS} ${mode === key ? 'bg-lime-400 text-zinc-950' : `${T.body} hover:bg-zinc-100 dark:hover:bg-zinc-800`}`}>
                      {label}
                      <span className={`rounded-full px-2 text-xs font-bold ${mode === key ? 'bg-zinc-950/15' : 'bg-zinc-200 dark:bg-zinc-800'}`}>{count}</span>
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-end gap-3">
                  <FilterSelect label={t('Category')} value={category} onChange={setCategory} options={categories} allLabel={t('All categories')} />
                  <FilterSelect label={t('Year')} value={year} onChange={setYear} options={years} allLabel={t('All years')} />
                  {showWinners && <FilterSelect label={t('Winner')} value={winner} onChange={setWinner} options={winnerNames} allLabel={t('All winners')} />}
                  {hasFilters && <button type="button" onClick={() => { setCategory('all'); setYear('all'); setWinner('all'); }} className={`inline-flex items-center rounded-lg border border-zinc-300 px-4 py-2.5 text-sm font-semibold transition hover:border-lime-500 dark:border-zinc-700 ${T.body} ${FOCUS}`}>{t('Clear filters')}</button>}
                </div>
              </div>
            </>
          )}
        </div>
      </section>

      {/* CLUB ACHIEVEMENTS */}
      {!state.loading && classified.length > 0 && showAchievements && (
        <section id="achievements" aria-labelledby="achievements-title" className="border-y-4 border-lime-400 bg-zinc-950 py-16 text-white dark:bg-zinc-900 sm:py-20">
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-lime-400"><span className="h-0.5 w-8 bg-lime-400" aria-hidden="true" />{t('As a club')}</p>
                <h2 id="achievements-title" className="text-5xl font-extrabold uppercase leading-none sm:text-6xl" style={DISPLAY}>{t('Club achievements')}</h2>
              </div>
              <span className="rounded-full bg-lime-400/15 px-3 py-1 text-sm font-semibold text-lime-300">{achievements.length} {achievements.length === 1 ? t('achievement') : t('achievements')}</span>
            </div>
            {achievements.length === 0 ? (
              <HonorsEmpty dark Icon={Trophy} title={hasFilters ? t('No matching club achievements') : t('No club achievements published')} message={hasFilters ? t('Try clearing the filters.') : t('Club trophies and milestones will appear here once published.')} />
            ) : (
              <div className="space-y-6">
                <FeaturedAchievement honor={featured} onOpenImage={setLightbox} />
                {restAchievements.length > 0 && (
                  <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {restAchievements.map((h) => <AchievementCard key={h.id} honor={h} onOpenImage={setLightbox} />)}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* AWARD WINNERS */}
      {!state.loading && classified.length > 0 && showWinners && (
        <section id="winners" aria-labelledby="winners-title" className="bg-white py-16 dark:bg-zinc-950 sm:py-20">
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className={`mb-2 flex items-center gap-2 text-sm font-semibold ${T.accent}`}><span className="h-0.5 w-8 bg-lime-500" aria-hidden="true" />{t('The people')}</p>
                <h2 id="winners-title" className={`text-5xl font-extrabold uppercase leading-none sm:text-6xl ${T.heading}`} style={DISPLAY}>{t('Award winners')}</h2>
              </div>
              <span className="rounded-full bg-lime-400/20 px-3 py-1 text-sm font-semibold text-lime-800 dark:text-lime-300">{winners.length} {winners.length === 1 ? t('winner') : t('winners')}</span>
            </div>
            {winners.length === 0 ? (
              <HonorsEmpty Icon={Award} title={hasFilters ? t('No matching award winners') : t('No award winners published')} message={hasFilters ? t('Try clearing the filters.') : t('Individual and team awards will appear here once published.')} />
            ) : (
              <div className="space-y-12">
                {Object.entries(winnersByYear).sort(([a], [b]) => (Number(b) || 0) - (Number(a) || 0)).map(([yr, list]) => (
                  <div key={yr}>
                    <div className="mb-5 flex items-center gap-4">
                      <h3 className={`text-5xl font-extrabold italic leading-none ${T.accent}`} style={DISPLAY}>{t(yr)}</h3>
                      <span className={`h-px flex-1 border-t ${T.border}`} aria-hidden="true" />
                      <span className={`text-sm font-semibold ${T.muted}`}>{list.length} {list.length === 1 ? t('award') : t('awards')}</span>
                    </div>
                    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                      {list.map((h) => <WinnerCard key={h.id} honor={h} onOpenImage={setLightbox} />)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {lightbox && (
        <div role="dialog" aria-modal="true" aria-label={t('Image viewer')} onClick={() => setLightbox('')} className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/90 p-4">
          <button type="button" autoFocus onClick={() => setLightbox('')} aria-label={t('Close viewer')} className={`absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white transition hover:bg-white/20 ${FOCUS}`}><X className="h-6 w-6" aria-hidden="true" /></button>
          <img src={lightbox} alt={t('Enlarged honor')} onError={handleMediaError} onClick={(e) => e.stopPropagation()} className="max-h-[90vh] max-w-full rounded-lg object-contain" />
        </div>
      )}
    </>
  );
}

function Footer({ sponsors }) {
  const settings = useSiteStore((s) => s.clubSettings);
  const { t } = useTranslation();
  const clubName = settings?.name || 'Gaashaan Football Club';
  const pick = (a, b) => a || settings?.socialLinks?.[b];
  const socials = [
    ['Instagram', Instagram, pick(settings?.instagramUrl, 'instagram')],
    ['Facebook', Facebook, pick(settings?.facebookUrl, 'facebook')],
    ['X (Twitter)', Twitter, pick(settings?.twitterUrl, 'twitter')],
    ['YouTube', Youtube, pick(settings?.youtubeUrl, 'youtube')],
  ].filter((s) => s[2]);
  const colHead = 'mb-4 text-sm font-bold text-lime-400';
  const linkCls = `rounded text-sm text-zinc-300 transition hover:text-lime-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400`;

  return (
    <footer className="border-t-4 border-lime-400 bg-zinc-950 text-zinc-300">
      <div className="mx-auto grid w-full max-w-7xl gap-10 px-4 py-14 sm:grid-cols-2 sm:px-6 lg:grid-cols-[1.5fr_1fr_1fr_1.2fr] lg:px-8">
        <div>
          <Link to="/" className="flex items-center gap-3">
            <Crest size="md" />
            <b className="text-2xl font-bold uppercase leading-none text-white" style={DISPLAY}>{clubName}</b>
          </Link>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-zinc-400">
            {settings?.slogan || settings?.description || t('The official home of club news, squad profiles, fixtures and results.')}
          </p>
          {socials.length > 0 && (
            <ul className="mt-5 flex gap-2">
              {socials.map(([label, Icon, href]) => (
                <li key={label}>
                  <a href={href} target="_blank" rel="noopener noreferrer" aria-label={`${label} (opens in a new tab)`} className="flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-700 text-zinc-300 transition hover:border-lime-400 hover:text-lime-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400">
                    <Icon className="h-5 w-5" />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>

        <nav aria-label={t('Club links')}>
          <h2 className={colHead}>{t('The club')}</h2>
          <ul className="space-y-2.5">
            <li><Link to="/club" className={linkCls}>{t('Club history')}</Link></li>
            <li><Link to="/about" className={linkCls}>{t('About us')}</Link></li>
            <li><Link to="/players" className={linkCls}>{t('Squad')}</Link></li>
            <li><Link to="/honors" className={linkCls}>{t('Honors & awards')}</Link></li>
            <li><Link to="/contact" className={linkCls}>{t('Contact')}</Link></li>
          </ul>
        </nav>

        <nav aria-label={t('Match links')}>
          <h2 className={colHead}>{t('Matches and news')}</h2>
          <ul className="space-y-2.5">
            <li><Link to="/fixtures" className={linkCls}>{t('Fixtures')}</Link></li>
            <li><Link to="/results" className={linkCls}>{t('Results')}</Link></li>
            <li><Link to="/news" className={linkCls}>{t('News')}</Link></li>
          </ul>
        </nav>

        <div>
          <h2 className={colHead}>{t('Get in touch')}</h2>
          <ul className="space-y-3 text-sm text-zinc-300">
            {settings?.address && <li className="flex gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-lime-400" aria-hidden="true" />{settings.address}</li>}
            {settings?.contactEmail && <li className="flex gap-2"><Mail className="mt-0.5 h-4 w-4 shrink-0 text-lime-400" aria-hidden="true" /><a className="break-all hover:text-lime-400" href={`mailto:${settings.contactEmail}`}>{settings.contactEmail}</a></li>}
            {settings?.contactPhone && <li className="flex gap-2"><Phone className="mt-0.5 h-4 w-4 shrink-0 text-lime-400" aria-hidden="true" /><a className="hover:text-lime-400" href={`tel:${settings.contactPhone}`}>{settings.contactPhone}</a></li>}
            {!settings?.address && !settings?.contactEmail && !settings?.contactPhone && <li className="text-zinc-400">{t('Contact details are on the')} <Link to="/contact" className="text-lime-400 underline">{t('contact page')}</Link>.</li>}
          </ul>
        </div>
      </div>

      {sponsors.length > 0 && (
        <div className="border-t border-zinc-800">
          <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
            <h2 className="mb-5 text-sm font-bold text-lime-400">{t('Our sponsors')}</h2>
            <SponsorLogos sponsors={sponsors} tone="dark" />
          </div>
        </div>
      )}

      <div className="border-t border-zinc-800">
        <div className="mx-auto flex w-full max-w-7xl flex-col items-center justify-between gap-3 px-4 py-5 text-sm text-zinc-400 sm:flex-row sm:px-6 lg:px-8">
          <span>© {new Date().getFullYear()} {clubName}. {t('All rights reserved.')}</span>
          <Link to="/admin/dashboard" className="inline-flex items-center gap-1 rounded transition hover:text-lime-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400">{t('Admin sign in')} <ArrowUpRight className="h-3.5 w-3.5" /></Link>
        </div>
      </div>
    </footer>
  );
}

/* =====================================================================
   LAYOUT
   ===================================================================== */
function PublicLayout({ theme, toggle }) {
  const { pathname } = useLocation();
  const { t } = useTranslation();
  const { data } = useFetch('/sponsors');
  const sponsors = asList(data).filter((s) => s.active !== false);
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  return (
    <div className={`flex min-h-screen flex-col ${T.page}`}>
      <a href="#main" className="sr-only z-50 rounded-lg bg-lime-400 px-4 py-2 font-bold text-zinc-950 focus:not-sr-only focus:fixed focus:left-4 focus:top-4">{t('Skip to content')}</a>
      <Header theme={theme} toggle={toggle} />
      <main id="main" className="flex-1">
        <PageFade key={pathname}><Outlet context={{ sponsors }} /></PageFade>
      </main>
      <Footer sponsors={sponsors} />
    </div>
  );
}

/* =====================================================================
   HOME
   ===================================================================== */
function Hero({ settings, fixture }) {
  const { t } = useTranslation();
  const intro = settings?.description || settings?.slogan || 'Official news, squad profiles, fixtures and results from the club.';
  const hasImage = Boolean(settings?.heroImageUrl);
  const when = fixture ? [fmtDate(fixture.kickoff, { weekday: 'short', day: 'numeric', month: 'short' }), fmtTime(fixture.kickoff)].filter(Boolean).join(' · ') : '';
  return (
    <section className="relative isolate overflow-hidden bg-zinc-950 text-white">
      {hasImage ? (
        <img src={resolveMediaURL(settings.heroImageUrl)} alt="" fetchpriority="high" onError={handleMediaError} className="absolute inset-0 -z-10 h-full w-full object-cover" />
      ) : (
        <div aria-hidden="true" className="absolute inset-0 -z-10" style={{ backgroundImage: 'repeating-linear-gradient(90deg, #14230f 0 96px, #182b11 96px 192px)' }}>
          <div className="absolute left-1/2 top-1/2 h-[28rem] w-[28rem] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/10" />
          <div className="absolute inset-y-0 left-1/2 w-0.5 bg-white/10" />
        </div>
      )}
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-zinc-950/80 via-zinc-950/30 to-transparent" />

      <div className="mx-auto grid min-h-[78vh] w-full max-w-7xl items-center gap-10 px-4 pb-28 pt-16 sm:px-6 lg:grid-cols-[1.5fr_1fr] lg:px-8 lg:pt-24">
        <div>
          <p className="mb-4 flex items-center gap-2 text-sm font-semibold text-lime-400"><span className="h-0.5 w-8 bg-lime-400" aria-hidden="true" />{settings?.foundedYear ? `${t('Established')} ${settings.foundedYear}` : t('Official club website')}</p>
          <h1 className="text-6xl font-extrabold italic uppercase leading-[0.88] tracking-tight sm:text-8xl lg:text-9xl" style={DISPLAY}>{settings?.name || 'Gaashaan Football Club'}</h1>
          <p className="mt-5 max-w-xl text-lg text-zinc-100">{intro}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/club" className={T.btnPrimary}>{t('Explore the club')} <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
            <Link to="/fixtures" className={T.btnOnDark}>{t('Latest matches')}</Link>
          </div>
          {fixture && (
            <a href="#match-day" className={`mt-8 inline-flex max-w-full items-center gap-3 rounded-xl border border-white/25 bg-zinc-950/60 px-4 py-3 text-left transition hover:border-lime-400 ${FOCUS}`}>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-lime-400 text-zinc-950"><CalendarDays className="h-4 w-4" aria-hidden="true" /></span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-lime-300">{t('Next match')}{when ? ` · ${when}` : ''}</span>
                <span className="block truncate text-base font-bold text-white">{fixture.homeTeam} vs {fixture.awayTeam}</span>
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 text-lime-300" aria-hidden="true" />
            </a>
          )}
        </div>
        <div className="hidden justify-center lg:flex">
          <div className="relative">
            <span aria-hidden="true" className="absolute -inset-6 rounded-full border border-lime-400/40" />
            <span aria-hidden="true" className="absolute -inset-14 rounded-full border border-lime-400/20" />
            <Crest size="xl" />
          </div>
        </div>
      </div>

      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-12 bg-lime-400 [clip-path:polygon(0_100%,100%_0,100%_100%)]" />
      <div aria-hidden="true" className="absolute inset-x-0 -bottom-px h-9 bg-zinc-900 [clip-path:polygon(0_100%,100%_0,100%_100%)]" />
    </section>
  );
}

function pad2(n) { return String(n).padStart(2, '0'); }

function fmtMatchClock(totalSeconds) {
  const sec = Math.max(0, Math.floor(totalSeconds));
  return `${pad2(Math.floor(sec / 60))}:${pad2(sec % 60)}`;
}

function fmtCountdown(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${pad2(m)}m`;
  if (m > 0) return `${m}m ${pad2(sec)}s`;
  return `${sec}s`;
}

// useNow ticks every second while `active`, giving a live match clock / countdown.
function useNow(active) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

// matchClock mirrors the backend lifecycle so the public sees the same state.
function matchClock(f, nowMs) {
  const dur = f.durationMinutes > 0 ? f.durationMinutes : 90;
  const ht = f.halfTimeMinutes > 0 ? f.halfTimeMinutes : 15;
  const status = f.status || 'upcoming';
  const kick = new Date(f.kickoff).getTime() + (f.timeShiftSeconds || 0) * 1000;
  if (status === 'completed') return { label: 'Full time', period: 'FT', clock: 'FT', live: false };
  const ref = status === 'live' && f.paused && f.pausedAt ? new Date(f.pausedAt).getTime() : nowMs;
  const t = Math.floor((ref - kick) / 1000);
  const firstHalf = Math.floor(dur / 2) * 60;
  const htEnd = firstHalf + ht * 60;
  const fullEnd = dur * 60 + ht * 60;
  if (t >= fullEnd) return { label: 'Full time', period: 'FT', clock: 'FT', live: false };
  if (status === 'upcoming' && t <= 0) return { label: 'Kickoff in', period: '', clock: fmtCountdown(-t), live: false };
  let period;
  let clockSecs;
  if (t < firstHalf) { period = '1H'; clockSecs = Math.max(0, t); }
  else if (t < htEnd) { period = 'HT'; clockSecs = firstHalf; }
  else { period = '2H'; clockSecs = t - ht * 60; }
  const periodLabel = { '1H': '1st half', HT: 'Half time', '2H': '2nd half' }[period] || period;
  return { label: f.paused ? 'Paused' : 'Live', period: periodLabel, clock: fmtMatchClock(clockSecs), live: true };
}

function MatchCenter({ fixture, loading }) {
  const { t } = useTranslation();
  const fixtureId = fixture?.id;
  // Every hook runs before any early return (rules of hooks).
  const { lineups } = useLineups(fixtureId);
  const [showLineup, setShowLineup] = useState(true);
  useEffect(() => { setShowLineup(true); }, [fixtureId]);
  const ticking = Boolean(fixture) && (fixture.status === 'live' || !fixture.status || fixture.status === 'upcoming');
  const now = useNow(ticking);

  if (loading) {
    return <SectionShell dark id="match-day" eyebrow={t('Next match')} title={t('Match day')}><Skeleton className="h-72 w-full !bg-zinc-800" /></SectionShell>;
  }
  if (!fixture) {
    return (
      <SectionShell dark id="match-day" eyebrow={t('Next match')} title={t('Match day')} link={{ to: '/fixtures', label: t('All fixtures') }}>
        <EmptyMessage title={t('No upcoming fixture published')} message={t('The next match will appear here once the club confirms a fixture.')} />
      </SectionShell>
    );
  }

  const clock = matchClock(fixture, now);
  const isLive = fixture.status === 'live' && clock.live;
  const isDone = fixture.status === 'completed' || clock.period === 'FT';
  const hasScore = fixture.homeScore != null && fixture.awayScore != null;
  const tz = fixture.timezone || CLUB_TZ;
  const dateLabel = fmtDateTZ(fixture.kickoff, tz, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) || t('Date to be confirmed');
  const timeLabel = fmtTimeTZ(fixture.kickoff, tz) || t('Time to be confirmed');
  const endLabel = fixture.endsAt ? fmtTimeTZ(fixture.endsAt, tz) : '';
  const status = fixture.status ? fixture.status.charAt(0).toUpperCase() + fixture.status.slice(1) : t('Upcoming');
  const pill = isDone ? t('Full time')
    : isLive ? `${t(clock.label)} · ${t(clock.period)} ${clock.clock}`
      : clock.label === 'Kickoff in' ? `${t('Kickoff in')} ${clock.clock}` : status;

  return (
    <SectionShell dark id="match-day" eyebrow={t('Next match')} title={t('Match day')} link={{ to: '/fixtures', label: t('All fixtures') }}>
      <article className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 px-5 py-3 sm:px-8">
          <span className="text-sm font-semibold text-zinc-200">{fixture.competition || t('Friendly')}</span>
          <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-semibold tabular-nums ${isLive ? 'bg-red-500/15 text-red-300' : 'bg-lime-400/15 text-lime-300'}`}>
            <span className={`h-2 w-2 rounded-full ${isLive ? 'animate-pulse bg-red-400 motion-reduce:animate-none' : 'bg-lime-400'}`} aria-hidden="true" />{pill}
          </span>
        </div>

        {fixture.posterUrl && (
          <div className="relative aspect-[16/9] bg-zinc-800 overflow-hidden border-b border-zinc-800 px-5 py-0 sm:px-8">
            <img src={resolveMediaURL(fixture.posterUrl)} alt={fixture.competition || t('Match poster')} loading="lazy" onError={handleMediaError} className="h-full w-full object-cover" />
          </div>
        )}

        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 py-10 sm:gap-8 sm:px-8 sm:py-12">
          <Team name={fixture.homeTeam} crest={fixture.homeCrestUrl} size="lg" onDark />
          <div className="flex flex-col items-center gap-1">
            {(isLive || isDone) && hasScore ? (
              <span className="text-5xl font-bold tabular-nums text-white sm:text-7xl" style={DISPLAY} aria-label={`Score ${fixture.homeScore} to ${fixture.awayScore}`}>{fixture.homeScore} – {fixture.awayScore}</span>
            ) : (
              <span className="text-5xl font-bold text-lime-400 sm:text-7xl" style={DISPLAY}>VS</span>
            )}
            <span className="text-sm font-semibold text-zinc-200">{isLive ? `${clock.period} ${clock.clock}` : timeLabel}</span>
          </div>
          <Team name={fixture.awayTeam} crest={fixture.awayCrestUrl} size="lg" onDark />
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 border-t border-zinc-800 px-5 py-4 text-sm text-zinc-100 sm:px-8">
          <span className="inline-flex items-center gap-2"><CalendarDays className="h-4 w-4 text-lime-400" aria-hidden="true" />{dateLabel}</span>
          <span className="inline-flex items-center gap-2"><Clock className="h-4 w-4 text-lime-400" aria-hidden="true" />{t('Kickoff')} {timeLabel}{endLabel ? ` · ${t('End')} ${endLabel}` : ''}</span>
          {fixture.venue && <span className="inline-flex items-center gap-2"><MapPin className="h-4 w-4 text-lime-400" aria-hidden="true" />{fixture.venue}</span>}
        </div>

        {lineups.length > 0 ? (
          <>
            <button
              type="button"
              aria-expanded={showLineup}
              aria-controls="match-lineups"
              onClick={() => setShowLineup((v) => !v)}
              className={`flex w-full items-center justify-center gap-2 border-t border-zinc-800 py-3.5 text-sm font-bold text-lime-300 transition hover:bg-zinc-900 ${FOCUS}`}
            >
              {showLineup ? t('Hide lineups') : t('Show lineups')}
              <ChevronDown className={`h-4 w-4 transition-transform motion-reduce:transition-none ${showLineup ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            {showLineup && (
              <div id="match-lineups" className="grid gap-px bg-zinc-800 md:grid-cols-2">
                {['home', 'away'].map((side) => {
                  const found = lineups.find((l) => l.side === side);
                  const team = side === 'home' ? fixture.homeTeam : fixture.awayTeam;
                  return (
                    <div key={side} className="bg-zinc-950">
                      <p className="border-b border-zinc-800 px-4 py-2 text-center text-sm font-bold text-zinc-300">{team}</p>
                      {found ? <LineupPanel lineup={found.lineup} onDark /> : <p className="py-6 text-center text-sm font-semibold text-zinc-500">{t('Not announced')}</p>}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <p className="border-t border-zinc-800 py-4 text-center text-sm font-semibold text-zinc-400">{t('Starting lineups will be announced soon.')}</p>
        )}
      </article>
    </SectionShell>
  );
}

function Home() {
  const { sponsors } = useOutletContext();
  const { t } = useTranslation();
  const settings = useSiteStore((s) => s.clubSettings);
  const fixturesQ = useFetch('/fixtures?status=upcoming');
  const resultsQ = useFetch('/fixtures?status=completed');
  const liveQ = useFetch('/fixtures?status=live');
  const playersQ = useFetch('/players?limit=8');
  const newsQ = useFetch('/news?limit=3');
  const historyQ = useFetch('/history');

  const liveItems = sortByKickoff(asList(liveQ.data), 'asc');
  const upcoming = sortByKickoff(asList(fixturesQ.data).filter((f) => !f.status || f.status === 'upcoming'), 'asc');
  const nextFixture = upcoming[0] || asList(fixturesQ.data)[0];
  const results = sortByKickoff(asList(resultsQ.data), 'desc').slice(0, 4);
  const players = asList(playersQ.data).filter((p) => p.active !== false && p.status !== 'inactive').slice(0, 8);
  const news = asList(newsQ.data).slice(0, 3);
  const historyItem = asList(historyQ.data)[0];
  const aboutText = historyItem?.body || settings?.description || settings?.slogan;

  return (
    <>
      <Hero settings={settings} fixture={nextFixture} />
      {liveItems.length > 0 && (
        <SectionShell eyebrow={t('Live now')} title={t('Live matches')}>
          <div className="grid gap-4 lg:grid-cols-2">{liveItems.map((f) => <LiveCard key={f.id} item={f} />)}</div>
        </SectionShell>
      )}
      <MatchCenter fixture={nextFixture} loading={fixturesQ.loading} />

      <SectionShell eyebrow={t('Final scores')} title={t('Latest results')} link={{ to: '/results', label: t('View all results') }}>
        {resultsQ.loading ? <ListSkeletons count={2} /> : results.length ? (
          <div className="grid gap-4 lg:grid-cols-2">{results.map((r) => <ResultCard key={r.id} item={r} />)}</div>
        ) : <EmptyMessage Icon={Trophy} title={t('No results published yet')} message={t('Final scores will appear here after the club publishes them.')} />}
      </SectionShell>

      <SectionShell alt eyebrow={t('The squad')} title={t('Meet the players')} link={{ to: '/players', label: t('View full squad') }}>
        {playersQ.loading ? <CardSkeletons count={4} tall /> : players.length ? (
          <div className="grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4">{players.map((p) => <PlayerCard key={p.id || p.slug} player={p} />)}</div>
        ) : <EmptyMessage Icon={Users} title={t('Player profiles coming soon')} message={t('The squad will appear here once player profiles are published.')} />}
      </SectionShell>

      <SectionShell eyebrow={t('From the club')} title={t('Latest news')} link={{ to: '/news', label: t('All news') }}>
        {newsQ.loading ? <CardSkeletons count={3} /> : news.length ? (
          <div className="grid gap-5 lg:grid-cols-2">
            <NewsCard item={news[0]} variant="featured" />
            <div className="flex flex-col gap-5">{news.slice(1).map((n) => <NewsCard key={n.id || n.slug} item={n} variant="compact" />)}</div>
          </div>
        ) : <EmptyMessage Icon={Newspaper} title={t('No published news yet')} message={t('Club announcements will appear here once published.')} />}
      </SectionShell>

      <SectionShell alt eyebrow={t('About the club')} title={historyItem?.title || settings?.name || 'Gaashaan Football Club'} link={{ to: '/club', label: t('Read the full story') }}>
        <div className="grid items-center gap-8 lg:grid-cols-2">
          <div className="aspect-[4/3] overflow-hidden rounded-2xl bg-zinc-200 dark:bg-zinc-800">
            {historyItem?.imageUrl ? (
              <img src={resolveMediaURL(historyItem.imageUrl)} alt="" loading="lazy" onError={handleMediaError} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center"><Crest size="xl" /></div>
            )}
          </div>
          <div>
            {aboutText ? <p className={`line-clamp-6 text-lg leading-relaxed ${T.body}`}>{aboutText}</p>
              : <p className={`text-lg ${T.muted}`}>{t('The club story will be published here soon.')}</p>}
            <div className="mt-8"><ClubFacts settings={settings} /></div>
            <Link to="/about" className={`${T.btnOutline} mt-8`}>{t('About the club')}</Link>
          </div>
        </div>
      </SectionShell>

      {sponsors.length > 0 && (
        <SectionShell eyebrow={t('Our partners')} title={t('Sponsors')}><SponsorLogos sponsors={sponsors} /></SectionShell>
      )}
    </>
  );
}

/* =====================================================================
   NOT FOUND / STATIC PAGES
   ===================================================================== */
function NotFound({ title = 'Page not found', message = 'The page you are looking for does not exist or has not been published.' }) {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader title={t(title)} crumbs={[{ label: t('Home'), to: '/' }, { label: t(title) }]} />
      <PageSection width="max-w-3xl">
        <EmptyMessage title={t(title)} message={t(message)} />
        <Link to="/" className={`${T.btnPrimary} mt-8`}>{t('Back to home')}</Link>
      </PageSection>
    </>
  );
}

function AboutPage() {
  const settings = useSiteStore((s) => s.clubSettings);
  const { t } = useTranslation();
  return (
    <>
      <PageHeader title={t('About us')} description={settings?.slogan} crumbs={[{ label: t('Home'), to: '/' }, { label: t('Club'), to: '/club' }, { label: t('About us') }]} />
      <PageSection width="max-w-4xl">
        {settings?.aboutPublished ? (
          settings.aboutBody?.trim() ? (
            <div className="grid gap-10 md:grid-cols-[1fr_auto]">
              <div className={`whitespace-pre-wrap text-lg leading-8 ${T.body}`}>{settings.aboutBody.trim()}</div>
              <div className="flex justify-center md:justify-end"><Crest size="lg" /></div>
            </div>
          ) : <EmptyMessage title={t('About page is published')} message={t('Official About content has not been added yet.')} />
        ) : <EmptyMessage title={t('About page not published')} message={t('This page is unavailable until an administrator publishes it.')} />}
        <div className="mt-10 flex flex-wrap gap-3">
          <Link to="/club" className={T.btnPrimary}>{t('Club history')} <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
          <Link to="/contact" className={T.btnOutline}>{t('Contact the club')}</Link>
        </div>
      </PageSection>
    </>
  );
}

function ContactPage() {
  const settings = useSiteStore((s) => s.clubSettings);
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [formNotice, setFormNotice] = useState('');
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' });

  const channels = [
    settings?.contactEmail && { Icon: Mail, label: t('Email'), value: settings.contactEmail, href: `mailto:${settings.contactEmail}` },
    settings?.contactPhone && { Icon: Phone, label: t('Phone'), value: settings.contactPhone, href: `tel:${settings.contactPhone}` },
    settings?.address && { Icon: MapPin, label: t('Address'), value: settings.address },
  ].filter(Boolean);

  async function submitContact(event) {
    event.preventDefault();
    setFormError(''); setFormNotice('');
    const trimmed = { name: form.name.trim(), email: form.email.trim(), subject: form.subject.trim(), message: form.message.trim() };
    if (!trimmed.name) { setFormError(t('Name is required.')); return; }
    if (!trimmed.email.includes('@')) { setFormError(t('A valid email address is required.')); return; }
    if (!trimmed.subject) { setFormError(t('Subject is required.')); return; }
    if (!trimmed.message) { setFormError(t('Message is required.')); return; }
    if (trimmed.subject.length > 200) { setFormError(t('Subject is too long.')); return; }
    if (trimmed.message.length > 5000) { setFormError(t('Message is too long.')); return; }

    setBusy(true);
    try {
      const { data } = await api.post('/contact', trimmed);
      setFormNotice(data?.message || t('Thank you — your message has been received.'));
      setForm({ name: '', email: '', subject: '', message: '' });
    } catch (error) {
      setFormError(error.response?.data?.error || t('Could not send your message. Please try again.'));
    } finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title={t('Contact')} description={settings?.contactPublished ? settings?.contactIntro?.trim() : undefined} crumbs={[{ label: t('Home'), to: '/' }, { label: t('Contact') }]} />
      <PageSection width="max-w-4xl">
        {settings?.contactPublished && channels.length > 0 ? (
          <>
            {channels.length > 0 ? (
              <div className="grid gap-4 sm:grid-cols-3">
                {channels.map(({ Icon, label, value, href }) => (
                  <div key={label} className={`${T.card} p-6`}>
                    <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-lime-400 text-zinc-950"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                    <p className={`mt-4 text-sm font-semibold ${T.muted}`}>{label}</p>
                    {href ? <a href={href} className={`mt-1 block break-words text-base font-bold hover:text-lime-700 dark:hover:text-lime-400 ${T.heading}`}>{value}</a> : <b className={`mt-1 block text-base ${T.heading}`}>{value}</b>}
                  </div>
                ))}
              </div>
            ) : <EmptyMessage title={t('Contact channels not configured')} message={t('No official contact details have been published yet.')} />}
          </>
        ) : null}

        <div className="mt-12">
          <form onSubmit={submitContact} className="space-y-4" role="form" aria-label={t('Contact form')}>
            <div>
              <label htmlFor="contact-name" className={`mb-1.5 block text-sm font-semibold ${T.body}`}>{t('Full name')}</label>
              <input id="contact-name" name="name" type="text" autoComplete="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t('Your full name')} className={T.input} />
            </div>
            <div>
              <label htmlFor="contact-email" className={`mb-1.5 block text-sm font-semibold ${T.body}`}>{t('Email address')}</label>
              <input id="contact-email" name="email" type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="name@example.org" className={T.input} />
            </div>
            <div>
              <label htmlFor="contact-subject" className={`mb-1.5 block text-sm font-semibold ${T.body}`}>{t('Subject')}</label>
              <input id="contact-subject" name="subject" type="text" autoComplete="off" required value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder={t('What is this about?')} className={T.input} />
            </div>
            <div>
              <label htmlFor="contact-message" className={`mb-1.5 block text-sm font-semibold ${T.body}`}>{t('Message')}</label>
              <textarea id="contact-message" name="message" autoComplete="off" required value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} rows={6} placeholder={t('Tell us how we can help.')} className={`${T.input} resize-y min-h-[160px]`} />
            </div>
            {formError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">{formError}</p>}
            {formNotice && <p role="status" className="rounded-lg border border-lime-200 bg-lime-50 px-3 py-2 text-sm text-lime-800 dark:border-lime-900/60 dark:bg-lime-950/40 dark:text-lime-300">{formNotice}</p>}
            <button type="submit" disabled={busy} className={`${T.btnPrimary} w-auto`}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {busy ? t('Sending…') : t('Send message')}
            </button>
          </form>
        </div>
      </PageSection>
    </>
  );
}

/* =====================================================================
   COLLECTION PAGES
   ===================================================================== */
function NewsPage() {
  const { data, loading } = useFetch('/news');
  const { t } = useTranslation();
  const [category, setCategory] = useState('all');
  const items = asList(data);
  const categories = [...new Set(items.map((i) => i.category).filter(Boolean))];
  const filtered = category === 'all' ? items : items.filter((i) => i.category === category);
  const [first, ...rest] = filtered;

  return (
    <>
      <PageHeader title={t('News')} description={t('Official stories and announcements from the club.')} crumbs={[{ label: t('Home'), to: '/' }, { label: t('News') }]} />
      <PageSection>
        {categories.length > 0 && (
          <div className="mb-8 flex flex-wrap gap-2" role="group" aria-label={t('Filter by category')}>
            {['all', ...categories].map((c) => (
              <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)} className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition ${FOCUS} ${category === c ? 'border-lime-400 bg-lime-400 text-zinc-950' : `${T.borderStrong} ${T.body} hover:border-lime-500`}`}>
                {c === 'all' ? t('All stories') : c}
              </button>
            ))}
          </div>
        )}
        {loading ? <CardSkeletons count={6} /> : !filtered.length ? (
          <EmptyMessage Icon={Newspaper} title={t('No published news yet')} message={t('Verified club news will appear after publication.')} />
        ) : (
          <div className="space-y-6">
            <NewsCard item={first} variant="featured" />
            {rest.length > 0 && <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{rest.map((n) => <NewsCard key={n.id || n.slug} item={n} />)}</div>}
          </div>
        )}
      </PageSection>
    </>
  );
}

function PlayersPage() {
  const { data, loading } = useFetch('/players');
  const { t } = useTranslation();
  const [filter, setFilter] = useState('all');
  const players = asList(data).filter((p) => p.active !== false && p.status !== 'inactive');
  const sorted = [...players].sort((a, b) => positionRank(a) - positionRank(b) || (a.number ?? 99) - (b.number ?? 99));
  const positions = [...new Set(sorted.map((p) => p.position || 'Other'))];
  const visible = filter === 'all' ? positions : positions.filter((p) => p === filter);

  return (
    <>
      <PageHeader title={t('First team squad')} description={t('Meet the players representing the club.')} crumbs={[{ label: t('Home'), to: '/' }, { label: t('Squad') }]} />
      <PageSection>
        {loading ? <CardSkeletons count={8} tall /> : !players.length ? (
          <EmptyMessage Icon={Users} title={t('No published players yet')} message={t('Player profiles will appear here when published by the club.')} />
        ) : (
          <>
            <div className="mb-8 flex flex-wrap gap-2" role="group" aria-label={t('Filter by position')}>
              {['all', ...positions].map((p) => (
                <button key={p} type="button" aria-pressed={filter === p} onClick={() => setFilter(p)} className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition ${FOCUS} ${filter === p ? 'border-lime-400 bg-lime-400 text-zinc-950' : `${T.borderStrong} ${T.body} hover:border-lime-500`}`}>
                  {p === 'all' ? t('All players') : p}
                </button>
              ))}
            </div>
            <div className="space-y-12">
              {visible.map((pos) => (
                <section key={pos} aria-labelledby={`pos-${pos}`}>
                  <div className="mb-5 flex items-center gap-4">
                    <h2 id={`pos-${pos}`} className={`text-3xl font-bold uppercase ${T.heading}`} style={DISPLAY}>{pos}</h2>
                    <span className={`h-px flex-1 border-t ${T.border}`} aria-hidden="true" />
                  </div>
                  <div className="grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
                    {sorted.filter((p) => (p.position || 'Other') === pos).map((p) => <PlayerCard key={p.id || p.slug} player={p} />)}
                  </div>
                </section>
              ))}
            </div>
          </>
        )}
      </PageSection>
    </>
  );
}

function FixtureRow({ item }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { lineups } = useLineups(item.id);
  const d = item.kickoff ? new Date(item.kickoff) : null;
  const valid = d && !Number.isNaN(d.getTime());
  const tz = item.timezone || CLUB_TZ;
  const now = useNow(valid);
  const kickMs = valid ? d.getTime() : 0;
  const countdown = valid && kickMs > now ? fmtCountdown((kickMs - now) / 1000) : '';
  const endLabel = item.endsAt ? fmtTimeTZ(item.endsAt, tz) : '';
  return (
    <article className={`${T.card} overflow-hidden`}>
      {item.posterUrl && (
        <div className="relative aspect-[16/9] bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
          <img src={resolveMediaURL(item.posterUrl)} alt={item.competition || t('Match poster')} loading="lazy" onError={handleMediaError} className="h-full w-full object-cover" />
        </div>
      )}
      <div className="grid gap-4 p-4 sm:grid-cols-[88px_1fr_auto] sm:items-center sm:p-5">
        <div className="flex items-center gap-3 sm:flex-col sm:gap-0 sm:rounded-lg sm:bg-lime-400 sm:py-3 sm:text-zinc-950">
          {valid ? (
            <>
              <span className="text-4xl font-bold leading-none sm:text-5xl" style={DISPLAY}>{d.getDate()}</span>
              <span className="text-sm font-bold uppercase">{d.toLocaleString(undefined, { month: 'short' })}</span>
            </>
          ) : <span className="text-sm font-bold">TBC</span>}
        </div>
        <div>
          <p className={`mb-2 text-sm font-semibold ${T.accent}`}>{item.competition || t('Upcoming fixture')}</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Team name={item.homeTeam} crest={item.homeCrestUrl} size="sm" inline />
            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${T.borderStrong} ${T.muted}`}>VS</span>
            <Team name={item.awayTeam} crest={item.awayCrestUrl} size="sm" inline />
          </div>
        </div>
        <div className={`space-y-1 text-sm ${T.muted} sm:text-right`}>
          {valid && <p className="inline-flex items-center gap-1.5 sm:justify-end"><Clock className="h-4 w-4" aria-hidden="true" />{fmtTimeTZ(item.kickoff, tz)}{endLabel ? ` – ${endLabel}` : ''}</p>}
          {countdown && <p className="inline-flex items-center gap-1.5 font-semibold text-lime-700 sm:justify-end dark:text-lime-300">{t('Kickoff in')} {countdown}</p>}
          {item.venue && <p className="flex items-center gap-1.5 sm:justify-end"><MapPin className="h-4 w-4" aria-hidden="true" />{item.venue}</p>}
        </div>
      </div>
      {lineups.length > 0 && (
        <>
          <button type="button" aria-expanded={open} aria-controls={`lineup-${item.id}`} onClick={() => setOpen((v) => !v)} className={`flex w-full items-center justify-center gap-2 border-t py-2.5 text-sm font-bold ${T.border} ${T.accent} hover:bg-zinc-50 dark:hover:bg-zinc-800 ${FOCUS}`}>
            {open ? t('Hide lineup') : t('Show lineup')}<ChevronDown className={`h-4 w-4 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
          {open && <LineupBoard fixture={item} lineups={lineups} id={`lineup-${item.id}`} />}
        </>
      )}
    </article>
  );
}

function FixturesPage() {
  const { data, loading } = useFetch('/fixtures?status=upcoming');
  const { t } = useTranslation();
  const groups = groupByMonth(sortByKickoff(asList(data), 'asc'));
  return (
    <>
      <PageHeader title={t('Fixtures')} description={t('Upcoming matches, kickoff times and venues.')} crumbs={[{ label: t('Home'), to: '/' }, { label: t('Matches') }, { label: t('Fixtures') }]} />
      <PageSection width="max-w-5xl">
        {loading ? <ListSkeletons count={4} /> : !Object.keys(groups).length ? (
          <EmptyMessage title={t('No fixtures published yet')} message={t('Official fixtures will appear here when confirmed.')} />
        ) : (
          <div className="space-y-10">
            {Object.entries(groups).map(([month, list]) => (
              <section key={month} aria-label={month}>
                <h2 className={`mb-4 text-2xl font-bold uppercase ${T.heading}`} style={DISPLAY}>{month}</h2>
                <div className="space-y-3">{list.map((f) => <FixtureRow key={f.id} item={f} />)}</div>
              </section>
            ))}
          </div>
        )}
      </PageSection>
    </>
  );
}

function ResultsPage() {
  const { data, loading } = useFetch('/fixtures?status=completed');
  const { t } = useTranslation();
  const [season, setSeason] = useState('all');
  const items = asList(data);
  const seasons = [...new Set(items.map((i) => (i.kickoff ? new Date(i.kickoff).getFullYear() : null)).filter(Boolean))].sort((a, b) => b - a);
  const filtered = season === 'all' ? items : items.filter((i) => i.kickoff && new Date(i.kickoff).getFullYear() === Number(season));
  const groups = groupByMonth(sortByKickoff(filtered, 'desc'));

  return (
    <>
      <PageHeader title={t('Results')} description={t('Final scores from every completed match.')} crumbs={[{ label: t('Home'), to: '/' }, { label: t('Matches') }, { label: t('Results') }]} />
      <PageSection width="max-w-5xl">
        {seasons.length > 0 && (
          <div className="mb-8 flex items-center gap-3">
            <label htmlFor="season" className={`text-sm font-semibold ${T.body}`}>{t('Season')}</label>
            <select id="season" value={season} onChange={(e) => setSeason(e.target.value)} className={`${T.input} !w-auto`}>
              <option value="all">{t('All seasons')}</option>
              {seasons.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        )}
        {loading ? <ListSkeletons count={4} /> : !Object.keys(groups).length ? (
          <EmptyMessage Icon={Trophy} title={t('No results published yet')} message={t('Verified match results will appear here after publication.')} />
        ) : (
          <div className="space-y-10">
            {Object.entries(groups).map(([month, list]) => (
              <section key={month} aria-label={month}>
                <div className="mb-4 flex items-center gap-4">
                  <h2 className={`text-2xl font-bold uppercase ${T.heading}`} style={DISPLAY}>{month}</h2>
                  <span className={`h-px flex-1 border-t ${T.border}`} aria-hidden="true" />
                  <span className="rounded-full bg-lime-400/20 px-2.5 py-0.5 text-sm font-semibold text-lime-800 dark:text-lime-300">{list.length} {list.length === 1 ? t('match') : t('matches')}</span>
                </div>
                <div className="space-y-3">{list.map((r) => <ResultCard key={r.id} item={r} />)}</div>
              </section>
            ))}
          </div>
        )}
      </PageSection>
    </>
  );
}

/* =====================================================================
   CLUB HISTORY
   ===================================================================== */
function ClubHistory() {
  const { data, loading } = useFetch('/history');
  const { t } = useTranslation();
  const items = asList(data);
  return (
    <>
      <PageHeader title={t('Club history')} description={t('The people, moments and milestones that shaped the club.')} crumbs={[{ label: t('Home'), to: '/' }, { label: t('Club'), to: '/club' }, { label: t('History') }]} />
      <PageSection width="max-w-6xl">
        {loading ? <ListSkeletons count={2} /> : items.length ? (
          <ol className="space-y-8">
            {items.map((item, i) => (
              <li key={item.id}>
                <article className={`${T.card} grid overflow-hidden lg:grid-cols-2`}>
                  <div className={`aspect-[4/3] bg-zinc-200 dark:bg-zinc-800 ${i % 2 === 1 ? 'lg:order-2' : ''}`}>
                    {item.imageUrl ? <img src={resolveMediaURL(item.imageUrl)} alt="" loading="lazy" onError={handleMediaError} className="h-full w-full object-cover" />
                      : <div className="flex h-full w-full items-center justify-center"><Crest size="lg" /></div>}
                  </div>
                  <div className="flex flex-col justify-center p-6 sm:p-10">
                    <h2 className={`text-3xl font-bold uppercase leading-tight sm:text-4xl ${T.heading}`} style={DISPLAY}>{item.title}</h2>
                    <p className={`mt-4 whitespace-pre-line leading-relaxed ${T.body}`}>{item.body}</p>
                  </div>
                </article>
              </li>
            ))}
          </ol>
        ) : <EmptyMessage Icon={History} title={t('Club history is being prepared')} message={t('Approved history and archival photographs will be published here by the club.')} />}
      </PageSection>
    </>
  );
}

/* =====================================================================
   DETAIL PAGES
   ===================================================================== */
function PublicDetail({ kind }) {
  const { slug } = useParams();
  const { t } = useTranslation();
  const { data: item, loading } = useFetch(`/${kind}/${encodeURIComponent(slug)}`);
  const isPlayer = kind === 'players';
  const section = isPlayer ? { label: t('Squad'), to: '/players' } : { label: t('News'), to: '/news' };

  if (loading) {
    return (
      <>
        <PageHeader title={t('Loading')} crumbs={[{ label: t('Home'), to: '/' }, section]} />
        <PageSection width="max-w-4xl"><ListSkeletons count={3} /></PageSection>
      </>
    );
  }
  if (!item || Array.isArray(item)) return <NotFound title={t('Content not available')} message={t('This page has not been published by the club.')} />;

  const title = item.headline || item.name;
  const image = item.imageUrl || item.photoUrl;
  const facts = [
    [t('Position'), item.position], [t('Nationality'), item.nationality], [t('Height'), item.height],
    [t('Weight'), item.weight], [t('Preferred foot'), item.preferredFoot], [t('Age'), item.age],
  ].filter(([, v]) => v);

  if (isPlayer) {
    return (
      <>
        <PageHeader compact title={title} description={item.position} crumbs={[{ label: 'Home', to: '/' }, section, { label: title }]} />
        <PageSection width="max-w-5xl">
          <div className="grid gap-8 md:grid-cols-[320px_1fr]">
            <div className={`${T.card} overflow-hidden self-start`}>
              <div className="relative aspect-[3/4] bg-zinc-200 dark:bg-zinc-800">
                {image ? <img src={resolveMediaURL(image)} alt={title} onError={handleMediaError} className="h-full w-full object-cover object-top" />
                  : <div className="flex h-full w-full items-center justify-center text-7xl font-bold text-zinc-400 dark:text-zinc-600" style={DISPLAY} aria-hidden="true">{initials(title)}</div>}
                <span className="absolute left-3 top-3 flex h-12 min-w-[3rem] items-center justify-center rounded-lg bg-lime-400 px-2 text-2xl font-bold text-zinc-950" style={DISPLAY}>{item.number ?? '—'}</span>
              </div>
            </div>
            <div>
              {facts.length > 0 && (
                <dl className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {facts.map(([k, v]) => (
                    <div key={k} className={`${T.cardAlt} p-4`}>
                      <dt className={`text-xs font-medium ${T.muted}`}>{k}</dt>
                      <dd className={`mt-1 font-bold ${T.heading}`}>{v}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {(item.biography || item.content) ? <div className={`whitespace-pre-line text-lg leading-8 ${T.body}`}>{item.biography || item.content}</div>
                : <EmptyMessage Icon={Users} title={t('Biography coming soon')} message={t('The club has not published a biography for this player yet.')} />}
              <Link to="/players" className={`${T.btnOutline} mt-10`}>{t('Back to squad')}</Link>
            </div>
          </div>
        </PageSection>
      </>
    );
  }

  return (
    <>
      <PageHeader compact title={title} crumbs={[{ label: 'Home', to: '/' }, section, { label: title }]} />
      <PageSection width="max-w-3xl">
        <article>
          <div className="mb-6 flex flex-wrap items-center gap-3 text-sm">
            <span className="rounded-full bg-lime-400/20 px-3 py-1 font-semibold text-lime-800 dark:text-lime-300">{item.category || t('Club news')}</span>
            {item.publishedAt && <span className={`inline-flex items-center gap-1.5 ${T.muted}`}><Clock className="h-4 w-4" aria-hidden="true" />{fmtDate(item.publishedAt, { day: 'numeric', month: 'long', year: 'numeric' })}</span>}
          </div>
          {image && <div className="mb-8 aspect-[16/9] overflow-hidden rounded-2xl bg-zinc-200 dark:bg-zinc-800"><img src={resolveMediaURL(image)} alt={title} onError={handleMediaError} className="h-full w-full object-cover" /></div>}
          {item.summary && <p className={`mb-6 text-xl font-medium leading-relaxed ${T.heading}`}>{item.summary}</p>}
          <div className={`whitespace-pre-line text-lg leading-8 ${T.body}`}>{item.content || ''}</div>
          <Link to="/news" className={`${T.btnOutline} mt-10`}>{t('Back to news')}</Link>
        </article>
      </PageSection>
    </>
  );
}

/* =====================================================================
   ADMIN
   ===================================================================== */
function AdminLogin({ theme, toggle }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const { token, setToken } = useSiteStore();
  const { t } = useTranslation();
  const navigate = useNavigate();

  // An already-authenticated admin should go straight to the dashboard instead
  // of being shown the login form again (this is what made a valid session look
  // like it had been signed out when returning from the public site).
  useEffect(() => {
    if (token) navigate('/admin/dashboard', { replace: true });
  }, [token, navigate]);

  async function signIn(event) {
    event.preventDefault();
    setMessage(''); setBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      const { data } = await api.post('/auth/login', { email: form.get('email'), password: form.get('password') });
      setAuthToken(data.token); setToken(data.token);
      navigate('/admin/dashboard');
    } catch (error) {
      setMessage(error.response?.data?.error || t('Could not connect to the club API. Please try again.'));
    } finally { setBusy(false); }
  }

  return (
    <main className={`flex min-h-screen items-center justify-center px-4 py-10 ${T.alt} ${T.page.split(' ')[1]}`}>
      <div className={`w-full max-w-md overflow-hidden rounded-2xl border bg-white shadow-md dark:bg-zinc-900 ${T.border}`}>
        <div className="h-1.5 bg-lime-400" />
        <div className="p-8">
          <div className="mb-8 flex items-center justify-between gap-2">
            <Link to="/" className={`flex items-center gap-3 rounded-lg ${FOCUS}`}>
              <Crest size="sm" />
              <span className="flex flex-col leading-none">
                <b className={`text-xl font-bold uppercase ${T.heading}`} style={DISPLAY}>Gaashaan</b>
                <span className={`text-xs ${T.muted}`}>{t('Club admin')}</span>
              </span>
            </Link>
            <div className="flex items-center gap-2">
              <LanguageSwitcher />
              <ThemeToggle theme={theme} toggle={toggle} />
            </div>
          </div>

          <h1 className={`text-4xl font-bold uppercase leading-none ${T.heading}`} style={DISPLAY}>{t('Admin sign in')}</h1>
          <p className={`mt-2 text-sm ${T.muted}`}>{t('Use your club administrator account to manage the website.')}</p>

          <form onSubmit={signIn} className="mt-6 space-y-4">
            <div>
              <label htmlFor="email" className={`mb-1.5 block text-sm font-semibold ${T.body}`}>{t('Email')}</label>
              <input id="email" name="email" type="email" autoComplete="username" required placeholder="admin@yourclub.org" className={T.input} />
            </div>
            <div>
              <label htmlFor="password" className={`mb-1.5 block text-sm font-semibold ${T.body}`}>{t('Password')}</label>
              <input id="password" name="password" type="password" autoComplete="current-password" required placeholder={t('Enter your password')} className={T.input} />
            </div>
            <button type="submit" disabled={busy} className={`${T.btnPrimary} w-full`}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {busy ? t('Signing in…') : t('Sign in')}
            </button>
            {message && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">{message}</p>}
          </form>

          <p className={`mt-6 flex items-center gap-2 text-sm ${T.muted}`}><Shield className="h-4 w-4" aria-hidden="true" />{t('Admin access is protected by the club API.')}</p>
        </div>
      </div>
    </main>
  );
}

const adminModules = [
  { name: 'Club settings', Icon: Settings },
  { name: 'Players', Icon: Users },
  { name: 'Teams', Icon: Shirt },
  { name: 'Manage Fixtures', Icon: CalendarDays },
  { name: 'Manage Results', Icon: Trophy },
  { name: 'News', Icon: Newspaper },
  { name: 'Club history', Icon: History },
  { name: 'Sponsors', Icon: Star },
  { name: 'Award Winners', Icon: Award },
  { name: 'Club Achievements', Icon: Trophy },
  { name: 'Honors to classify', Icon: Shield },
  { name: 'Media library', Icon: ImageIcon },
  { name: 'Transfers', Icon: Repeat },
  { name: 'Contact Messages', Icon: Mail },
];
const editableModules = { Players: 'players', 'Manage Fixtures': 'fixtures', 'Manage Results': 'results', News: 'news', Transfers: 'transfers', 'Club history': 'history', Sponsors: 'sponsors', 'Award Winners': 'honors', 'Club Achievements': 'honors', 'Honors to classify': 'honors' };
const honorAdminRecordTypes = {
  'Award Winners': 'award_winner',
  'Club Achievements': 'club_achievement',
  'Honors to classify': 'unclassified',
};

function AdminDashboard({ theme, toggle }) {
  const { token, setToken } = useSiteStore();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [activeModule, setActiveModule] = useState('Players');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const playersQ = useFetch('/players');
  const fixturesQ = useFetch('/fixtures?status=upcoming');
  const newsQ = useFetch('/news');

  useEffect(() => {
    if (!token) navigate('/admin/login', { replace: true });
    else setAuthToken(token);
  }, [token, navigate]);

  useEffect(() => {
    let active = true;
    async function refreshUnread() {
      if (!token) return;
      try {
        const { data } = await api.get('/admin/contact-messages/unread-count');
        if (active) setUnreadCount(typeof data?.data === 'number' ? data.data : 0);
      } catch { /* ignore */ }
    }
    refreshUnread();
    const interval = window.setInterval(refreshUnread, 60000);
    return () => { active = false; window.clearInterval(interval); };
  }, [token]);

  if (!token) return null;
  // Await the server-side revocation before clearing the local token, otherwise
  // the request interceptor would run after the token is gone and send the
  // logout unauthenticated (requireAdmin would reject it and the refresh cookie
  // would never be cleared).
  const signOut = async () => {
    try { await api.post('/admin/auth/logout'); } catch { /* best-effort revocation */ }
    setAuthToken(''); setToken('');
    navigate('/admin/login');
  };

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && drawerOpen) setDrawerOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const closeDrawer = () => setDrawerOpen(false);
  const openModule = (name) => { setActiveModule(name); setDrawerOpen(false); };
  const count = (q) => (q.loading ? '…' : asList(q.data).length);
  const stats = [
    { Icon: Users, label: t('Published players'), value: count(playersQ) },
    { Icon: CalendarDays, label: t('Upcoming fixtures'), value: count(fixturesQ) },
    { Icon: Newspaper, label: t('Published news'), value: count(newsQ) },
  ];

  return (
    <div className={`min-h-screen ${T.alt} ${T.page.split(' ')[1]}`}>
      <header className={`sticky top-0 z-30 border-b bg-white dark:bg-zinc-950 ${T.border}`}>
      <div className="mx-auto flex h-16 w-full max-w-[1152px] sm:max-w-[1280px] lg:max-w-[1440px] xl:max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link to="/" className={`flex items-center gap-3 rounded-lg ${FOCUS}`}>
            <Crest size="sm" />
            <span className="flex flex-col leading-none">
              <b className={`text-xl font-bold uppercase ${T.heading}`} style={DISPLAY}>Gaashaan</b>
              <span className={`text-xs ${T.muted}`}>{t('Club admin')}</span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
          <button type="button" onClick={() => setDrawerOpen(true)} className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition hover:bg-zinc-100 dark:hover:bg-zinc-800 md:hidden ${T.borderStrong} ${T.body} ${FOCUS}`} aria-label={drawerOpen ? t('Close menu') : t('Open menu')} aria-expanded={drawerOpen}>
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <LanguageSwitcher variant="admin" className="inline-flex" />
          <ThemeToggle theme={theme} toggle={toggle} />
          <Link to="/" className={`${T.btnOutline} !py-2 sm:hidden`}>{t('View public site')} <ArrowUpRight className="h-4 w-4" aria-hidden="true" /></Link>
          <Link to="/" className={`${T.btnOutline} hidden !py-2 sm:inline-flex`}>{t('View public site')} <ArrowUpRight className="h-4 w-4" aria-hidden="true" /></Link>
          <button type="button" onClick={signOut} className={`inline-flex items-center gap-1.5 rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40 md:hidden ${FOCUS}`}>
            <LogOut className="h-4 w-4" aria-hidden="true" />{t('Sign out')}
          </button>
          <button type="button" onClick={signOut} className={`inline-flex items-center gap-1.5 rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40 hidden md:inline-flex ${FOCUS}`}>
            <LogOut className="h-4 w-4" aria-hidden="true" />{t('Sign out')}
          </button>
        </div>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[240px_1fr] lg:px-8">
        {drawerOpen && (
          <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden" onClick={closeDrawer} aria-hidden="true" />
        )}
        <nav aria-label={t('Admin modules')} className={`${T.card} h-fit p-2 lg:sticky lg:top-20 ${drawerOpen ? 'fixed inset-y-0 left-0 z-50 w-full max-w-xs lg:static lg:max-w-none lg:relative lg:z-auto lg:shadow-none' : 'hidden lg:block'}`}>
          <div className="flex items-center justify-between gap-1 mb-3 lg:hidden">
            <h3 className={`text-base font-bold uppercase ${T.heading}`} style={DISPLAY}>{t('Admin modules')}</h3>
            <button type="button" onClick={closeDrawer} className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white ${FOCUS}" aria-label={t('Close menu')}>
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <ul className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
            {adminModules.map(({ name, Icon }) => {
                const isContactMessages = name === 'Contact Messages';
                const badge = isContactMessages && unreadCount > 0 ? (
                  <span className="inline-flex items-center justify-center h-6 w-6 shrink-0 rounded-full bg-lime-400 text-zinc-950 text-[10px] font-bold">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                ) : null;
                return (
                  <li key={name} className="shrink-0">
                    <button
                      type="button"
                      aria-current={activeModule === name ? 'page' : undefined}
                      onClick={() => openModule(name)}
                      className={`flex w-full items-center gap-2.5 whitespace-normal rounded-lg px-3 py-2.5 text-left text-sm font-semibold transition ${FOCUS} ${activeModule === name ? 'bg-lime-400 text-zinc-950' : `${T.body} hover:bg-zinc-100 dark:hover:bg-zinc-800`}`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="min-w-0 break-words">{t(name)}</span>{badge}
                    </button>
                  </li>
                );
              })}
          </ul>
        </nav>

        <div className="min-w-0 space-y-6">
          <div className={`${T.card} p-6`}>
            <h1 className={`text-4xl font-bold uppercase leading-none ${T.heading}`} style={DISPLAY}>{t('Dashboard')}</h1>
            <p className={`mt-2 text-sm ${T.muted}`}>{t("Manage the club's public website and keep information up to date.")}</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {stats.map(({ Icon, label, value }) => (
              <div key={label} className={`${T.card} flex items-center gap-4 p-5`}>
                <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-lime-400 text-zinc-950"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                <div>
                  <b className={`block text-3xl font-bold tabular-nums leading-none ${T.heading}`} style={DISPLAY}>{value}</b>
                  <span className={`text-sm ${T.muted}`}>{label}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="min-w-0">
            {activeModule === 'Club settings' ? <ClubSettingsManager />
              : activeModule === 'Media library' ? <MediaLibrary />
                : activeModule === 'Contact Messages' ? <ContactMessagesManager unreadCount={unreadCount} />
                  : editableModules[activeModule] ? <AdminManager key={activeModule} entity={editableModules[activeModule]} recordType={honorAdminRecordTypes[activeModule]} />
                    : (
                    <div className={`${T.card} p-10 text-center`}>
                      <h2 className={`text-3xl font-bold uppercase ${T.heading}`} style={DISPLAY}>{t(activeModule)}</h2>
                      <p className={`mt-2 text-sm ${T.muted}`}>{t('This module is not available yet.')}</p>
                    </div>
                  )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* =====================================================================
   ROOT
   ===================================================================== */
function ConnectionBanner() {
  const { t } = useTranslation();
  const [state, setState] = useState({ status: 'checking' });
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    let active = true;
    setState({ status: 'checking' });
    // Cold Vercel starts (plus Neon resume) can exceed a few seconds, so allow a
    // longer timeout and retry once on a transient network/timeout before
    // declaring the API unreachable.
    const attempt = (n) =>
      api.get('/health', { timeout: 20000 })
        .then(({ data }) => { if (active) setState({ status: data?.database === 'up' ? 'ok' : 'db' }); })
        .catch((e) => {
          if (!active) return;
          // Database-down ONLY when the API explicitly answers 503 with database:"down".
          const isDbDown = e.response?.status === 503 && e.response?.data?.database === 'down';
          if (isDbDown) { setState({ status: 'db' }); return; }
          // Network/timeout/unrelated 5xx: retry once before showing the warning.
          if (n < 1) { attempt(n + 1); return; }
          setState({ status: 'network' });
        });
    attempt(0);
    return () => { active = false; };
  }, [nonce]);
  if (state.status === 'ok' || state.status === 'checking') return null;
  const message = state.status === 'network'
    ? t('Cannot reach the club API. Check your connection, or the backend service may be offline.')
    : t('The club API is reachable but the database is unavailable. Please try again shortly.');
  return (
    <div role="alert" className="border-b border-amber-300 bg-amber-50 px-4 py-3 text-center text-sm font-medium text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-200">
      {message}{' '}
      <button type="button" onClick={() => setNonce((n) => n + 1)} className="ml-1 rounded font-bold underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">{t('Retry')}</button>
    </div>
  );
}

export default function App() {
  const setClubSettings = useSiteStore((s) => s.setClubSettings);
  const { theme, toggle } = useTheme();
  useFonts();

  useEffect(() => {
    let active = true;
    getPublicContent('/club-settings').then(({ data }) => { if (active) setClubSettings(data); }).catch(() => {});
    return () => { active = false; };
  }, [setClubSettings]);

  return (
    <>
      <ConnectionBanner />
      <Routes>
        <Route element={<PublicLayout theme={theme} toggle={toggle} />}>
        <Route path="/" element={<Home />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/news" element={<NewsPage />} />
        <Route path="/honors" element={<HonorsPage />} />
        <Route path="/players" element={<PlayersPage />} />
        <Route path="/fixtures" element={<FixturesPage />} />
        <Route path="/results" element={<ResultsPage />} />
        <Route path="/club" element={<ClubHistory />} />
        <Route path="/news/:slug" element={<PublicDetail kind="news" />} />
        <Route path="/players/:slug" element={<PublicDetail kind="players" />} />
        <Route path="*" element={<NotFound />} />
      </Route>
      <Route path="/admin/login" element={<AdminLogin theme={theme} toggle={toggle} />} />
      <Route path="/admin/dashboard" element={<AdminDashboard theme={theme} toggle={toggle} />} />
      </Routes>
    </>
  );
}