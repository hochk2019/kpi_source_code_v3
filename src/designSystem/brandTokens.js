export const BRAND_STORAGE_KEY = 'kpi_brand_preference_v1';

export const DEFAULT_BRAND = 'golden';



const BRAND_PRESETS = {

  golden: {

    label: 'Golden Logistics',

    description: 'Tông vàng cam theo nhận diện hiện tại',

    palette: {

      50: '#fffbeb',

      100: '#fef3c7',

      200: '#fde68a',

      300: '#fcd34d',

      400: '#fbbf24',

      500: '#f59e0b',

      600: '#d97706',

      700: '#b45309',

      800: '#92400e',

      900: '#78350f',

    },

    onAccent: '#451a03',

    gradient: 'linear-gradient(135deg, #f59e0b 0%, #fbbf24 52%, #d97706 100%)',

  },

  ocean: {

    label: 'OCEAN BLUE',

    description: 'Tông xanh biển cho các chiến dịch đặc biệt',

    palette: {

      50: '#eff6ff',

      100: '#dbeafe',

      200: '#bfdbfe',

      300: '#93c5fd',

      400: '#60a5fa',

      500: '#3b82f6',

      600: '#2563eb',

      700: '#1d4ed8',

      800: '#1e40af',

      900: '#1e3a8a',

    },

    onAccent: '#020617',

    gradient: 'linear-gradient(135deg, #2563eb 0%, #3b82f6 50%, #0ea5e9 100%)',

  },

  forest: {

    label: 'Forest Emerald',

    description: 'Tông xanh ngọc nhấn mạnh thông điệp “xanh hoá logistics”',

    palette: {

      50: '#ecfdf5',

      100: '#d1fae5',

      200: '#a7f3d0',

      300: '#6ee7b7',

      400: '#34d399',

      500: '#10b981',

      600: '#059669',

      700: '#047857',

      800: '#065f46',

      900: '#064e3b',

    },

    onAccent: '#052e16',

    gradient: 'linear-gradient(135deg, #059669 0%, #10b981 48%, #34d399 100%)',

  },

};



export function getBrandOptions() {

  return Object.entries(BRAND_PRESETS).map(([value, preset]) => ({

    value,

    label: preset.label,

    description: preset.description,

    preview: preset.palette[500],

    gradient: preset.gradient,

  }));

}



export function sanitizeBrandName(value, fallback = DEFAULT_BRAND) {

  if (typeof value !== 'string') return fallback;

  const normalized = value.trim().toLowerCase();

  if (BRAND_PRESETS[normalized]) {

    return normalized;

  }

  return fallback;

}



export function loadStoredBrand() {

  if (typeof window === 'undefined') return null;

  try {

    const raw = window.localStorage.getItem(BRAND_STORAGE_KEY);

    if (!raw) return null;

    return sanitizeBrandName(raw, null);

  } catch {

    return null;

  }

}



const INLINE_BRAND_OVERRIDES = [
  '--brand-50',
  '--brand-100',
  '--brand-200',
  '--brand-300',
  '--brand-400',
  '--brand-500',
  '--brand-600',
  '--brand-700',
  '--brand-800',
  '--brand-900',
  '--brand-on-500',
  '--brand-ring',
  '--brand-gradient',
  '--ds-on-accent',
  '--ds-accent',
  '--ds-accent-strong',
  '--ds-accent-soft',
  '--ds-accent-muted',
  '--ds-accent-ring',
];

// Bảng màu Golden / Ocean / Forest đã bỏ. Màu nhấn nằm trong App.css.
// Hàm này chỉ gỡ giá trị inline cũ để lần tải sau không còn vàng cam đè lên xanh hệ thống.
export function applyBrandTokens(_brandName, _theme, root = typeof document !== 'undefined' ? document.documentElement : null) {

  if (!root?.style?.removeProperty) return;

  for (const name of INLINE_BRAND_OVERRIDES) {
    root.style.removeProperty(name);
  }

  if (root.dataset) delete root.dataset.brand;

}
