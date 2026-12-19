import { MarkupLibraryItem } from '../types/whiteboard';

export const BUILTIN_MARKUP_LIBRARY: MarkupLibraryItem[] = [
  {
    id: 'stem_plant_cell',
    title: 'Labeled Plant Cell',
    category: 'STEM',
    tags: ['biology', 'cell', 'organelles', 'science'],
    type: 'diagram',
    width: 340,
    height: 250,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 340 250">
      <rect x="14" y="14" width="312" height="222" rx="28" fill="#ecfdf5" stroke="#059669" stroke-width="6"/>
      <rect x="26" y="26" width="288" height="198" rx="20" fill="#d1fae5" stroke="#10b981" stroke-width="2" stroke-dasharray="6 4"/>
      <ellipse cx="145" cy="135" rx="76" ry="52" fill="#bae6fd" stroke="#0284c7" stroke-width="2.5"/>
      <text x="145" y="139" text-anchor="middle" font-family="DM Sans, sans-serif" font-size="12" font-weight="600" fill="#0369a1">Central Vacuole</text>
      <circle cx="254" cy="96" r="34" fill="#ddd6fe" stroke="#6d28d9" stroke-width="2.5"/>
      <circle cx="254" cy="96" r="11" fill="#7c3aed"/>
      <text x="254" y="146" text-anchor="middle" font-family="DM Sans, sans-serif" font-size="11" font-weight="600" fill="#5b21b6">Nucleus</text>
      <ellipse cx="82" cy="64" rx="22" ry="11" fill="#22c55e" stroke="#15803d" stroke-width="2"/>
      <ellipse cx="250" cy="184" rx="22" ry="11" fill="#22c55e" stroke="#15803d" stroke-width="2"/>
      <text x="82" y="46" text-anchor="middle" font-family="DM Sans, sans-serif" font-size="10" fill="#166534">Chloroplast</text>
      <ellipse cx="78" cy="192" rx="20" ry="10" fill="#fed7aa" stroke="#ea580c" stroke-width="2"/>
      <text x="142" y="196" font-family="DM Sans, sans-serif" font-size="10" fill="#9a3412">Mitochondrion</text>
      <text x="170" y="244" text-anchor="middle" font-family="DM Sans, sans-serif" font-size="11" font-weight="600" fill="#065f46">Cell Wall &amp; Plasma Membrane</text>
    </svg>`,
  },
  {
    id: 'stem_bohr_atom',
    title: 'Carbon-12 Bohr Model',
    category: 'STEM',
    tags: ['chemistry', 'atom', 'physics', 'orbitals'],
    type: 'diagram',
    width: 280,
    height: 280,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 280">
      <rect width="280" height="280" rx="14" fill="#ffffff" stroke="#e2e8f0" stroke-width="2"/>
      <circle cx="140" cy="140" r="98" fill="none" stroke="#94a3b8" stroke-width="2" stroke-dasharray="5 4"/>
      <circle cx="140" cy="140" r="56" fill="none" stroke="#64748b" stroke-width="2"/>
      <circle cx="140" cy="140" r="24" fill="#2563eb" stroke="#1d4ed8" stroke-width="2"/>
      <text x="140" y="144" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="11" font-weight="600" fill="#ffffff">6p+ 6n</text>
      <circle cx="140" cy="84" r="7" fill="#0ea5e9"/><circle cx="140" cy="196" r="7" fill="#0ea5e9"/>
      <circle cx="140" cy="42" r="7" fill="#0284c7"/><circle cx="140" cy="238" r="7" fill="#0284c7"/>
      <circle cx="42" cy="140" r="7" fill="#0284c7"/><circle cx="238" cy="140" r="7" fill="#0284c7"/>
      <text x="140" y="266" text-anchor="middle" font-family="DM Sans, sans-serif" font-size="12" font-weight="600" fill="#0f172a">Carbon-12 (2, 4 Valence)</text>
    </svg>`,
  },
  {
    id: 'stem_fbd_incline',
    title: 'Inclined Plane Free-Body Diagram',
    category: 'STEM',
    tags: ['physics', 'mechanics', 'vectors', 'forces'],
    type: 'diagram',
    width: 340,
    height: 230,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 340 230">
      <rect width="340" height="230" rx="12" fill="#f8fafc" stroke="#cbd5e1" stroke-width="2"/>
      <polygon points="36,195 296,195 296,65" fill="#e2e8f0" stroke="#475569" stroke-width="2.5"/>
      <g transform="translate(175 125) rotate(-26.5)">
        <rect x="-26" y="-26" width="52" height="26" fill="#dbeafe" stroke="#2563eb" stroke-width="2.5"/>
        <line x1="0" y1="-13" x2="0" y2="-70" stroke="#059669" stroke-width="3"/>
        <polygon points="0,-76 -6,-64 6,-64" fill="#059669"/>
        <text x="10" y="-58" font-family="DM Sans, sans-serif" font-size="12" font-weight="700" fill="#059669">N</text>
        <line x1="0" y1="-13" x2="62" y2="-13" stroke="#d97706" stroke-width="3"/>
        <polygon points="68,-13 56,-19 56,-7" fill="#d97706"/>
        <text x="54" y="-22" font-family="DM Sans, sans-serif" font-size="12" font-weight="700" fill="#d97706">f_s</text>
      </g>
      <line x1="170" y1="114" x2="170" y2="184" stroke="#dc2626" stroke-width="3"/>
      <polygon points="170,190 164,178 176,178" fill="#dc2626"/>
      <text x="180" y="182" font-family="DM Sans, sans-serif" font-size="12" font-weight="700" fill="#dc2626">mg</text>
      <text x="84" y="186" font-family="IBM Plex Mono, monospace" font-size="12" fill="#334155">θ = 26.6°</text>
    </svg>`,
  },
  {
    id: 'stem_rlc_circuit',
    title: 'Series RLC Circuit Schematic',
    category: 'STEM',
    tags: ['electronics', 'physics', 'circuit', 'engineering'],
    type: 'diagram',
    width: 340,
    height: 200,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 340 200">
      <rect width="340" height="200" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
      <path d="M48 156 L48 112 M48 80 L48 44 L106 44 L114 32 L126 56 L138 32 L150 56 L162 44 L196 44" fill="none" stroke="#0f172a" stroke-width="2.5"/>
      <path d="M196 44 C202 28, 214 28, 220 44 C226 28, 238 28, 244 44 C250 28, 262 28, 268 44 L292 44 L292 88" fill="none" stroke="#0f172a" stroke-width="2.5"/>
      <line x1="274" y1="88" x2="310" y2="88" stroke="#0f172a" stroke-width="3"/>
      <line x1="274" y1="104" x2="310" y2="104" stroke="#0f172a" stroke-width="3"/>
      <path d="M292 104 L292 156 L48 156" fill="none" stroke="#0f172a" stroke-width="2.5"/>
      <circle cx="48" cy="96" r="16" fill="#eff6ff" stroke="#2563eb" stroke-width="2.5"/>
      <path d="M39 96 Q44 88 48 96 T57 96" fill="none" stroke="#2563eb" stroke-width="2"/>
      <text x="136" y="24" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="12" font-weight="600" fill="#0f172a">R</text>
      <text x="232" y="24" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="12" font-weight="600" fill="#0f172a">L</text>
      <text x="318" y="100" font-family="IBM Plex Mono, monospace" font-size="12" font-weight="600" fill="#0f172a">C</text>
      <text x="22" y="100" font-family="IBM Plex Mono, monospace" font-size="11" fill="#2563eb">V</text>
    </svg>`,
  },
  {
    id: 'stem_unit_circle',
    title: 'Trigonometry Unit Circle',
    category: 'STEM',
    tags: ['math', 'trigonometry', 'angles', 'geometry'],
    type: 'diagram',
    width: 280,
    height: 280,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 280">
      <rect width="280" height="280" rx="12" fill="#ffffff" stroke="#e2e8f0" stroke-width="2"/>
      <line x1="20" y1="140" x2="260" y2="140" stroke="#94a3b8" stroke-width="1.5"/>
      <line x1="140" y1="20" x2="140" y2="260" stroke="#94a3b8" stroke-width="1.5"/>
      <circle cx="140" cy="140" r="92" fill="none" stroke="#2563eb" stroke-width="2.5"/>
      <line x1="140" y1="140" x2="205" y2="75" stroke="#dc2626" stroke-width="2.5"/>
      <line x1="205" y1="75" x2="205" y2="140" stroke="#059669" stroke-width="2" stroke-dasharray="4 3"/>
      <circle cx="205" cy="75" r="5" fill="#dc2626"/>
      <text x="212" y="68" font-family="IBM Plex Mono, monospace" font-size="11" fill="#0f172a">(cos θ, sin θ)</text>
      <text x="160" y="132" font-family="IBM Plex Mono, monospace" font-size="11" fill="#dc2626">45°</text>
      <text x="236" y="154" font-family="IBM Plex Mono, monospace" font-size="11" fill="#475569">1</text>
      <text x="146" y="38" font-family="IBM Plex Mono, monospace" font-size="11" fill="#475569">i / y</text>
    </svg>`,
  },
  {
    id: 'eng_north_arrow',
    title: 'Architectural North & Section Tag',
    category: 'Engineering',
    tags: ['blueprint', 'cad', 'architecture', 'takeoff'],
    type: 'diagram',
    width: 180,
    height: 180,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180">
      <circle cx="90" cy="90" r="64" fill="#ffffff" stroke="#0f172a" stroke-width="3"/>
      <polygon points="90,26 112,90 90,78 68,90" fill="#0f172a"/>
      <line x1="26" y1="90" x2="154" y2="90" stroke="#0f172a" stroke-width="2"/>
      <line x1="90" y1="26" x2="90" y2="154" stroke="#0f172a" stroke-width="2"/>
      <text x="90" y="138" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="22" font-weight="700" fill="#0f172a">N</text>
    </svg>`,
  },
  {
    id: 'stamp_approved',
    title: 'APPROVED Stamp',
    category: 'Stamp',
    tags: ['review', 'grading', 'status'],
    type: 'diagram',
    width: 190,
    height: 64,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 190 64">
      <rect x="4" y="4" width="182" height="56" rx="8" fill="#ecfdf5" stroke="#059669" stroke-width="3.5"/>
      <rect x="10" y="10" width="170" height="44" rx="4" fill="none" stroke="#059669" stroke-width="1" stroke-dasharray="4 3"/>
      <text x="95" y="40" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="22" font-weight="700" letter-spacing="3" fill="#059669">APPROVED</text>
    </svg>`,
  },
  {
    id: 'stamp_exam_key',
    title: 'EXAM KEY Stamp',
    category: 'Stamp',
    tags: ['teaching', 'exam', 'review'],
    type: 'diagram',
    width: 190,
    height: 64,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 190 64">
      <rect x="4" y="4" width="182" height="56" rx="8" fill="#eff6ff" stroke="#2563eb" stroke-width="3.5"/>
      <text x="95" y="40" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="21" font-weight="700" letter-spacing="2.5" fill="#1d4ed8">EXAM KEY</text>
    </svg>`,
  },
  {
    id: 'stamp_revised',
    title: 'REVISE / CHECK Stamp',
    category: 'Stamp',
    tags: ['review', 'redline', 'engineering'],
    type: 'diagram',
    width: 190,
    height: 64,
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 190 64">
      <rect x="4" y="4" width="182" height="56" rx="8" fill="#fef2f2" stroke="#dc2626" stroke-width="3.5"/>
      <text x="95" y="40" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="20" font-weight="700" letter-spacing="2.5" fill="#dc2626">REVISE</text>
    </svg>`,
  },
];
