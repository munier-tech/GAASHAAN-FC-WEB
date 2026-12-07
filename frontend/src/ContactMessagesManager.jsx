import { useEffect, useState } from 'react';
import {
  ChevronLeft, Loader2, Mail, Trash2, X,
} from 'lucide-react';
import api from './api';
import { useTranslation } from './i18n';

const PAGE_SIZE = 20;

export default function ContactMessagesManager({ unreadCount = 0 }) {
  const { t } = useTranslation();
  const [messages, setMessages] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit] = useState(PAGE_SIZE);
  const [search, setSearch] = useState('');
  const [readFilter, setReadFilter] = useState('all'); // all, true, false
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [selected, setSelected] = useState(null);

  async function fetchMessages() {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      params.append('page', String(page));
      params.append('limit', String(limit));
      if (search) params.append('search', search);
      if (readFilter !== 'all') params.append('read', readFilter);

      const { data } = await api.get(`/admin/contact-messages?${params}`);
      setMessages(data?.data || []);
      setTotal(data?.total || 0);
    } catch (e) {
      setError(e.response?.data?.error || t('Could not load messages. Check your connection and try again.'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchMessages();
  }, [page, search, readFilter]);

  async function toggleRead(id, currentRead) {
    try {
      await api.patch(`/admin/contact-messages/${id}/read`, { read: !currentRead });
      await fetchMessages();
    } catch (e) {
      setError(e.response?.data?.error || t('Could not update message status.'));
    }
  }

  async function deleteMessage(id) {
    if (!window.confirm(t('Delete this message?'))) return;
    try {
      await api.delete(`/admin/contact-messages/${id}`);
      await fetchMessages();
    } catch (e) {
      setError(e.response?.data?.error || t('Could not delete message.'));
    }
  }

  async function openMessage(m) {
    setSelected(m);
    setModalOpen(true);
    if (!m.Read) {
      try {
        await api.patch(`/admin/contact-messages/${m.id}/read`, { read: true });
        await fetchMessages();
      } catch { /* ignore — UI will still show details */ }
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="contact-messages-manager w-full text-zinc-900 dark:text-zinc-100">
      {/* HEADER */}
      <header className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 mb-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-lime-400 text-zinc-950"><Mail className="h-6 w-6" aria-hidden="true" /></span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-lime-700 dark:text-lime-400">{t('Contact Messages')}</p>
            <h2 className="truncate text-4xl font-extrabold uppercase leading-none text-zinc-900 dark:text-white">{t('Contact Messages')}</h2>
          </div>
        </div>
        <div className="flex items-center gap-2 sm:ml-auto">
          <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${unreadCount > 0 ? 'bg-lime-400 text-zinc-950' : 'bg-zinc-200 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400'}`}>
            {unreadCount} {unreadCount === 1 ? t('unread') : t('unread')}
          </span>
        </div>
      </header>

      {/* ERROR */}
      {error && (
        <div role="alert" className="mb-5 flex items-start gap-3 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
          <span className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" aria-hidden="true">{'!'}</span>
          <span className="min-w-0">{error}</span>
        </div>
      )}

      {/* SEARCH & FILTER */}
      <div className="mb-4 grid gap-3 sm:grid-cols-4 sm:items-end">
        <div className="relative">
          <Mail className="mt-2 ml-3 h-4 w-4 shrink-0 text-zinc-400 dark:text-zinc-500" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder={t('Search by sender, email, or subject…')}
            className="w-full rounded-lg border border-zinc-300 bg-white pl-9 pr-3.5 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 outline-none transition hover:border-zinc-400 focus:border-lime-500 focus:ring-2 focus:ring-lime-400/30 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder-zinc-500 dark:hover:border-zinc-600 dark:focus:border-lime-400"
          />
        </div>
        <select
          value={readFilter}
          onChange={(e) => { setReadFilter(e.target.value); setPage(1); }}
          className="rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none transition hover:border-zinc-400 focus:border-lime-500 focus:ring-2 focus:ring-lime-400/30 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder-zinc-500 dark:hover:border-zinc-600 dark:focus:border-lime-400"
        >
          <option value="all">{t('All messages')}</option>
          <option value="false">{t('Unread')}</option>
          <option value="true">{t('Read')}</option>
        </select>
        <button
          type="button"
          onClick={() => { setSearch(''); setReadFilter('all'); setPage(1); }}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-800 transition hover:border-lime-500 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          disabled={!search && readFilter === 'all'}
        >
          <X className="h-4 w-4" aria-hidden="true" /> {t('Clear filters')}
        </button>
        <div className="flex items-end gap-2">
          <span className="text-sm font-semibold text-zinc-600 dark:text-zinc-400">{messages.length} {messages.length === 1 ? t('message') : t('messages')}</span>
          <span className="text-sm text-zinc-500 dark:text-zinc-500">of {total}</span>
        </div>
      </div>

      {/* MESSAGES TABLE */}
      <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-zinc-200 dark:divide-zinc-800">
            <thead className="bg-zinc-50 dark:bg-zinc-950">
              <tr>
                <th className="px-4 py-3 text-left text-sm font-semibold capitalize text-zinc-600 dark:text-zinc-400">{t('Sender')}</th>
                <th className="px-4 py-3 text-left text-sm font-semibold capitalize text-zinc-600 dark:text-zinc-400">{t('Email')}</th>
                <th className="px-4 py-3 text-left text-sm font-semibold capitalize text-zinc-600 dark:text-zinc-400">{t('Subject')}</th>
                <th className="px-4 py-3 text-left text-sm font-semibold capitalize text-zinc-600 dark:text-zinc-400">{t('Date')}</th>
                <th className="px-4 py-3 text-left text-sm font-semibold capitalize text-zinc-600 dark:text-zinc-400">{t('Status')}</th>
                <th className="px-4 py-3 text-right text-sm font-semibold capitalize text-zinc-600 dark:text-zinc-400">{t('Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-16 text-center">
                    <div className="mx-auto flex max-w-xs flex-col items-center gap-3" role="status">
                      <Loader2 className="h-7 w-7 animate-spin text-lime-600 dark:text-lime-400" aria-hidden="true" />
                      <span className="text-sm font-semibold text-zinc-600 dark:text-zinc-400">{t('Loading messages…')}</span>
                    </div>
                  </td>
                </tr>
              ) : messages.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-16 text-center">
                    <div className="mx-auto flex max-w-sm flex-col items-center gap-3">
                      <span className="flex h-14 w-14 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950"><Mail className="h-7 w-7" aria-hidden="true" /></span>
                      <p className="text-base font-bold text-zinc-900 dark:text-zinc-100">{search.trim() || readFilter !== 'all' ? t('No matching messages') : t('No messages yet')}</p>
                      <p className="text-sm text-zinc-600 dark:text-zinc-400">{search.trim() ? t('Try a different search.') : t('Submitted messages will appear here.')}</p>
                    </div>
                  </td>
                </tr>
              ) : (
                messages.map((m) => (
                  <tr
                    key={m.id}
                    className={`transition hover:bg-zinc-50 dark:hover:bg-zinc-800/50 cursor-pointer ${!m.Read ? 'bg-lime-50 dark:bg-lime-950/10 border-l-4 border-l-lime-400' : ''}`}
                    onClick={() => openMessage(m)}
                  >
                    <td className="px-4 py-3 min-w-0 break-words overflow-wrap:anywhere text-sm text-zinc-800 dark:text-zinc-200">
                      <div className="font-medium">{m.Name || t('Sender unavailable')}</div>
                    </td>
                    <td className="px-4 py-3 min-w-0 break-words overflow-wrap:anywhere text-sm text-zinc-600 dark:text-zinc-400">
                      <a href={`mailto:${m.Email || ''}`} className="hover:underline hover:text-lime-600 dark:hover:text-lime-400 break-all">{m.Email || t('Email unavailable')}</a>
                    </td>
                    <td className="px-4 py-3 min-w-0 break-words overflow-wrap:anywhere text-sm text-zinc-800 dark:text-zinc-200">{m.Subject || t('No subject')}</td>
                    <td className="px-4 py-3 text-sm text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                      {m.CreatedAt ? new Date(m.CreatedAt).toLocaleString() : t('Date unavailable')}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${m.Read ? 'bg-lime-100 text-lime-800 dark:bg-lime-400/15 dark:text-lime-300' : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'}`}>
                        {m.Read ? t('Read') : t('Unread')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right min-w-0">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); toggleRead(m.id, m.Read); }}
                          aria-label={m.Read ? t('Mark unread') : t('Mark read')}
                          className={`rounded-lg p-1.5 transition ${m.Read ? 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white' : 'text-lime-600 hover:bg-lime-100 hover:text-lime-800 dark:text-lime-400 dark:hover:bg-lime-900/30 dark:hover:text-lime-300'}`}
                        >
                          {m.Read ? t('Unread') : t('Read')}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); deleteMessage(m.id); }}
                          aria-label={t('Delete message')}
                          className="rounded-lg p-1.5 text-red-600 transition hover:bg-red-50 hover:text-red-800 dark:text-red-400 dark:hover:bg-red-950/40 dark:hover:text-red-300"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION */}
        {totalPages > 1 && (
          <div className="border-t border-zinc-200 dark:border-zinc-800 px-4 py-3 flex items-center justify-between sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, page - 1))}
                disabled={page <= 1}
                className={`rounded-lg px-3 py-1.5 text-sm ${page <= 1 ? 'text-zinc-400 dark:text-zinc-600' : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'}`}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="text-sm font-semibold text-zinc-600 dark:text-zinc-400">
                {t('Page')} {page} {t('of')} {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, page + 1))}
                disabled={page >= totalPages}
                className={`rounded-lg px-3 py-1.5 text-sm ${page >= totalPages ? 'text-zinc-400 dark:text-zinc-600' : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'}`}
              >
                <ChevronLeft className="-scale-x h-4 w-4" aria-hidden="true" style={{ transform: 'scaleX(-1)' }} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* MESSAGE DETAILS MODAL */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => setModalOpen(false)}>
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" aria-hidden="true" />
          <div className="relative z-10 w-full max-w-lg max-h-[90vh] rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 p-6 shadow-2xl overflow-y-auto sm:p-8" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-bold text-zinc-900 dark:text-white">{t('Message Details')}</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
                aria-label={t('Close')}
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <p className="text-sm font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">{t('Sender')}</p>
                <p className="text-base font-medium text-zinc-900 dark:text-zinc-100 break-words">{selected.Name}</p>
              </div>
              <div>
                <p className="text-sm font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">{t('Email')}</p>
                <a href={`mailto:${selected.Email}`} className="text-base font-medium text-lime-600 dark:text-lime-400 hover:underline break-all">{selected.Email}</a>
              </div>
              <div>
                <p className="text-sm font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">{t('Subject')}</p>
                <p className="text-base font-medium text-zinc-900 dark:text-zinc-100 break-words">{selected.Subject}</p>
              </div>
              <div>
                <p className="text-sm font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">{t('Date')}</p>
                <p className="text-base text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                  {selected.CreatedAt ? new Date(selected.CreatedAt).toLocaleString() : t('Date unavailable')}
                </p>
              </div>
              <div>
                <p className="text-sm font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">{t('Status')}</p>
                <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${selected.Read ? 'bg-lime-100 text-lime-800 dark:bg-lime-400/15 dark:text-lime-300' : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'}`}>
                  {selected.Read ? t('Read') : t('Unread')}
                </span>
              </div>
              <div>
                <p className="text-sm font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">{t('Message')}</p>
                <p className="text-base text-zinc-700 dark:text-zinc-300 break-words whitespace-pre-line">{selected.Message}</p>
              </div>

              <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => { toggleRead(selected.id, selected.Read); setSelected(null); setModalOpen(false); }}
                  className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition ${selected.Read ? 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700' : 'bg-lime-600 text-white hover:bg-lime-700 dark:bg-lime-600 dark:hover:bg-lime-700'}`}
                >
                  {selected.Read ? t('Mark unread') : t('Mark read')}
                </button>
                <button
                  type="button"
                  onClick={() => { setModalOpen(false); window.location.href = `mailto:${selected.Email}`; }}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <Mail className="h-4 w-4" aria-hidden="true" /> {t('Reply')}
                </button>
                <button
                  type="button"
                  onClick={() => deleteMessage(selected.id)}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-red-300 bg-white px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" /> {t('Delete')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
