import { useEffect, useRef, useState } from 'react';
import { imageFileToAvatar, saveProfile } from '../profile';
import { Modal } from './Modal';
import { IconCamera, IconCheck, IconX } from './Icons';

export function AvatarPicker({
  name,
  avatar,
  onChange,
  disabled,
  hint,
}: {
  name: string;
  avatar?: string;
  onChange: (avatar: string | undefined) => void;
  disabled?: boolean;
  hint?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const initial = name.trim().charAt(0) || '؟';

  const choose = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const data = await imageFileToAvatar(file);
      onChange(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر تجهيز الصورة.');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className={`avatar-picker ${avatar ? 'has-avatar' : ''}`}>
      <span className="avatar-preview">
        {avatar ? <img src={avatar} alt="صورتك" /> : <span>{initial}</span>}
        <button
          type="button"
          className="avatar-camera"
          onClick={() => inputRef.current?.click()}
          disabled={disabled || busy}
          aria-label="اختيار صورة شخصية"
        >
          <IconCamera size={15} />
        </button>
      </span>
      <div className="avatar-picker-copy">
        <b>{avatar ? 'صورتك الشخصية' : 'أضف صورة شخصية'}</b>
        <span>{hint || 'اختيارية — تُقصّ الصورة تلقائياً وتبقى محفوظة على جهازك.'}</span>
        <div className="avatar-picker-actions">
          <button
            type="button"
            className="link-btn"
            onClick={() => inputRef.current?.click()}
            disabled={disabled || busy}
          >
            {busy ? 'جارٍ تجهيز الصورة...' : avatar ? 'تغيير الصورة' : 'اختيار صورة'}
          </button>
          {avatar && (
            <button
              type="button"
              className="link-btn is-danger"
              onClick={() => onChange(undefined)}
              disabled={disabled || busy}
            >
              <IconX size={14} /> إزالة
            </button>
          )}
        </div>
        {error && <span className="form-error">{error}</span>}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/*"
        hidden
        onChange={(e) => choose(e.target.files?.[0])}
      />
    </div>
  );
}

export function ProfileModal({
  open,
  name,
  avatar,
  onClose,
  onSave,
}: {
  open: boolean;
  name: string;
  avatar?: string;
  onClose: () => void;
  onSave: (name: string, avatar?: string) => Promise<{ ok: boolean; error?: string } | void> | { ok: boolean; error?: string } | void;
}) {
  const [nextName, setNextName] = useState(name);
  const [nextAvatar, setNextAvatar] = useState<string | undefined>(avatar);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setNextName(name);
    setNextAvatar(avatar);
    setError(null);
    setSaving(false);
  }, [open, name, avatar]);

  const save = async () => {
    const clean = nextName.trim().replace(/\s+/g, ' ').slice(0, 18);
    if (!clean) {
      setError('اكتب اسماً أولاً.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await onSave(clean, nextAvatar);
      if (res && res.ok === false) {
        setError(res.error || 'تعذّر حفظ الملف الشخصي.');
        return;
      }
      saveProfile({ name: clean, avatar: nextAvatar });
      onClose();
    } catch {
      setError('تعذّر حفظ الملف الشخصي.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="ملفي الشخصي">
      <div className="profile-form">
        <label className="field">
          <span>اسمك في اللعبة</span>
          <input
            value={nextName}
            onChange={(e) => setNextName(e.target.value)}
            maxLength={18}
            placeholder="اكتب اسمك"
            autoComplete="off"
          />
        </label>
        <AvatarPicker
          name={nextName}
          avatar={nextAvatar}
          onChange={setNextAvatar}
          disabled={saving}
          hint="تظهر صورتك بجانب اسمك لكل اللاعبين. تُحفظ على جهازك وتُستخدم في المرات القادمة."
        />
        {error && <p className="form-error">{error}</p>}
        <div className="profile-form-actions">
          <button type="button" className="btn btn-primary" onClick={save} disabled={saving || !nextName.trim()}>
            <IconCheck size={18} /> {saving ? 'جارٍ الحفظ...' : 'حفظ التعديلات'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>
            إلغاء
          </button>
        </div>
      </div>
    </Modal>
  );
}
