import { useEffect, useRef, useState } from 'react';
import { Check, ImagePlus, LoaderCircle, Save } from 'lucide-react';
import api, { handleMediaError, resolveMediaURL } from './api';
import { useSiteStore } from './store';
import { useTranslation } from './i18n';
import MediaLibrary from './MediaLibrary';

const emptySettings = {
  name: '', slogan: '', description: '', logoUrl: '', faviconUrl: '', heroImageUrl: '',
  primaryColor: '', accentColor: '', contactEmail: '', contactPhone: '', address: '',
  foundedYear: null, squadSize: null, stadium: '', aboutBody: '', aboutPublished: false,
  contactIntro: '', contactPublished: false,
  socialLinks: { facebook: '', instagram: '', tiktok: '', youtube: '', x: '' },
};
const fields = [
  ['name', 'Club name', 'text'], ['slogan', 'Slogan', 'text'], ['description', 'Club description', 'textarea'],
  ['logoUrl', 'Club logo URL', 'media'], ['faviconUrl', 'Favicon URL', 'media'], ['heroImageUrl', 'Hero image URL', 'media'],
  ['contactEmail', 'Contact email', 'email'], ['contactPhone', 'Phone', 'tel'], ['address', 'Address', 'text'],
];
const networks = [['facebook', 'Facebook'], ['instagram', 'Instagram'], ['tiktok', 'TikTok'], ['youtube', 'YouTube'], ['x', 'X']];

function readSocialLinks(value) {
  if (typeof value === 'string') {
    try { return { ...emptySettings.socialLinks, ...JSON.parse(value) }; } catch { return { ...emptySettings.socialLinks }; }
  }
  return { ...emptySettings.socialLinks, ...(value || {}) };
}

export default function ClubSettingsManager() {
  const { t } = useTranslation();
  const [form, setForm] = useState(emptySettings);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const dialogRef = useRef(null);
  const pickerTriggerRef = useRef(null);
  const setClubSettings = useSiteStore((state) => state.setClubSettings);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    setError('');
    api.get('/admin/club-settings').then(({ data }) => {
      if (!active) return;
      const value = data?.data || {};
      setForm({ ...emptySettings, ...value, socialLinks: readSocialLinks(value.socialLinks) });
    }).catch((e) => {
      if (active) {
        setLoadFailed(true);
        setError(e.response?.data?.error || t('Could not load club settings. Check the API connection and admin session.'));
      }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reloadKey]);

  useEffect(() => {
    if (!picker) return undefined;
    const dialog = dialogRef.current;
    const focusable = () => [...(dialog?.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])') || [])]
      .filter((element) => element.getAttribute('aria-hidden') !== 'true');
    focusable()[0]?.focus();
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setPicker('');
      } else if (event.key === 'Tab') {
        const items = focusable();
        if (!items.length) { event.preventDefault(); return; }
        const first = items[0];
        const last = items[items.length - 1];
        if (event.shiftKey && (document.activeElement === first || !dialog?.contains(document.activeElement))) {
          event.preventDefault(); last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !dialog?.contains(document.activeElement))) {
          event.preventDefault(); first.focus();
        }
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      pickerTriggerRef.current?.focus();
    };
  }, [picker]);

  function change(name, value) { setForm((current) => ({ ...current, [name]: value })); setNotice(''); }

  async function save(event) {
    event.preventDefault();
    setSaving(true); setError(''); setNotice('');
    try {
      const payload = { ...form, socialLinks: form.socialLinks };
      const { data } = await api.put('/admin/club-settings', payload);
      const saved = { ...form, ...(data?.data || {}), socialLinks: readSocialLinks(data?.data?.socialLinks ?? form.socialLinks) };
      setForm(saved);
      setClubSettings(saved);
      setNotice(t('Club settings saved.'));
    } catch (e) {
      setError(e.response?.data?.error || t('Could not save club settings. Please try again.'));
    } finally { setSaving(false); }
  }

  if (loading) return <div className="settings-loading" role="status"><LoaderCircle className="spin" size={20}/> {t('Loading club settings…')}</div>;
  if (loadFailed) return <div className="settings-manager">
    <div className="settings-heading"><div><span>{t('WEBSITE CONFIGURATION')}</span><h2>{t('Club settings')}</h2><p>{t('Update the club details and visual identity shown on the public site.')}</p></div></div>
    <div className="settings-alert settings-alert-error" role="alert">{error}</div>
    <button type="button" className="settings-save" onClick={() => setReloadKey((key) => key + 1)}>{t('Retry loading settings')}</button>
  </div>;

  return <div className="settings-manager">
    <div className="settings-heading"><div><span>{t('WEBSITE CONFIGURATION')}</span><h2>{t('Club settings')}</h2><p>{t('Update the club details and visual identity shown on the public site.')}</p></div></div>
    {error && <div className="settings-alert settings-alert-error" role="alert">{error}</div>}
    {notice && <div className="settings-alert settings-alert-success" role="status"><Check size={16}/>{notice}</div>}
    <form onSubmit={save} className="settings-form">
      <div className="settings-panel settings-brand-panel">
        <div className="settings-panel-heading"><div><span>{t('IDENTITY')}</span><h3>{t('Club details')}</h3></div></div>
        <div className="settings-fields">
          {fields.slice(0, 3).map(([name, label, type]) => <label key={name} className={type === 'textarea' ? 'settings-wide' : ''}>{t(label)}{type === 'textarea' ? <textarea rows="4" value={form[name] || ''} onChange={(e) => change(name, e.target.value)} /> : <input type={type} required={name === 'name'} value={form[name] || ''} onChange={(e) => change(name, e.target.value)} />}</label>)}
          <div className="settings-logo-preview"><span>{t('Current club logo')}</span>{form.logoUrl ? <img src={resolveMediaURL(form.logoUrl)} alt={t('Current club logo')} onError={handleMediaError}/> : <div className="settings-logo-empty"><b>G</b><small>{t('Logo not configured')}</small></div>}</div>
        </div>
      </div>

      <div className="settings-panel">
        <div className="settings-panel-heading"><div><span>{t('IMAGERY')}</span><h3>{t('Club media')}</h3><p>{t('Paste a URL or choose an upload from the media library.')}</p></div></div>
        <div className="settings-fields">
          {fields.slice(3, 6).map(([name, label]) => <div key={name} className="settings-media-field"><span className="settings-field-label">{t(label)}</span><div className="settings-input-action"><input type="text" inputMode="url" value={form[name] || ''} onChange={(e) => change(name, e.target.value)} placeholder="https://… or /uploads/…"/><button type="button" onClick={(e) => { pickerTriggerRef.current = e.currentTarget; setPicker(name); }}><ImagePlus size={16}/> {t('Choose upload')}</button></div></div>)}
        </div>
      </div>

      <div className="settings-panel">
        <div className="settings-panel-heading"><div><span>{t('CLUB INFORMATION')}</span><h3>{t('Contact details')}</h3></div></div>
        <div className="settings-fields">
          {fields.slice(6).map(([name, label, type]) => <label key={name}>{t(label)}<input type={type} value={form[name] || ''} onChange={(e) => change(name, e.target.value)} /></label>)}
        </div>
      </div>

          <div className="settings-panel">
            <div className="settings-panel-heading"><div><span>{t('HOMEPAGE')}</span><h3>{t('Club facts')}</h3><p>{t('Only facts with configured values appear on the homepage.')}</p></div></div>
            <div className="settings-fields">
              <label>{t('Founded year')}<input type="number" min="1800" max={new Date().getFullYear()} value={form.foundedYear ?? ''} onChange={(e) => change('foundedYear', e.target.value === '' ? null : Number(e.target.value))}/></label>
              <label>{t('Squad size')}<input type="number" min="0" value={form.squadSize ?? ''} onChange={(e) => change('squadSize', e.target.value === '' ? null : Number(e.target.value))}/></label>
              <label className="settings-wide">{t('Stadium')}<input type="text" value={form.stadium || ''} onChange={(e) => change('stadium', e.target.value)} placeholder={t('Configured stadium name')}/></label>
            </div>
          </div>

          <div className="settings-panel">
            <div className="settings-panel-heading"><div><span>{t('PUBLISHING')}</span><h3>{t('About page')}</h3></div><label className="settings-publish-switch"><input type="checkbox" checked={Boolean(form.aboutPublished)} onChange={(e) => change('aboutPublished', e.target.checked)} /><span>{t('Published')}</span></label></div>
            <div className="settings-fields"><label className="settings-wide">{t('About page body')}<textarea rows="7" value={form.aboutBody || ''} onChange={(e) => change('aboutBody', e.target.value)} placeholder={t('About page body')}/></label></div>
          </div>

          <div className="settings-panel">
            <div className="settings-panel-heading"><div><span>{t('PUBLISHING')}</span><h3>{t('Contact page')}</h3></div><label className="settings-publish-switch"><input type="checkbox" checked={Boolean(form.contactPublished)} onChange={(e) => change('contactPublished', e.target.checked)} /><span>{t('Published')}</span></label></div>
            <div className="settings-fields"><label className="settings-wide">{t('Contact page intro')}<textarea rows="4" value={form.contactIntro || ''} onChange={(e) => change('contactIntro', e.target.value)} placeholder={t('Contact page intro')}/></label></div>
          </div>

      <div className="settings-panel">
        <div className="settings-panel-heading"><div><span>{t('APPEARANCE')}</span><h3>{t('Website colors')}</h3><p>{t('Colors are applied only when valid hex values are entered.')}</p></div></div>
        <div className="settings-fields settings-colors">
          <label>{t('Primary color')}<div className="settings-color-input"><input type="color" value={/^#[0-9a-f]{6}$/i.test(form.primaryColor || '') ? form.primaryColor : '#193b2b'} onChange={(e) => change('primaryColor', e.target.value)}/><input type="text" value={form.primaryColor || ''} placeholder="#193b2b" onChange={(e) => change('primaryColor', e.target.value)}/></div></label>
          <label>{t('Accent color')}<div className="settings-color-input"><input type="color" value={/^#[0-9a-f]{6}$/i.test(form.accentColor || '') ? form.accentColor : '#c7e66a'} onChange={(e) => change('accentColor', e.target.value)}/><input type="text" value={form.accentColor || ''} placeholder="#c7e66a" onChange={(e) => change('accentColor', e.target.value)}/></div></label>
        </div>
      </div>

      <div className="settings-panel">
        <div className="settings-panel-heading"><div><span>{t('SOCIAL')}</span><h3>{t('Club social links')}</h3><p>{t('Blank links stay hidden on the public website.')}</p></div></div>
        <div className="settings-fields">{networks.map(([key, label]) => <label key={key}>{label}<input type="url" value={form.socialLinks?.[key] || ''} onChange={(e) => setForm((current) => ({ ...current, socialLinks: { ...current.socialLinks, [key]: e.target.value } }))} placeholder={`https://${key === 'x' ? 'x.com' : `${key}.com`}/…`}/></label>)}</div>
      </div>

      <div className="settings-save-row"><p>{t('Changes appear on the public website after saving.')}</p><button type="submit" className="settings-save" disabled={saving}>{saving ? <LoaderCircle className="spin" size={17}/> : <Save size={17}/>} {saving ? t('Saving…') : t('Save changes')}</button></div>
    </form>

    {picker && <div className="media-picker-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setPicker(''); }}><section ref={dialogRef} className="media-picker-dialog" role="dialog" aria-modal="true" aria-label={t('Choose upload')}><div className="media-picker-top"><div><span>{t('MEDIA LIBRARY')}</span><h2>{picker === 'logoUrl' ? t('Choose a club logo') : picker === 'faviconUrl' ? t('Choose a favicon') : t('Choose a hero image')}</h2></div><button type="button" onClick={() => setPicker('')} aria-label={t('Close media library')}>×</button></div><MediaLibrary onSelect={(media) => { change(picker, media.url); setPicker(''); }}/></section></div>}
  </div>;
}
