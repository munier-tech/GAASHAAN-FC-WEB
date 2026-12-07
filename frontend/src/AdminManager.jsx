import { useEffect, useState } from 'react';
import { Plus, Save, Trash2, X, Inbox, Loader2, Pencil, AlertTriangle, ImagePlus, Sparkles } from 'lucide-react';
import api, { handleMediaError, resolveMediaURL } from './api';
import { useTranslation } from './i18n';
import MediaLibrary from './MediaLibrary';
import LineupEditor from './LineupEditor';

const CLUB_TZ = 'Africa/Mogadishu';
const TIMEZONES = [CLUB_TZ, 'Africa/Nairobi', 'Africa/Djibouti', 'Africa/Addis_Ababa', 'UTC'];

const collections = {
  players: {
    title: 'Players', endpoint: '/admin/players', columns: ['name', 'position', 'number', 'published'],
    fields: [
      ['name', 'Full name', 'text', true], ['slug', 'URL slug', 'text'], ['position', 'Position', 'select', true, ['Goalkeeper', 'Defender', 'Midfielder', 'Forward']],
      ['number', 'Shirt number', 'number'], ['nationality', 'Nationality', 'text'], ['photoUrl', 'Player photo', 'media'], ['biography', 'Biography', 'textarea'],
      ['featured', 'Featured player', 'checkbox'], ['published', 'Published', 'checkbox'],
    ],
  },
  results: {
    title: 'Results', endpoint: '/admin/fixtures?status=completed', columns: ['homeTeam', 'awayTeam', 'homeScore', 'awayScore', 'kickoff', 'endsAt', 'status'],
    fields: [
      ['homeTeam', 'Home team', 'text', true], ['homeCrestUrl', 'Home crest', 'media'], ['awayTeam', 'Away team', 'text', true], ['awayCrestUrl', 'Away crest', 'media'],
      ['kickoff', 'Match date & kickoff time', 'datetime-local', true], ['endsAt', 'Match end date & time', 'datetime-local'],
      ['timezone', 'Time zone', 'select', false, TIMEZONES], ['venue', 'Venue', 'text'], ['competition', 'Competition', 'text'], ['posterUrl', 'Match poster', 'media'], ['status', 'Status', 'select', true, ['completed']],
      ['homeScore', 'Home score', 'number', true], ['awayScore', 'Away score', 'number', true], ['published', 'Published', 'checkbox'],
    ],
  },
  fixtures: {
    title: 'Fixtures', endpoint: '/admin/fixtures?completed=false', columns: ['homeTeam', 'awayTeam', 'kickoff', 'endsAt', 'status'],
    fields: [
      ['homeTeam', 'Home team', 'text', true], ['homeCrestUrl', 'Home crest', 'media'], ['awayTeam', 'Away team', 'text', true], ['awayCrestUrl', 'Away crest', 'media'],
      ['kickoff', 'Match date & kickoff time', 'datetime-local', true], ['endsAt', 'Match end date & time', 'datetime-local'],
      ['timezone', 'Time zone', 'select', false, TIMEZONES], ['posterUrl', 'Match poster', 'media'], ['venue', 'Venue', 'text'], ['competition', 'Competition', 'text'],
      ['status', 'Status', 'select', true, ['upcoming', 'live', 'completed', 'postponed', 'cancelled']],
      ['homeScore', 'Home score', 'number'], ['awayScore', 'Away score', 'number'], ['report', 'Match report', 'textarea'], ['published', 'Published', 'checkbox'],
    ],
  },
  news: {
    title: 'News', endpoint: '/admin/news', columns: ['headline', 'category', 'status', 'publishedAt'],
    fields: [
      ['headline', 'Headline', 'text', true], ['slug', 'URL slug', 'text'], ['category', 'Category', 'text'], ['imageUrl', 'Featured image', 'media'],
      ['summary', 'Summary', 'textarea'], ['content', 'Article content', 'textarea'], ['source', 'Source', 'text'], ['sourceUrl', 'Source URL', 'url'],
      ['status', 'Publication status', 'select', true, ['draft', 'pending', 'published', 'rejected']], ['featured', 'Featured', 'checkbox'],
    ],
  },
  transfers: {
    title: 'Transfers', endpoint: '/admin/transfers', columns: ['playerName', 'kind', 'transferDate', 'publicApproved'],
    fields: [
      ['playerName', 'Player name', 'text', true], ['previousClub', 'Previous club', 'text'], ['newClub', 'New club', 'text'],
      ['kind', 'Transfer type', 'select', true, ['incoming', 'outgoing', 'loan', 'extension']], ['transferDate', 'Transfer date', 'date'],
      ['photoUrl', 'Player photo', 'media'], ['description', 'Public announcement', 'textarea'], ['publicApproved', 'Approved for publication', 'checkbox'],
    ],
  },
  history: {
    title: 'Club history', endpoint: '/admin/history', columns: ['title', 'displayOrder', 'published'],
    fields: [
      ['title', 'Section title', 'text', true], ['imageUrl', 'Main image', 'media'], ['body', 'History text', 'textarea'],
      ['displayOrder', 'Display order', 'number'], ['published', 'Published', 'checkbox'],
    ],
  },
  sponsors: {
    title: 'Sponsors', endpoint: '/admin/sponsors', columns: ['name', 'websiteUrl', 'displayOrder', 'active'],
    fields: [
      ['name', 'Sponsor name', 'text', true], ['logoUrl', 'Sponsor logo', 'media'], ['websiteUrl', 'Website URL', 'url'],
      ['description', 'Description', 'textarea'], ['displayOrder', 'Display order', 'number'], ['active', 'Active (show on site)', 'checkbox'],
    ],
  },
  honors: {
    title: 'Honors & Awards', endpoint: '/admin/honors', columns: ['recordType', 'title', 'category', 'year', 'winnerName', 'published'],
    fields: [
      ['recordType', 'Record type', 'select', true, ['award_winner', 'club_achievement', 'unclassified']],
      ['title', 'Title', 'text', true], ['description', 'Description', 'textarea'],
      ['category', 'Category', 'select', true, ['Trophy', 'Championship', 'Individual Award', 'Certificate', 'Recognition', 'Other']],
      ['winnerName', 'Winner / recipient', 'text'], ['winnerType', 'Winner type', 'select', false, ['Team', 'Player', 'Coach', 'Staff', 'Other']],
      ['playerId', 'Linked player ID (optional)', 'number'], ['competition', 'Competition', 'text'],
      ['year', 'Year', 'number'], ['awardDate', 'Award date', 'date'],
      ['imageUrl', 'Trophy / award image', 'media'], ['certificateImageUrl', 'Certificate image', 'media'],
      ['certificateTitle', 'Certificate title', 'text'], ['certificateDescription', 'Certificate description', 'textarea'],
      ['issuingOrganization', 'Issuing organization', 'text'], ['displayOrder', 'Display order', 'number'],
      ['published', 'Published', 'checkbox'],
    ],
  },
};

const HONOR_TYPE_LABELS = {
  award_winner: 'Award Winner',
  club_achievement: 'Club Achievement',
  unclassified: 'Needs classification',
};

function blankRecord(collection, recordType) {
  return Object.fromEntries(collection.fields.map(([name, , type]) => [
    name,
    name === 'recordType' ? (recordType || 'unclassified') : type === 'checkbox' ? false : '',
  ]));
}

// withID appends a record id to an endpoint that may already carry a query
// string (e.g. "/admin/fixtures?completed=false"). The id must go on the path,
// before the "?" — appending it after the query yields an invalid URL (404).
function withID(endpoint, id) {
  const q = endpoint.indexOf('?');
  return q === -1 ? `${endpoint}/${id}` : `${endpoint.slice(0, q)}/${id}${endpoint.slice(q)}`;
}

function displayValue(value, t) {
  if (typeof value === 'boolean') return value ? t('Yes') : t('No');
  if (value == null || value === '') return t('—');
  if (typeof value === 'string' && value.includes('T')) return new Date(value).toLocaleString();
  return String(value);
}

// tzOffsetMs returns the offset (zone - UTC) in milliseconds at a given instant.
function tzOffsetMs(date, tz) {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hour12: false,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  const p = dtf.formatToParts(date).reduce((a, x) => (a[x.type] = x.value, a), {});
  const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return asUTC - date.getTime();
}

// toZonedInput renders a stored UTC ISO timestamp as "YYYY-MM-DDTHH:mm" wall time
// in the given IANA zone, for a datetime-local input.
function toZonedInput(iso, tz) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const dtf = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz || CLUB_TZ, hour12: false,
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  });
  const p = dtf.formatToParts(d).reduce((a, x) => (a[x.type] = x.value, a), {});
  const hh = p.hour === '24' ? '00' : p.hour;
  return `${p.year}-${p.month}-${p.day}T${hh}:${p.minute}`;
}

// fromZonedInput interprets a datetime-local wall time in the given IANA zone and
// returns the corresponding UTC ISO string.
function fromZonedInput(local, tz) {
  if (!local) return null;
  const [datePart, timePart = '00:00'] = local.split('T');
  const [y, mo, d] = datePart.split('-').map(Number);
  const [h, mi] = timePart.split(':').map(Number);
  const base = Date.UTC(y, mo - 1, d, h, mi, 0);
  let utc = base;
  for (let i = 0; i < 3; i += 1) utc = base - tzOffsetMs(new Date(utc), tz || CLUB_TZ);
  return new Date(utc).toISOString();
}

/* ── design tokens (shared look with App.jsx; theme follows the site's `dark` class) ── */
const DISPLAY = { fontFamily: "'Barlow Condensed', 'Oswald', 'Arial Narrow', Impact, sans-serif" };
const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-zinc-900';

const panelCls = 'rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900';
const inputCls =
  'w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 outline-none transition hover:border-zinc-400 focus:border-lime-500 focus:ring-2 focus:ring-lime-400/30 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder-zinc-500 dark:hover:border-zinc-600 dark:focus:border-lime-400';
const labelCls = 'mb-1.5 block text-sm font-semibold text-zinc-700 dark:text-zinc-300 min-w-0 break-words';
const thCls = 'px-4 py-3 text-left text-sm font-semibold capitalize text-zinc-600 dark:text-zinc-400 min-w-0';
const tdCls = 'min-w-0 break-words overflow-wrap:anywhere px-4 py-3 text-sm text-zinc-800 dark:text-zinc-200';
const btnPrimary = `inline-flex items-center justify-center gap-2 rounded-lg bg-lime-400 px-4 py-2.5 text-sm font-bold text-zinc-950 transition hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-50 min-w-0 flex-wrap ${FOCUS}`;
const btnSecondary = `inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-semibold text-zinc-800 transition hover:border-lime-500 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800 min-w-0 flex-wrap ${FOCUS}`;
const btnAccent = `inline-flex items-center justify-center gap-1.5 rounded-lg border border-lime-500/60 bg-lime-400/15 px-3 py-1.5 text-sm font-semibold text-lime-800 transition hover:bg-lime-400/30 dark:text-lime-300 min-w-0 flex-wrap ${FOCUS}`;
const btnDanger = `inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-300 px-3 py-1.5 text-sm font-semibold text-red-700 transition hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40 min-w-0 flex-wrap ${FOCUS}`;

const PILL = {
  good: 'bg-lime-100 text-lime-800 dark:bg-lime-400/15 dark:text-lime-300',
  warn: 'bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300',
  bad: 'bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300',
  info: 'bg-sky-100 text-sky-800 dark:bg-sky-400/15 dark:text-sky-300',
};
const STATUS_TONE = {
  published: 'good', completed: 'good', incoming: 'good', live: 'good',
  upcoming: 'info', loan: 'info', extension: 'info',
  draft: 'warn', pending: 'warn', postponed: 'warn',
  rejected: 'bad', cancelled: 'bad', outgoing: 'bad',
};

function Pill({ tone, children }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${PILL[tone]}`}>{children}</span>;
}

function AiPanel({ title, description, children }) {
  return (
    <section className="mb-6 rounded-xl border border-lime-300 bg-lime-50 p-5 dark:border-lime-500/30 dark:bg-lime-950/20">
      <div className="mb-4 flex items-start gap-3">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-lime-400 text-zinc-950"><Sparkles className="h-4 w-4" aria-hidden="true" /></span>
        <div>
          <h2 className="text-2xl font-bold uppercase leading-none text-zinc-900 dark:text-lime-300" style={DISPLAY}>{title}</h2>
          <p className="mt-1.5 max-w-3xl text-sm leading-6 text-zinc-700 dark:text-zinc-300">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

export default function AdminManager({ entity, recordType = '' }) {
  const { t } = useTranslation();
  const baseCollection = collections[entity];
  const honorSectionTitle = HONOR_TYPE_LABELS[recordType];
  const collection = entity === 'honors' && honorSectionTitle
    ? { ...baseCollection, title: honorSectionTitle }
    : baseCollection;
  const humanize = (col) => col.replace(/[A-Z]/g, (letter) => ` ${letter}`).trim();
  const columnLabel = (col) => {
    const field = collection.fields.find(([name]) => name === col);
    return field ? t(field[1]) : t(humanize(col));
  };
  const collectionEndpoint = entity === 'honors' && recordType
    ? `${collection.endpoint}?recordType=${encodeURIComponent(recordType)}`
    : collection.endpoint;
  const [rows, setRows] = useState([]);
  const [record, setRecord] = useState(() => blankRecord(collection, recordType));
  const [editingId, setEditingId] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loadingRows, setLoadingRows] = useState(false);
  const [search, setSearch] = useState('');
  const [mediaField, setMediaField] = useState('');
  const [lineupFixture, setLineupFixture] = useState(null);
  const [lineupSide, setLineupSide] = useState('home');
  const [newswire, setNewswire] = useState({ sourceUrl: '', sourceText: '', language: 'English' });
  const [generatingDraft, setGeneratingDraft] = useState(false);
  const [newswireError, setNewswireError] = useState('');
  const [newswireNotice, setNewswireNotice] = useState('');
  const [fetching, setFetching] = useState(false);
  const [fetchData, setFetchData] = useState(null);
  const [fetchError, setFetchError] = useState('');
  const [fetchLang, setFetchLang] = useState('English');

  async function fetchLatestNews() {
    setFetching(true); setFetchError('');
    try {
      const { data } = await api.post('/news/ai-fetch', { language: fetchLang });
      setFetchData(data?.data || {});
    } catch (e) {
      setFetchError(e.response?.data?.error || t('Could not fetch the latest news automatically.'));
    } finally {
      setFetching(false);
    }
  }

  function reviewDraft(draft) {
    setRecord({ ...blankRecord(collection), ...draft, status: 'draft', featured: false });
    setEditingId(null);
    setFormOpen(true);
    setFetchError('');
  }

  async function saveDraftNow(draft) {
    setFetchError('');
    try {
      await api.post(collection.endpoint, { ...draft, status: 'draft', featured: false });
      await refresh();
      setFetchData((prev) => prev ? { ...prev, drafts: (prev.drafts || []).filter((d) => d !== draft) } : prev);
    } catch (e) {
      setFetchError(e.response?.data?.error || t('Could not save this draft.'));
    }
  }

  async function refresh() {
    setLoadingRows(true);
    try {
      const { data } = await api.get(collectionEndpoint);
      setRows(Array.isArray(data.data) ? data.data : []);
    } finally {
      setLoadingRows(false);
    }
  }

  async function fixtureAction(row, action) {
    setError('');
    try {
      await api.post(`/admin/fixtures/${row.id}/${action}`);
      await refresh();
    } catch (e) {
      setError(e.response?.data?.error || t('Could not perform this action.'));
    }
  }

  function openLineup(row, side) {
    setLineupSide(side);
    setLineupFixture(row);
  }

  useEffect(() => {
    setRows([]);
    setError('');
    refresh().catch(() => setError(t('Could not load records. Check the API connection and admin session.')));
  }, [entity, recordType]);

  useEffect(() => {
    setFormOpen(false);
    setEditingId(null);
    setRecord(blankRecord(collection, recordType));
  }, [entity, recordType]);

  useEffect(() => {
    if (!formOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setFormOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [formOpen]);

  function startNew() {
    setEditingId(null);
    setRecord(blankRecord(collection, recordType));
    setFormOpen(true);
    setError('');
  }

  function startEdit(row) {
    const next = { ...blankRecord(collection), ...row };
    const tz = next.timezone || CLUB_TZ;
    for (const [name, , type] of collection.fields) {
      if (name === 'kickoff' || name === 'endsAt') {
        next[name] = toZonedInput(next[name], tz);
      } else if (type === 'datetime-local' && next[name]) next[name] = new Date(next[name]).toISOString().slice(0, 16);
      else if (type === 'date' && next[name]) next[name] = new Date(next[name]).toISOString().slice(0, 10);
    }
    setRecord(next);
    setEditingId(row.id);
    setFormOpen(true);
    setError('');
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const payload = { ...record };
    if (entity === 'results' && !payload.status) payload.status = 'completed';
    const tz = payload.timezone || CLUB_TZ;
    const isFixtureEntity = entity === 'fixtures' || entity === 'results';
    for (const [name, , type] of collection.fields) {
      if (isFixtureEntity && (name === 'kickoff' || name === 'endsAt')) {
        payload[name] = payload[name] ? fromZonedInput(payload[name], tz) : null;
        continue;
      }
      if (type === 'number') payload[name] = payload[name] === '' || payload[name] == null ? null : Math.trunc(Number(payload[name]));
      if ((type === 'datetime-local' || type === 'date') && payload[name]) payload[name] = new Date(payload[name]).toISOString();
      if (type === 'datetime-local' && !payload[name]) payload[name] = null;
    }
    if (isFixtureEntity) {
      if (!payload.kickoff) { setError(t('Match date and kickoff time are required.')); setBusy(false); return; }
      if (!editingId && !payload.endsAt) { setError(t('Match end date and time are required for a new fixture.')); setBusy(false); return; }
      if (payload.endsAt && new Date(payload.endsAt) <= new Date(payload.kickoff)) {
        setError(t('Match end must be later than the kickoff time.')); setBusy(false); return;
      }
      if (!payload.timezone) payload.timezone = CLUB_TZ;
    }
    try {
      if (editingId) await api.patch(withID(collectionEndpoint, editingId), payload);
      else await api.post(collectionEndpoint, payload);
      await refresh();
      setFormOpen(false);
      setEditingId(null);
      setRecord(blankRecord(collection, recordType));
    } catch (e) {
      const detail = e.response?.data?.error;
      const status = e.response?.status;
      setError(detail || (status
        ? t('Could not save this record (HTTP {status}). Check the values and try again.', { status })
        : t('Could not save this record. Check your connection and try again.')));
    } finally {
      setBusy(false);
    }
  }

  async function generateNewsDraft(event) {
    event.preventDefault();
    setGeneratingDraft(true);
    setNewswireError('');
    setNewswireNotice('');
    try {
      const { data } = await api.post('/admin/news/ai-draft', newswire);
      setRecord({ ...blankRecord(collection), ...(data?.data || {}), status: 'draft', featured: false });
      setEditingId(null);
      setFormOpen(true);
      setNewswireNotice(t('Draft generated. Review every detail, then save it as a draft before publishing.'));
    } catch (e) {
      setNewswireError(e.response?.data?.error || t('Could not generate an article draft. Check the admin session and try again.'));
    } finally {
      setGeneratingDraft(false);
    }
  }

  async function remove(row) {
    if (!window.confirm(t('Delete {name}?', { name: row.headline || row.title || row.name || row.playerName || `${row.homeTeam} vs ${row.awayTeam}` }))) return;
    try {
      await api.delete(withID(collectionEndpoint, row.id));
      setRows((current) => current.filter((item) => item.id !== row.id));
    } catch (e) {
      setError(e.response?.data?.error || t('Could not delete this record.'));
    }
  }

  const visibleRows = search.trim()
    ? rows.filter((r) => Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(search.trim().toLowerCase())))
    : rows;
  const visibleFields = entity !== 'honors' ? collection.fields : collection.fields.filter(([name]) => {
    const type = record.recordType || recordType;
    const winnerFields = ['winnerName', 'winnerType', 'playerId'];
    return !winnerFields.includes(name) || type === 'award_winner' || type === 'unclassified';
  });

  return (
    <div className="admin-manager w-full text-zinc-900 dark:text-zinc-100">

      {/* ─── HEADER ─── */}
      <header className={`${panelCls} mb-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between`}>
        <div className="flex items-center gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-lime-400 text-zinc-950"><Inbox className="h-6 w-6" aria-hidden="true" /></span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-lime-700 dark:text-lime-400">{t('Content management')}</p>
            <h2 className="truncate text-4xl font-extrabold uppercase leading-none text-zinc-900 dark:text-white" style={DISPLAY}>{t(collection.title)}</h2>
          </div>
        </div>
        <button type="button" onClick={startNew} className={`${btnPrimary} self-start sm:self-auto`}>
          <Plus className="h-4 w-4" strokeWidth={3} aria-hidden="true" /> {t('Add new')}
        </button>
      </header>

      {entity === 'honors' && (
        <section className={`${panelCls} mb-6 p-5`}>
          <h3 className="text-xl font-bold uppercase text-zinc-900 dark:text-white" style={DISPLAY}>{t(collection.title)}</h3>
          <p className="mt-1 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
            {recordType === 'unclassified'
              ? t('Review these legacy records and choose Award Winner or Club Achievement only when the saved information supports that classification.')
              : t('Manage this record type independently. Published records appear in the matching section on the public Honors page.')}
          </p>
        </section>
      )}

      {entity === 'news' && (
        <AiPanel
          title={t('AI newswire · Automatic discovery')}
          description={t('Automatically searches public sources for Gaashaan Football Club news and prepares unpublished drafts. Every draft keeps its source link and must be reviewed before publishing.')}
        >
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className={labelCls} htmlFor="fetch-language">{t('Draft language')}</label>
              <select id="fetch-language" value={fetchLang} onChange={(e) => setFetchLang(e.target.value)} className={inputCls}>
                <option value="English">{t('English')}</option>
                <option value="Somali">{t('Somali')}</option>
              </select>
            </div>
            <button type="button" onClick={fetchLatestNews} disabled={fetching} className={btnPrimary}>
              {fetching ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Sparkles className="h-4 w-4" aria-hidden="true" />}
              {fetching ? t('Fetching latest news…') : t('Fetch latest Gaashaan news')}
            </button>
          </div>
          {fetchError && <p className="mt-3 text-sm font-medium text-red-700 dark:text-red-300" role="alert">{fetchError}</p>}
          {fetchData && (
            <div className="mt-4 space-y-3">
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {fetchData.sourcesFound ?? 0} {t('sources discovered')} · {fetchData.relevantResults ?? 0} {t('relevant')} · {fetchData.drafts?.length ?? 0} {t('drafts')}
                {fetchData.fetchedAt ? ` · ${t('last fetch')} ${new Date(fetchData.fetchedAt).toLocaleString()}` : ''}
              </p>
              {fetchData.notice && <p className="text-sm text-amber-800 dark:text-amber-300">{fetchData.notice}</p>}
              {(fetchData.drafts || []).map((draft, i) => (
                <article key={i} className={`${panelCls} p-4`}>
                  <h3 className="text-base font-bold text-zinc-900 dark:text-white">{draft.headline}</h3>
                  {draft.summary && <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{draft.summary}</p>}
                  {draft.sourceUrl && <a href={draft.sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block break-all text-sm text-lime-700 underline dark:text-lime-400">{t('Source')}: {draft.sourceUrl}</a>}
                  {draft.needsReview && <p className="mt-1 text-sm text-amber-800 dark:text-amber-300">{t('Needs review. Verify details before publishing.')}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={() => reviewDraft(draft)} className={btnSecondary}><Pencil className="h-3.5 w-3.5" aria-hidden="true" />{t('Review and edit')}</button>
                    <button type="button" onClick={() => saveDraftNow(draft)} className={btnAccent}><Save className="h-3.5 w-3.5" aria-hidden="true" />{t('Save draft')}</button>
                    <button type="button" onClick={() => setFetchData((prev) => prev ? { ...prev, drafts: (prev.drafts || []).filter((_, idx) => idx !== i) } : prev)} className={btnDanger}><X className="h-3.5 w-3.5" aria-hidden="true" />{t('Discard')}</button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </AiPanel>
      )}

      {entity === 'news' && (
        <AiPanel
          title={t('AI newswire · Facebook-assisted')}
          description={t('Search Facebook for “Gaashaan Football Club” or “Kooxda Kubada Ciidanka Booliska Gaashaan”. Paste a public post URL and the post text you can access. The AI does not log in to or scrape Facebook; it sends the pasted text to the configured OpenAI service and creates an unpublished draft.')}
        >
          <form onSubmit={generateNewsDraft} className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label className={labelCls} htmlFor="newswire-source-url">{t('Facebook post URL')}</label>
              <input id="newswire-source-url" type="url" required maxLength={2048} value={newswire.sourceUrl}
                onChange={(e) => setNewswire((current) => ({ ...current, sourceUrl: e.target.value }))}
                placeholder="https://www.facebook.com/…" className={inputCls} />
            </div>
            <div>
              <label className={labelCls} htmlFor="newswire-language">{t('Draft language')}</label>
              <select id="newswire-language" value={newswire.language}
                onChange={(e) => setNewswire((current) => ({ ...current, language: e.target.value }))}
                className={inputCls}>
                <option value="English">{t('English')}</option>
                <option value="Somali">{t('Somali')}</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className={labelCls} htmlFor="newswire-source-text">{t('Facebook post text')}</label>
              <textarea id="newswire-source-text" required maxLength={20000} rows={5} value={newswire.sourceText}
                onChange={(e) => setNewswire((current) => ({ ...current, sourceText: e.target.value }))}
                placeholder={t('Facebook post text')}
                className={`${inputCls} resize-y`} />
            </div>
            {newswireError && <p className="text-sm font-medium text-red-700 dark:text-red-300 md:col-span-2" role="alert">{newswireError}</p>}
            {newswireNotice && <p className="text-sm font-medium text-lime-800 dark:text-lime-300 md:col-span-2" role="status">{newswireNotice}</p>}
            <div className="flex flex-wrap items-center gap-3 md:col-span-2">
              <button type="submit" disabled={generatingDraft} className={btnPrimary}>
                {generatingDraft ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Sparkles className="h-4 w-4" aria-hidden="true" />}
                {generatingDraft ? t('Generating draft…') : t('Generate review draft')}
              </button>
              <span className="text-sm text-zinc-600 dark:text-zinc-400">{t('AI output is never published automatically.')}</span>
            </div>
          </form>
        </AiPanel>
      )}

      {/* ─── ERROR ─── */}
      {error && (
        <div role="alert" className="mb-5 flex items-start gap-3 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />
          <span className="min-w-0">{error}</span>
        </div>
      )}

      {/* ─── SEARCH ─── */}
      <div className="mb-4 flex items-center gap-3">
        <label htmlFor="admin-search" className="sr-only">{t('Search')} {t(collection.title)}</label>
        <input
          id="admin-search"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={`${t('Search')} ${t(collection.title)}…`}
          className={`${inputCls} max-w-sm`}
        />
        {visibleRows.length > 0 && (
          <span className="shrink-0 text-sm font-semibold text-zinc-600 dark:text-zinc-400">{visibleRows.length} {visibleRows.length === 1 ? t('record') : t('records')}</span>
        )}
      </div>

      {/* ─── TABLE ─── */}
      <div className={`${panelCls} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-zinc-200 dark:divide-zinc-800">
            <thead className="bg-zinc-50 dark:bg-zinc-950">
              <tr>
                {collection.columns.map((column) => (
                  <th key={column} scope="col" className={thCls}>{columnLabel(column)}</th>
                ))}
                <th scope="col" className={`${thCls} text-right`}>{t('Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {loadingRows ? (
                <tr>
                  <td colSpan={collection.columns.length + 1} className="px-4 py-16 text-center">
                    <div className="mx-auto flex max-w-xs flex-col items-center gap-3" role="status">
                      <Loader2 className="h-7 w-7 animate-spin text-lime-600 dark:text-lime-400" aria-hidden="true" />
                      <span className="text-sm font-semibold text-zinc-600 dark:text-zinc-400">{t('Loading records…')}</span>
                    </div>
                  </td>
                </tr>
              ) : visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={collection.columns.length + 1} className="px-4 py-16 text-center">
                    <div className="mx-auto flex max-w-sm flex-col items-center gap-3">
                      <span className="flex h-14 w-14 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950"><Inbox className="h-7 w-7" aria-hidden="true" /></span>
                      <p className="text-base font-bold text-zinc-900 dark:text-zinc-100">{search.trim() ? t('No matching records') : t('No records yet')}</p>
                      <p className="text-sm text-zinc-600 dark:text-zinc-400">{search.trim() ? t('Try a different search.') : t('Select “Add new” to create the first record.')}</p>
                    </div>
                  </td>
                </tr>
              ) : (
                visibleRows.map((row) => (
                  <tr key={row.id} className="transition hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                    {collection.columns.map((column) => {
                      const val = row[column];
                      if (typeof val === 'boolean') {
                        return <td key={column} className={tdCls}><Pill tone={val ? 'good' : 'bad'}>{val ? t('Yes') : t('No')}</Pill></td>;
                      }
                      if (column === 'recordType') {
                        return <td key={column} className={tdCls}><Pill tone={val === 'unclassified' ? 'warn' : 'info'}>{t(HONOR_TYPE_LABELS[val] || val || 'Needs classification')}</Pill></td>;
                      }
                      if ((column === 'status' || column === 'kind') && val) {
                        return <td key={column} className={tdCls}><Pill tone={STATUS_TONE[val] || 'info'}>{t(val)}</Pill></td>;
                      }
                      if (typeof val === 'string' && /^(https?:\/\/|\/uploads\/)/.test(val) && /(image|photo|logo|certificate|crest|poster)/i.test(column)) {
                        return <td key={column} className={tdCls}><img src={resolveMediaURL(val)} alt="" loading="lazy" onError={handleMediaError} className="h-10 w-10 rounded object-cover ring-1 ring-black/10 dark:ring-white/10" /></td>;
                      }
                      return <td key={column} className={tdCls}>{displayValue(val, t)}</td>;
                    })}
                    <td className="min-w-0 px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-2">
                        {(entity === 'fixtures' || entity === 'results') && !row.endsAt && (
                          <span
                            title={t('This fixture has no configured end time — add one so the lifecycle can complete it automatically.')}
                            className="inline-flex items-center rounded-full bg-amber-400/20 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300"
                          >
                            {t('Needs review')}
                          </span>
                        )}
                        {(entity === 'fixtures' || entity === 'results') && row.status === 'completed' && (
                          <span
                            title={row.statusManual ? t('Result manually confirmed by an administrator') : t('Auto-completed by the scheduler — score not verified')}
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${row.statusManual ? 'bg-emerald-400/20 text-emerald-700 dark:text-emerald-300' : 'bg-amber-400/20 text-amber-700 dark:text-amber-300'}`}
                          >
                            {row.statusManual ? t('Confirmed') : t('Auto')}
                          </span>
                        )}
                        {entity === 'fixtures' && (
                          <>
                            <button type="button" onClick={() => openLineup(row, 'home')} aria-label={t('Lineup')} className={btnAccent}>{t('Lineup')}</button>
                            <button type="button" onClick={() => openLineup(row, 'away')} aria-label={t('Away XI')} className={btnAccent}>{t('Away XI')}</button>
                            {row.status === 'completed' ? (
                              <button type="button" onClick={() => fixtureAction(row, 'reopen')} className={btnSecondary}>{t('Reopen')}</button>
                            ) : row.status === 'live' ? (
                              <>
                                {row.paused ? (
                                  <button type="button" onClick={() => fixtureAction(row, 'resume')} className={btnSecondary}>{t('Resume')}</button>
                                ) : (
                                  <button type="button" onClick={() => fixtureAction(row, 'pause')} className={btnSecondary}>{t('Pause')}</button>
                                )}
                                <button type="button" onClick={() => fixtureAction(row, 'complete')} className={btnSecondary}>{t('Complete')}</button>
                              </>
                            ) : (
                              <button type="button" onClick={() => fixtureAction(row, 'start')} className={btnSecondary}>{t('Start')}</button>
                            )}
                          </>
                        )}
                        <button type="button" onClick={() => startEdit(row)} aria-label={t('Edit')} className={btnSecondary}>
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> {t('Edit')}
                        </button>
                        <button type="button" onClick={() => remove(row)} aria-label={t('Delete record')} className={btnDanger}>
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ─── FORM MODAL ─── */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-zinc-950/70 p-3 sm:items-center sm:p-6">
          <form
            onSubmit={submit}
            role="dialog"
            aria-modal="true"
            aria-labelledby="record-form-title"
            className="my-auto w-full max-w-md sm:max-w-2xl rounded-xl border border-zinc-200 bg-white shadow-lg dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="flex items-center justify-between gap-3 border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-lime-400 text-zinc-950">
                  {editingId ? <Pencil className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" strokeWidth={3} aria-hidden="true" />}
                </span>
                <div className="min-w-0">
                  <h3 id="record-form-title" className="text-2xl font-bold uppercase leading-none text-zinc-900 dark:text-white truncate" style={DISPLAY}>
                    {editingId ? t('Edit record') : t('New record')}
                  </h3>
                  <p className="mt-0.5 text-sm text-zinc-600 dark:text-zinc-400 truncate">{t(collection.title)}</p>
                </div>
              </div>
              <button type="button" aria-label={t('Close form')} onClick={() => setFormOpen(false)} className={`rounded-lg p-2 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white ${FOCUS}`}>
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
              {visibleFields.map(([name, label, type, required, options]) => {
                const id = `field-${name}`;
                if (type === 'checkbox') {
                  return (
                    <label key={name} htmlFor={id} className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-zinc-300 bg-zinc-50 px-3.5 py-2.5 text-sm font-medium text-zinc-800 transition hover:border-lime-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200">
                      <input id={id} type="checkbox" checked={Boolean(record[name])} onChange={(e) => setRecord({ ...record, [name]: e.target.checked })} className="h-4 w-4 rounded accent-lime-500" />
                      {t(label)}
                    </label>
                  );
                }
                const isWide = type === 'textarea' || type === 'media';
                return (
                  <div key={name} className={isWide ? 'sm:col-span-2' : ''}>
                    <label htmlFor={id} className={labelCls}>
                      {t(label)}
                      {required && <span className="ml-1 text-red-600 dark:text-lime-400" aria-hidden="true">*</span>}
                    </label>
                    {type === 'textarea' ? (
                      <textarea id={id} required={required} value={record[name] ?? ''} rows={4} onChange={(e) => setRecord({ ...record, [name]: e.target.value })} className={`${inputCls} resize-y`} />
                    ) : type === 'media' ? (
                      <div className="manager-media-field">
                        {record[name] && <img className="manager-media-preview" src={resolveMediaURL(record[name])} alt={t('Selected upload preview')} onError={handleMediaError} />}
                        <div className="manager-media-controls">
                          <input id={id} value={record[name] || ''} readOnly placeholder={t('No uploaded image selected')} className={inputCls} aria-label={`${t(label)} ${t('upload path')}`} />
                          <button type="button" onClick={() => setMediaField(name)} className="manager-media-choose min-w-0 whitespace-normal"><ImagePlus className="h-4 w-4" /> {t('Choose upload')}</button>
                          {name === 'posterUrl' && record[name] && <button type="button" onClick={() => setRecord((current) => ({ ...current, [name]: '' }))} className="manager-media-choose min-w-0 whitespace-normal">{t('Remove poster')}</button>}
                        </div>
                        <small>{t('Choose an image from the media library, or upload one there.')}</small>
                      </div>
                    ) : type === 'select' ? (
                      <select id={id} required={required} value={record[name] || ''} onChange={(e) => setRecord({ ...record, [name]: e.target.value })} className={inputCls}>
                        <option value="">{t('Choose…')}</option>
                        {options.map((option) => <option key={option} value={option}>{t(HONOR_TYPE_LABELS[option] || option)}</option>)}
                      </select>
                    ) : (
                      <input
                        id={id}
                        type={type}
                        required={required}
                        min={type === 'number' ? 0 : undefined}
                        step={type === 'number' ? 1 : undefined}
                        value={record[name] ?? ''}
                        onChange={(e) => setRecord({ ...record, [name]: e.target.value })}
                        className={inputCls}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col-reverse gap-2.5 border-t border-zinc-200 px-5 py-4 dark:border-zinc-800 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setFormOpen(false)} className={`${btnSecondary} !px-4 !py-2.5`}>{t('Cancel')}</button>
              <button type="submit" disabled={busy} className={btnPrimary}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
                {busy ? t('Saving…') : t('Save record')}
              </button>
            </div>
          </form>
        </div>
      )}
      {mediaField && <div className="manager-media-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setMediaField(''); }}><section className="manager-media-dialog" role="dialog" aria-modal="true" aria-label={t('Choose uploaded image')}><div className="manager-media-dialog-head"><h2>{t('Choose uploaded image')}</h2><button type="button" onClick={() => setMediaField('')} aria-label={t('Close media library')}><X className="h-5 w-5" /></button></div><MediaLibrary onSelect={(media) => { setRecord((current) => ({ ...current, [mediaField]: media.url })); setMediaField(''); }} /></section></div>}
      {lineupFixture && <LineupEditor fixtureId={lineupFixture.id} side={lineupSide} fixtureLabel={`${lineupFixture.homeTeam} vs ${lineupFixture.awayTeam}`} onClose={() => setLineupFixture(null)} />}
    </div>
  );
}