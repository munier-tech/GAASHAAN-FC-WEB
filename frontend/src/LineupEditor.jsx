import { useEffect, useState } from 'react';
import { X, Save, Loader2, Trash2, Plus } from 'lucide-react';
import api from './api';
import { useTranslation } from './i18n';

const FORMATIONS = {
  '4-3-3': [[50,92,'GK'],[15,74,'DEF'],[38,78,'DEF'],[62,78,'DEF'],[85,74,'DEF'],[25,50,'MID'],[50,54,'MID'],[75,50,'MID'],[20,22,'FWD'],[50,16,'FWD'],[80,22,'FWD']],
  '4-4-2': [[50,92,'GK'],[15,74,'DEF'],[38,78,'DEF'],[62,78,'DEF'],[85,74,'DEF'],[15,48,'MID'],[38,52,'MID'],[62,52,'MID'],[85,48,'MID'],[35,20,'FWD'],[65,20,'FWD']],
  '4-2-3-1': [[50,92,'GK'],[15,74,'DEF'],[38,78,'DEF'],[62,78,'DEF'],[85,74,'DEF'],[35,58,'DM'],[65,58,'DM'],[20,36,'AM'],[50,40,'AM'],[80,36,'AM'],[50,14,'ST']],
  '3-5-2': [[50,92,'GK'],[25,78,'DEF'],[50,80,'DEF'],[75,78,'DEF'],[12,50,'MID'],[32,54,'MID'],[50,48,'MID'],[68,54,'MID'],[88,50,'MID'],[35,20,'FWD'],[65,20,'FWD']],
  '3-4-3': [[50,92,'GK'],[25,78,'DEF'],[50,80,'DEF'],[75,78,'DEF'],[15,50,'MID'],[38,54,'MID'],[62,54,'MID'],[85,50,'MID'],[20,22,'FWD'],[50,16,'FWD'],[80,22,'FWD']],
  '5-3-2': [[50,92,'GK'],[10,70,'DEF'],[30,78,'DEF'],[50,80,'DEF'],[70,78,'DEF'],[90,70,'DEF'],[25,48,'MID'],[50,52,'MID'],[75,48,'MID'],[35,20,'FWD'],[65,20,'FWD']],
};

function emptyStarters(formation) {
  return FORMATIONS[formation].map(([x, y, slot]) => ({ playerId: 0, name: '', number: null, slot, x, y, captain: false }));
}

/* ── design tokens (shared look with App.jsx / AdminManager.jsx) ── */
const DISPLAY = { fontFamily: "'Barlow Condensed', 'Oswald', 'Arial Narrow', Impact, sans-serif" };
const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-zinc-900';
const inputCls =
  'rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none transition hover:border-zinc-400 focus:border-lime-500 focus:ring-2 focus:ring-lime-400/30 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:border-zinc-600 dark:focus:border-lime-400';
const labelCls = 'mb-1.5 block text-sm font-semibold text-zinc-700 dark:text-zinc-300';
const btnPrimary = `inline-flex items-center justify-center gap-2 rounded-lg bg-lime-400 px-5 py-2.5 text-sm font-bold text-zinc-950 transition hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS}`;
const btnSecondary = `inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-300 px-3 py-2 text-sm font-semibold text-zinc-800 transition hover:border-lime-500 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800 ${FOCUS}`;
const btnDanger = `inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40 ${FOCUS}`;

export default function LineupEditor({ fixtureId, fixtureLabel, side = 'home', onClose }) {
  const { t } = useTranslation();
  const isAway = side === 'away';
  const sideLabel = isAway ? t('Away') : t('Home');
  const [formation, setFormation] = useState('4-3-3');
  const [starters, setStarters] = useState(emptyStarters('4-3-3'));
  const [subs, setSubs] = useState([]);
  const [squad, setSquad] = useState([]);
  const [published, setPublished] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([api.get('/admin/players'), api.get(`/admin/fixtures/${fixtureId}/lineup?side=${side}`)])
      .then(([p, l]) => {
        if (!active) return;
        const players = Array.isArray(p.data?.data) ? p.data.data : [];
        setSquad(players);
        const data = l.data?.data;
        if (data) {
          setFormation(data.formation || '4-3-3');
          const st = Array.isArray(data.starters) ? data.starters : [];
          setStarters(emptyStarters(data.formation || '4-3-3').map((slot, i) => ({ ...slot, ...(st[i] || {}) })));
          setSubs(Array.isArray(data.substitutes) ? data.substitutes : []);
          setPublished(Boolean(data.published));
        }
      })
      .catch((e) => setError(e.response?.data?.error || t('Could not load squad or lineup.')))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fixtureId, side]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const activeSquad = squad.filter((p) => p.published !== false);

  function changeFormation(next) {
    setFormation(next);
    // keep existing assignments by index, just recompute coordinates/labels
    setStarters((prev) => emptyStarters(next).map((slot, i) => ({ ...slot, playerId: prev[i]?.playerId || 0, name: prev[i]?.name || '', number: prev[i]?.number ?? null, captain: prev[i]?.captain || false })));
  }

  function assignPlayer(index, playerId) {
    const p = activeSquad.find((x) => String(x.id) === String(playerId));
    setStarters((prev) => prev.map((s, i) => i === index ? { ...s, playerId: p ? p.id : 0, name: p ? p.name : '', number: p ? p.number ?? null : null } : s));
    setError('');
  }

  // Away lineups are entered manually (opponent names, no squad link).
  function assignName(index, name) {
    setStarters((prev) => prev.map((s, i) => i === index ? { ...s, playerId: 0, name } : s));
    setError('');
  }
  function assignNumber(index, number) {
    const n = number === '' ? null : Number(number);
    setStarters((prev) => prev.map((s, i) => i === index ? { ...s, number: n } : s));
  }

  function setCaptain(index) {
    setStarters((prev) => prev.map((s, i) => ({ ...s, captain: i === index })));
  }

  function addSub() { setSubs((prev) => [...prev, { playerId: 0, name: '', number: null }]); }
  function updateSub(i, playerId) {
    const p = activeSquad.find((x) => String(x.id) === String(playerId));
    setSubs((prev) => prev.map((s, idx) => idx === i ? { playerId: p ? p.id : 0, name: p ? p.name : '', number: p ? p.number ?? null : null } : s));
  }
  function removeSub(i) { setSubs((prev) => prev.filter((_, idx) => idx !== i)); }

  async function save() {
    setBusy(true); setError(''); setNotice('');
    const payload = {
      formation,
      starters: starters.map(({ playerId, name, number, slot, x, y, captain }) => ({ playerId, name, number, slot, x, y, captain })),
      substitutes: subs.filter((s) => (isAway ? String(s.name || '').trim() : s.playerId)).map((s) => isAway ? { playerId: 0, name: String(s.name || '').trim(), number: s.number ?? null } : s),
      published,
    };
    try {
      await api.put(`/admin/fixtures/${fixtureId}/lineup?side=${side}`, payload);
      setNotice(`${sideLabel} ${t('lineup saved.')}`);
    } catch (e) {
      setError(e.response?.data?.error || t('Could not save lineup.'));
    } finally { setBusy(false); }
  }

  async function remove() {
    if (!window.confirm(t('Delete the lineup?'))) return;
    try { await api.delete(`/admin/fixtures/${fixtureId}/lineup?side=${side}`); onClose(); }
    catch (e) { setError(e.response?.data?.error || t('Could not delete lineup.')); }
  }

  const usedIds = new Set(starters.map((s) => s.playerId).filter(Boolean));
  const benchIds = new Set(subs.map((s) => s.playerId).filter(Boolean));
  const assigned = starters.filter((s) => (isAway ? String(s.name || '').trim() : s.playerId)).length;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-zinc-950/70 p-3 sm:p-6">
      <div role="dialog" aria-modal="true" aria-labelledby="lineup-title" className="my-auto w-full max-w-4xl rounded-xl border border-zinc-200 bg-white text-zinc-900 shadow-lg dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100">
        <div className="flex items-center justify-between gap-3 border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
          <div>
            <h3 id="lineup-title" className="text-3xl font-bold uppercase leading-none text-zinc-900 dark:text-white" style={DISPLAY}>{sideLabel} {t('lineup and formation')}</h3>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{fixtureLabel}{isAway ? ` · ${t('manual opponent names')}` : ''}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={t('Close lineup')} className={`rounded-lg p-2 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white ${FOCUS}`}><X className="h-5 w-5" aria-hidden="true" /></button>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 p-10 text-sm text-zinc-600 dark:text-zinc-400" role="status"><Loader2 className="h-5 w-5 animate-spin text-lime-600 dark:text-lime-400" aria-hidden="true" /> {t('Loading squad…')}</div>
        ) : (
          <div className="space-y-6 p-5">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label htmlFor="lineup-formation" className={labelCls}>{t('Formation')}</label>
                <select id="lineup-formation" value={formation} onChange={(e) => changeFormation(e.target.value)} className={inputCls}>
                  {Object.keys(FORMATIONS).map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
              </div>
              <label htmlFor="lineup-published" className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-zinc-300 bg-zinc-50 px-3.5 py-2.5 text-sm font-medium text-zinc-800 transition hover:border-lime-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200">
                <input id="lineup-published" type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} className="h-4 w-4 accent-lime-500" /> {t('Published (visible on site)')}
              </label>
              <span className="ml-auto rounded-full bg-lime-400/20 px-3 py-1 text-sm font-semibold text-lime-800 dark:text-lime-300">{assigned} / 11 {t('starters chosen')}</span>
            </div>

            {/* Pitch: scrolls sideways on small screens so the 11 selectors never overlap */}
            <div className="overflow-x-auto rounded-xl">
              <div className="relative w-full min-w-[680px] overflow-hidden rounded-xl border-2 border-white/25 bg-green-700" style={{ paddingBottom: '62%', backgroundImage: 'repeating-linear-gradient(90deg, rgba(255,255,255,.05) 0 60px, transparent 60px 120px)' }}>
                <div aria-hidden="true" className="absolute inset-0">
                  <div className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-white/25" />
                  <div className="absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/25" />
                </div>
                {starters.map((s, i) => (
                  <div key={i} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${s.x}%`, top: `${s.y}%` }}>
                    <div className="flex w-28 flex-col items-center gap-1">
                      {isAway ? (
                        <>
                          <input
                            value={s.name}
                            onChange={(e) => assignName(i, e.target.value)}
                            aria-label={`${s.slot} position ${i + 1} name`}
                            placeholder={s.slot}
                            className="w-28 rounded-md border border-white/40 bg-white px-1.5 py-1 text-center text-xs font-semibold text-zinc-900 focus:outline-none focus:ring-2 focus:ring-lime-400"
                          />
                          <input
                            type="number"
                            min={0}
                            value={s.number ?? ''}
                            onChange={(e) => assignNumber(i, e.target.value)}
                            aria-label={`${s.slot} position ${i + 1} number`}
                            placeholder="#"
                            className="w-16 rounded-md border border-white/40 bg-white px-1.5 py-1 text-center text-xs font-semibold text-zinc-900 focus:outline-none focus:ring-2 focus:ring-lime-400"
                          />
                        </>
                      ) : (
                        <select
                          value={s.playerId || ''}
                          onChange={(e) => assignPlayer(i, e.target.value)}
                          aria-label={`${s.slot} position ${i + 1}`}
                          className="w-28 rounded-md border border-white/40 bg-white px-1.5 py-1 text-center text-xs font-semibold text-zinc-900 focus:outline-none focus:ring-2 focus:ring-lime-400"
                        >
                          <option value="">{s.slot}</option>
                          {activeSquad.filter((p) => !usedIds.has(p.id) || String(p.id) === String(s.playerId)).map((p) => (
                            <option key={p.id} value={p.id}>{p.number != null ? `#${p.number} ` : ''}{p.name}</option>
                          ))}
                        </select>
                      )}
                      <button
                        type="button"
                        onClick={() => setCaptain(i)}
                        aria-pressed={s.captain}
                        aria-label={t('Make position {n} captain', { n: i + 1 })}
                        title={t('Set captain')}
                        className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold transition focus:outline-none focus:ring-2 focus:ring-lime-400 ${s.captain ? 'bg-lime-400 text-zinc-950' : 'bg-zinc-950/60 text-white hover:bg-zinc-950/80'}`}
                      >
                        C
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Substitutes */}
            <div>
              <div className="mb-3 flex items-center justify-between">
                <h4 className="text-2xl font-bold uppercase text-zinc-900 dark:text-white" style={DISPLAY}>{t('Substitutes')}</h4>
                <button type="button" onClick={addSub} className={btnSecondary}><Plus className="h-4 w-4" aria-hidden="true" /> {t('Add sub')}</button>
              </div>
              {subs.length === 0 ? (
                <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('No substitutes added yet.')}</p>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {subs.map((s, i) => (
                    <div key={i} className="flex items-center gap-2">
                      {isAway ? (
                        <input value={s.name || ''} onChange={(e) => setSubs((prev) => prev.map((x, idx) => idx === i ? { ...x, playerId: 0, name: e.target.value } : x))} aria-label={`${t('Substitute')} ${i + 1}`} placeholder={t('Opponent name…')} className={`${inputCls} w-full`} />
                      ) : (
                        <select value={s.playerId || ''} onChange={(e) => updateSub(i, e.target.value)} aria-label={`${t('Substitute')} ${i + 1}`} className={`${inputCls} w-full`}>
                          <option value="">{t('Select player…')}</option>
                          {activeSquad.filter((p) => (!usedIds.has(p.id) && !benchIds.has(p.id)) || String(p.id) === String(s.playerId)).map((p) => (
                            <option key={p.id} value={p.id}>{p.number != null ? `#${p.number} ` : ''}{p.name}</option>
                          ))}
                        </select>
                      )}
                      <button type="button" onClick={() => removeSub(i)} aria-label={`Remove substitute ${i + 1}`} className={`${btnDanger} !px-2.5`}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {error && <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300" role="alert">{error}</p>}
            {notice && <p className="rounded-lg border border-lime-300 bg-lime-50 px-3 py-2 text-sm font-medium text-lime-800 dark:border-lime-500/30 dark:bg-lime-950/30 dark:text-lime-300" role="status">{notice}</p>}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
              <button type="button" onClick={remove} className={btnDanger}><Trash2 className="h-4 w-4" aria-hidden="true" /> {t('Delete lineup')}</button>
              <button type="button" onClick={save} disabled={busy} className={btnPrimary}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />} {busy ? t('Saving…') : t('Save lineup')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}