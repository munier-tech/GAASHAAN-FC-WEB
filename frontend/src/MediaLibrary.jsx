import { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Copy, ImagePlus, LoaderCircle, Search, Trash2, Upload, X } from 'lucide-react';
import api, { handleMediaError, resolveMediaURL } from './api';
import { useTranslation } from './i18n';

const LIMIT = 24;
const MAX_SIZE = 10 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

function formatBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function MediaLibrary({ onSelect }) {
  const { t } = useTranslation();
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [file, setFile] = useState(null);
  const [altText, setAltText] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reload, setReload] = useState(0);
  const fileInput = useRef(null);
  const pageCount = Math.max(1, Math.ceil(total / LIMIT));

  useEffect(() => { if (page > pageCount) setPage(pageCount); }, [page, pageCount]);

  useEffect(() => {
    const timer = window.setTimeout(() => { setDebouncedQuery(query.trim()); setPage(1); }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    api.get('/admin/media', { params: { page, limit: LIMIT, q: debouncedQuery } }).then(({ data }) => {
      if (!active) return;
      setItems(Array.isArray(data?.data) ? data.data : []);
      setTotal(Number(data?.total) || 0);
    }).catch((e) => {
      if (active) setError(e.response?.data?.error || 'Could not load the media library. Check the admin session and try again.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, debouncedQuery, reload]);

  function chooseFile(event) {
    setError(''); setNotice('');
    const next = event.target.files?.[0];
    if (!next) return;
    const extension = next.name.split('.').pop()?.toLowerCase();
    const allowedExtensions = ['jpg', 'jpeg', 'png', 'webp', 'gif'];
    if (!ALLOWED_TYPES.has(next.type) && !allowedExtensions.includes(extension)) {
      setFile(null); setError(t('Choose a JPEG, PNG, WebP, or GIF image.')); event.target.value = ''; return;
    }
    if (next.size > MAX_SIZE) { setFile(null); setError(t('Images must be 10 MB or smaller.')); event.target.value = ''; return; }
    setFile(next);
  }

  async function upload(event) {
    event.preventDefault();
    if (!file) { setError(t('Choose an image to upload.')); return; }
    setUploading(true); setError(''); setNotice('');
    const body = new FormData();
    body.append('file', file);
    if (altText.trim()) body.append('altText', altText.trim());
    try {
      await api.post('/admin/media', body);
      setNotice(t('Image uploaded to the media library.'));
      setFile(null); setAltText('');
      if (fileInput.current) fileInput.current.value = '';
      setPage(1); setReload((value) => value + 1);
    } catch (e) {
      setError(e.response?.data?.error || t('Could not upload this image.'));
    } finally { setUploading(false); }
  }

  async function copyURL(url) {
    try {
      await navigator.clipboard.writeText(url);
      setNotice(t('Image URL copied.')); setError('');
    } catch {
      setError(t('Could not copy the URL. Select and copy it from the image details.')); setNotice('');
    }
  }

  async function remove(item) {
    if (!window.confirm(t('Delete {name}?', { name: item.filename }))) return;
    setError(''); setNotice('');
    try {
      await api.delete(`/admin/media/${item.id}`);
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      setTotal((count) => Math.max(0, count - 1));
      setNotice(t('Image deleted.'));
    } catch (e) {
      if (e.response?.status === 409) setError(t('This image is in use by club content and cannot be deleted.'));
      else setError(e.response?.data?.error || t('Could not delete this image.'));
    }
  }

  return <section className={`media-library ${onSelect ? 'media-library-selectable' : ''}`}>
    {!onSelect && <div className="media-library-heading"><div><span>{t('ASSETS')}</span><h2>{t('Media library')}</h2><p>{t('Upload and reuse approved club imagery.')}</p></div><span className="media-count">{total} {total === 1 ? t('file') : t('files')}</span></div>}
    <div className="media-tools">
      <form className="media-upload" onSubmit={upload}>
        <div className="media-upload-fields"><label className="media-file-pick"><input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={chooseFile}/><ImagePlus size={17}/><span>{file ? file.name : t('Choose image')}</span></label><input className="media-alt-input" type="text" value={altText} onChange={(e) => setAltText(e.target.value)} placeholder={t('Alt text (optional)')} maxLength={300}/><button className="media-upload-button" type="submit" disabled={uploading || !file}>{uploading ? <LoaderCircle className="spin" size={16}/> : <Upload size={16}/>} {t('Upload')}</button></div>
        <small>{t('JPEG, PNG, WebP or GIF · Maximum 10 MB')}</small>
      </form>
      <label className="media-search"><Search size={17}/><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Search filename, alt text, or type')}/><button type="button" onClick={() => setQuery('')} aria-label={t('Clear search')} disabled={!query}><X size={15}/></button></label>
    </div>
    {error && <div className="media-alert media-alert-error" role="alert">{error}</div>}
    {notice && <div className="media-alert media-alert-success" role="status"><Check size={15}/>{notice}</div>}
    {loading ? <div className="media-loading" role="status"><LoaderCircle className="spin" size={19}/> {t('Loading media…')}</div> : items.length ? <>
      <div className="media-grid">{items.map((item) => <article className="media-card" key={item.id}>
        <div className="media-preview"><img src={resolveMediaURL(item.url)} alt={item.altText || item.filename} loading="lazy" onError={handleMediaError}/><span>{item.contentType || 'image'}</span></div>
        <div className="media-card-info"><strong title={item.filename}>{item.filename}</strong><span>{formatBytes(item.sizeBytes)} · {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : t('Date unavailable')}</span>{item.altText && <p>{item.altText}</p>}<input className="media-url" aria-label={`${t('URL')} ${item.filename}`} value={item.url} readOnly onFocus={(e) => e.target.select()}/></div>
        <div className="media-card-actions">{onSelect && <button type="button" className="media-action media-select" onClick={() => onSelect(item)}>{t('Select image')}</button>}<button type="button" className="media-action" onClick={() => copyURL(item.url)}><Copy size={14}/>{t('Copy URL')}</button><button type="button" className="media-action media-delete" onClick={() => remove(item)} aria-label={`${t('Delete')} ${item.filename}`}><Trash2 size={14}/>{t('Delete')}</button></div>
      </article>)}</div>
      <div className="media-pagination"><span>{t('Page')} {page} {t('of')} {pageCount} · {total} {total === 1 ? t('image') : t('images')}</span><div><button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1} aria-label={t('Previous page')}><ChevronLeft size={17}/></button><button type="button" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={page >= pageCount} aria-label={t('Next page')}><ChevronRight size={17}/></button></div></div>
    </> : <div className="media-empty"><ImagePlus size={24}/><strong>{debouncedQuery ? t('No matching images') : t('Your media library is empty')}</strong><p>{debouncedQuery ? t('Try another search, or clear the search field.') : t('Upload a club image to use it on the public website.')}</p></div>}
  </section>;
}
