const PROFILE_KEY = 'said-mafia:profile:v1';

/** نفس الحد المطبّق في المحرك — data URL قصير بما يكفي للحفظ والبث. */
export const MAX_AVATAR_CHARS = 60000;

export interface Profile {
  name: string;
  avatar?: string;
}

/** وضع التطبيق الأصلي (أندرويد) يمرّر app=1 في رابط WebView. */
export function isAppMode(): boolean {
  try {
    return new URLSearchParams(location.search).get('app') === '1';
  } catch {
    return false;
  }
}

export function sanitizeAvatar(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const value = raw.trim();
  if (value.length < 16 || value.length > MAX_AVATAR_CHARS) return undefined;
  if (!/^data:image\/(?:jpeg|png|webp);base64,/i.test(value)) return undefined;
  return value;
}

export function loadProfile(): Profile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return { name: '' };
    const parsed = JSON.parse(raw);
    return {
      name: typeof parsed?.name === 'string' ? String(parsed.name).slice(0, 18) : '',
      avatar: sanitizeAvatar(parsed?.avatar),
    };
  } catch {
    return { name: '' };
  }
}

export function saveProfile(profile: Profile): void {
  try {
    const clean: Profile = {
      name: String(profile.name || '').trim().slice(0, 18),
      avatar: sanitizeAvatar(profile.avatar),
    };
    localStorage.setItem(PROFILE_KEY, JSON.stringify(clean));
  } catch { /* قد تكون مساحة التخزين ممتلئة */ }
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('تعذّر قراءة الصورة. اختر صورة أخرى.'));
    };
    image.src = url;
  });
}

/**
 * يقصّ الصورة من منتصفها إلى مربع، يصغّرها إلى 256px، ويضغطها JPEG
 * حتى تبقى ضمن حد المحرك. يعيد data URL جاهزاً للحفظ والبث.
 */
export async function imageFileToAvatar(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('اختر ملف صورة (JPG أو PNG أو WebP).');
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error('الصورة كبيرة جداً. اختر صورة أقل من 20 ميغابايت.');
  }
  const image = await loadImage(file);
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  if (!width || !height) throw new Error('الصورة غير صالحة.');

  const side = Math.min(width, height);
  const sx = Math.max(0, (width - side) / 2);
  const sy = Math.max(0, (height - side) / 2);

  const sizes = [256, 224, 192, 160];
  const qualities = [0.82, 0.7, 0.6, 0.5, 0.4];
  for (const size of sizes) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('تعذّر تجهيز الصورة على هذا الجهاز.');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, sx, sy, side, side, 0, 0, size, size);
    for (const quality of qualities) {
      const data = canvas.toDataURL('image/jpeg', quality);
      if (data.length <= MAX_AVATAR_CHARS) return data;
    }
  }
  throw new Error('تعذّر ضغط الصورة. اختر صورة أبسط أو أصغر.');
}
