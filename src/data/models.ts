export type ModelKey = '18' | '17' | '16e' | '14';

export interface CameraSpec {
  role: string;
  spec: string;
  detail: string;
}

export interface ModelTheme {
  label: string;
  swatch: string;
  lightBg: string;
  lightBgCenter: string;
  lightBgEdge: string;
  lightInk: string;
  lightMuted: string;
  lightAccent: string;
  darkBg: string;
  darkBgCenter: string;
  darkBgEdge: string;
  darkInk: string;
  darkMuted: string;
  darkAccent: string;
  frameColor: string;
  backColor: string;
  finishType: 'pro-bar' | 'single' | 'diagonal';
  frameMetalness: number;
  frameRoughness: number;
  backRoughness: number;
  backMetalness: number;
  screenAccentA: string;
  screenAccentB: string;
}

export interface PhoneModelSpec {
  key: ModelKey;
  slug: string;
  shortName: string;
  name: string;
  tagline: string;
  colorName: string;
  url: string;
  specs: {
    layar: string;
    chip: string;
    memori: string;
    berat: string;
    tahanAir: string;
  };
  cameras: CameraSpec[];
  cameraSummary: string;
  dimensionsM: {
    width: number;
    height: number;
    depth: number;
    cornerRadius: number;
  };
  theme: ModelTheme;
}

/**
 * Exact specifications supplied by the user.
 * Do not invent prices, phone numbers, WhatsApp links, battery capacities, or unverified specs.
 */
export const PHONE_MODELS: Record<ModelKey, PhoneModelSpec> = {
  '18': {
    key: '18',
    slug: 'iphone-18-pro',
    shortName: '18 Pro',
    name: 'iPhone 18 Pro',
    tagline: 'Eksplorasi 3D lapisan bodi dan modul kamera tiga lensa.',
    colorName: 'Biru Muda',
    url: `${import.meta.env.BASE_URL}models/iphone-18-pro.glb`,
    specs: {
      layar: 'OLED 6,3" 120Hz 2622x1206',
      chip: 'A20 Pro',
      memori: '256GB-2TB',
      berat: '211 g',
      tahanAir: 'IP68',
    },
    cameras: [
      { role: 'Utama', spec: '48MP 24mm f/1.48-4.0', detail: 'Lensa utama' },
      { role: 'Ultrawide', spec: '48MP 13mm f/2.2', detail: 'Sudut ultra lebar' },
      { role: 'Tele', spec: '48MP 100mm f/2.8', detail: 'Lensa telefoto' },
      { role: 'Depan', spec: '18MP f/1.9', detail: 'Kamera depan' },
    ],
    cameraSummary: 'Tiga kamera belakang dan satu kamera depan',
    dimensionsM: {
      width: 0.0715,
      height: 0.15,
      depth: 0.00875,
      cornerRadius: 0.0112,
    },
    theme: {
      label: 'Biru Muda',
      swatch: '#8ab4d8',
      lightBg: '#d8e6f2',
      lightBgCenter: '#eef5fb',
      lightBgEdge: '#c5d8ea',
      lightInk: '#101822',
      lightMuted: '#47596b',
      lightAccent: '#1f537e',
      darkBg: '#0f1d29',
      darkBgCenter: '#1b3144',
      darkBgEdge: '#0a141d',
      darkInk: '#edf4fa',
      darkMuted: '#99aec2',
      darkAccent: '#82b9e8',
      frameColor: '#a8bfd4',
      backColor: '#c9dceb',
      finishType: 'pro-bar',
      frameMetalness: 0.88,
      frameRoughness: 0.24,
      backRoughness: 0.34,
      backMetalness: 0.12,
      screenAccentA: '#4e91c9',
      screenAccentB: '#12283d',
    },
  },
  '17': {
    key: '17',
    slug: 'iphone-17-pro',
    shortName: '17 Pro',
    name: 'iPhone 17 Pro',
    tagline: 'Eksplorasi 3D lapisan bodi dan modul kamera tiga lensa.',
    colorName: 'Oranye',
    url: `${import.meta.env.BASE_URL}models/iphone-17-pro.glb`,
    specs: {
      layar: 'OLED 6,3" 120Hz 2622x1206',
      chip: 'A19 Pro',
      memori: '256GB-1TB',
      berat: '206 g',
      tahanAir: 'IP68',
    },
    cameras: [
      { role: 'Utama', spec: '48MP 24mm f/1.78', detail: 'Lensa utama' },
      { role: 'Ultrawide', spec: '48MP 13mm f/2.2', detail: 'Sudut ultra lebar' },
      { role: 'Tele', spec: '48MP 100mm f/2.8', detail: 'Lensa telefoto' },
      { role: 'Depan', spec: '18MP f/1.9', detail: 'Kamera depan' },
    ],
    cameraSummary: 'Tiga kamera belakang dan satu kamera depan',
    dimensionsM: {
      width: 0.0715,
      height: 0.15,
      depth: 0.00875,
      cornerRadius: 0.0112,
    },
    theme: {
      label: 'Oranye',
      swatch: '#e0824a',
      lightBg: '#f5cfb3',
      lightBgCenter: '#fce7d6',
      lightBgEdge: '#e8bd9c',
      lightInk: '#1e130c',
      lightMuted: '#664836',
      lightAccent: '#a54414',
      darkBg: '#261308',
      darkBgCenter: '#3d2010',
      darkBgEdge: '#180c05',
      darkInk: '#fdf2ea',
      darkMuted: '#cca58c',
      darkAccent: '#f5985b',
      frameColor: '#d4743f',
      backColor: '#e79663',
      finishType: 'pro-bar',
      frameMetalness: 0.86,
      frameRoughness: 0.25,
      backRoughness: 0.34,
      backMetalness: 0.14,
      screenAccentA: '#eb8b4b',
      screenAccentB: '#3a1a0d',
    },
  },
  '16e': {
    key: '16e',
    slug: 'iphone-16e',
    shortName: '16e',
    name: 'iPhone 16e',
    tagline: 'Eksplorasi 3D lapisan bodi dan kamera belakang tunggal.',
    colorName: 'Putih',
    url: `${import.meta.env.BASE_URL}models/iphone-16e.glb`,
    specs: {
      layar: 'OLED 6,1" 60Hz 2532x1170',
      chip: 'A18',
      memori: '128-512GB',
      berat: '167 g',
      tahanAir: 'IP68',
    },
    cameras: [
      { role: 'Utama', spec: '48MP 26mm f/1.6', detail: 'Lensa utama' },
      { role: 'Depan', spec: '12MP f/1.9', detail: 'Kamera depan' },
    ],
    cameraSummary: 'Satu kamera belakang dan satu kamera depan',
    dimensionsM: {
      width: 0.0715,
      height: 0.1467,
      depth: 0.0078,
      cornerRadius: 0.011,
    },
    theme: {
      label: 'Putih',
      swatch: '#e8eaed',
      lightBg: '#eceef1',
      lightBgCenter: '#fafbfc',
      lightBgEdge: '#dcdfe4',
      lightInk: '#14171b',
      lightMuted: '#545c66',
      lightAccent: '#2b323b',
      darkBg: '#16181b',
      darkBgCenter: '#25292f',
      darkBgEdge: '#0e1012',
      darkInk: '#f4f5f7',
      darkMuted: '#9ea6b0',
      darkAccent: '#d6dbe1',
      frameColor: '#d0d4d9',
      backColor: '#f1f2f4',
      finishType: 'single',
      frameMetalness: 0.82,
      frameRoughness: 0.28,
      backRoughness: 0.22,
      backMetalness: 0.05,
      screenAccentA: '#cfd6df',
      screenAccentB: '#1d242d',
    },
  },
  '14': {
    key: '14',
    slug: 'iphone-14-plus',
    shortName: '14 Plus',
    name: 'iPhone 14 Plus',
    tagline: 'Eksplorasi 3D lapisan bodi dan kamera ganda diagonal.',
    colorName: 'Kuning',
    url: `${import.meta.env.BASE_URL}models/iphone-14-plus.glb`,
    specs: {
      layar: 'OLED 6,7" 60Hz 2778x1284',
      chip: 'A15 Bionic',
      memori: '128-512GB',
      berat: '203 g',
      tahanAir: 'IP68',
    },
    cameras: [
      { role: 'Utama', spec: '12MP 26mm f/1.5', detail: 'Lensa utama' },
      { role: 'Ultrawide', spec: '12MP 13mm f/2.4', detail: 'Sudut ultra lebar' },
      { role: 'Depan', spec: '12MP f/1.9', detail: 'Kamera depan' },
    ],
    cameraSummary: 'Dua kamera belakang dan satu kamera depan',
    dimensionsM: {
      width: 0.0781,
      height: 0.1608,
      depth: 0.0078,
      cornerRadius: 0.0118,
    },
    theme: {
      label: 'Kuning',
      swatch: '#e8d264',
      lightBg: '#f5ebb4',
      lightBgCenter: '#fcf6d6',
      lightBgEdge: '#e8daa0',
      lightInk: '#1c1809',
      lightMuted: '#605630',
      lightAccent: '#785e08',
      darkBg: '#241f07',
      darkBgCenter: '#38300e',
      darkBgEdge: '#171404',
      darkInk: '#fbf6e0',
      darkMuted: '#c5b884',
      darkAccent: '#ebd059',
      frameColor: '#e2cf6e',
      backColor: '#f3e595',
      finishType: 'diagonal',
      frameMetalness: 0.8,
      frameRoughness: 0.28,
      backRoughness: 0.14,
      backMetalness: 0.06,
      screenAccentA: '#e8cf62',
      screenAccentB: '#2b240b',
    },
  },
};

export const MODEL_ORDER: ModelKey[] = ['18', '17', '16e', '14'];

export const SECTION_INFO = [
  { id: 'hero', index: '01', label: 'Hero' },
  { id: 'specs', index: '02', label: 'Spesifikasi' },
  { id: 'explode-phone', index: '03', label: 'Bongkar HP' },
  { id: 'explode-camera', index: '04', label: 'Bongkar Kamera' },
  { id: 'reassemble', index: '05', label: 'Rakit Kembali' },
] as const;

export const EXPLODE_CALLOUTS = [
  { id: 'screen', title: 'Layar', subtitle: 'Screen / Front_Screen', note: 'Panel OLED' },
  { id: 'frontGlass', title: 'Kaca Depan', subtitle: 'Front_*', note: 'Lapisan luar + bezel' },
  { id: 'frame', title: 'Rangka', subtitle: 'Side_*', note: 'Bodi, tombol & port' },
  { id: 'internals', title: 'Baterai & Papan Mesin', subtitle: 'Ilustrasi', note: 'Komponen internal ilustratif', isIllustration: true },
  { id: 'backPanel', title: 'Kaca Belakang', subtitle: 'Back_Panel', note: 'Penutup & modul kamera' },
] as const;

export const CAMERA_LAYER_INFO = [
  { id: 'glass', name: 'Kaca Pelindung', code: 'Back_Cam_Glass' },
  { id: 'edge', name: 'Cincin Tepi', code: 'Back_Cam_Edge' },
  { id: 'outer', name: 'Rumah Luar', code: 'Back_Cam_Outer' },
  { id: 'lens', name: 'Elemen Lensa', code: 'Back_Cam_Lens' },
  { id: 'aperture', name: 'Bukaan & Rongga', code: 'Back_Cam_Aperture / Black' },
] as const;
