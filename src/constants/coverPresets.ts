import botanicalCodexImg from '../assets/images/cover_botanical_codex_1794863581836.jpg';
import celestialAstrolabeImg from '../assets/images/cover_celestial_astrolabe_1794863580628.jpg';
import classicalMeditationsImg from '../assets/images/cover_classical_meditations_1794887191263.jpg';
import crimsonLanternImg from '../assets/images/cover_crimson_lantern_1794863579736.jpg';
import glassObservatoryImg from '../assets/images/cover_glass_observatory_1794887192541.jpg';
import mistClocktowerImg from '../assets/images/cover_mist_clocktower_1794887190298.jpg';
import pinewindSwordImg from '../assets/images/cover_pinewind_sword_1794887190431.jpg';
import rainTilesImg from '../assets/images/cover_rain_tiles_1794887190158.jpg';
import winterHarborImg from '../assets/images/cover_winter_harbor_1794863579517.jpg';
import winterTeahouseImg from '../assets/images/cover_winter_teahouse_1794887191632.jpg';

export interface CoverPresetItem {
  token: string;
  label: string;
  src: string;
  accentBg: string;
}

export const COVER_PRESETS: CoverPresetItem[] = [
  {
    token: 'preset:crimson-lantern',
    label: 'Crimson Lantern',
    src: crimsonLanternImg,
    accentBg: 'from-rose-900 to-stone-900',
  },
  {
    token: 'preset:celestial-astrolabe',
    label: 'Celestial Astrolabe',
    src: celestialAstrolabeImg,
    accentBg: 'from-indigo-950 to-slate-900',
  },
  {
    token: 'preset:winter-harbor',
    label: 'Winter Harbor',
    src: winterHarborImg,
    accentBg: 'from-slate-800 to-stone-900',
  },
  {
    token: 'preset:botanical-codex',
    label: 'Botanical Codex',
    src: botanicalCodexImg,
    accentBg: 'from-emerald-950 to-stone-900',
  },
];

const EXTRA_BOOK_PRESETS: Record<string, string> = {
  'preset:rain-tiles': rainTilesImg,
  'preset:mist-clocktower': mistClocktowerImg,
  'preset:pinewind-sword': pinewindSwordImg,
  'preset:winter-teahouse': winterTeahouseImg,
  'preset:classical-meditations': classicalMeditationsImg,
  'preset:glass-observatory': glassObservatoryImg,
};

const PRESET_MAP = new Map<string, string>([
  ...COVER_PRESETS.map((p): [string, string] => [p.token, p.src]),
  ...Object.entries(EXTRA_BOOK_PRESETS),
]);

export function resolveCoverArtUrl(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (PRESET_MAP.has(trimmed)) {
    return PRESET_MAP.get(trimmed) ?? null;
  }
  return trimmed;
}
