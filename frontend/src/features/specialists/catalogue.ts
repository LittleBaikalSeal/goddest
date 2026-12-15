// Coordinates in the 1920 × 1080 artwork, including the 32 px outer gutters.
export type CatalogueCard = {
  portrait: { x: number; y: number; width: number }
  ribbonX: number
  description: string
  tags: { label: string; x: number; y: number }[]
  heading?: [string, string]
}

export const catalogue: Record<string, CatalogueCard> = {
  'Якубовская': {
    portrait: { x: 922, y: 0, width: 775 }, ribbonX: 790,
    description: 'Врач-косметолог, дерматолог, терапевт.', tags: [{ label: 'Дерматолог', x: 1444, y: 115 }, { label: 'Врач-косметолог', x: 936, y: 383 }, { label: 'Терапевт', x: 1474, y: 442 }],
  },
  'Тегерлина': {
    portrait: { x: 79, y: 0, width: 1081 }, ribbonX: 63,
    description: 'Врач-косметолог, дерматолог, терапевт.', tags: [{ label: 'Дерматолог', x: 717, y: 115 }, { label: 'Косметолог', x: 240, y: 383 }, { label: 'педиатр', x: 747, y: 442 }],
  },
  'Красноярская': {
    portrait: { x: 823, y: 0, width: 1168 }, ribbonX: 790,
    description: 'Врач-косметолог, дерматолог, терапевт.', tags: [{ label: 'Дерматолог', x: 1444, y: 115 }, { label: 'Врач-косметолог', x: 936, y: 383 }],
  },
  'Курова': {
    portrait: { x: 93, y: 13, width: 1312 }, ribbonX: 63,
    description: 'Врач-косметолог, дерматолог, терапевт.', tags: [{ label: 'Дерматолог', x: 717, y: 115 }, { label: 'Косметолог', x: 240, y: 383 }],
  },
  'Благовская': {
    portrait: { x: 855, y: 0, width: 998 }, ribbonX: 790,
    description: 'Врач-косметолог, дерматолог.', tags: [{ label: 'Дерматолог', x: 1444, y: 115 }, { label: 'Врач-косметолог', x: 936, y: 383 }],
  },
  'Мухаметжанова': {
    portrait: { x: -31, y: 13, width: 1416 }, ribbonX: 63,
    description: 'Медицинская сестра', tags: [{ label: 'Медицинская сестра', x: 177, y: 386 }],
  },
  'Бизяева': {
    portrait: { x: 677, y: -30, width: 1050 }, ribbonX: 809,
    description: 'Врач-косметолог, дерматолог, педиатр.', tags: [{ label: 'Дерматолог', x: 1463, y: 115 }, { label: 'Врач-косметолог', x: 955, y: 383 }, { label: 'Педиатр', x: 1493, y: 442 }],
  },
  'Позднякова': {
    portrait: { x: -55, y: 0, width: 1297 }, ribbonX: 63,
    description: 'Косметолог-эстетист', tags: [{ label: 'Косметолог-эстетист', x: 655, y: 270 }],
  },
  'Бруква': {
    portrait: { x: 695, y: 0, width: 1335 }, ribbonX: 809,
    description: 'Косметолог-эстетист', tags: [{ label: 'Врач-косметолог', x: 1433, y: 144 }],
    heading: ["Бруква Светлана","Александровна"],
  },
  'Бугор': {
    portrait: { x: 0, y: 13, width: 1204 }, ribbonX: 63,
    description: 'Косметолог-медицинская сестра', tags: [{ label: 'Медицинская сестра', x: 177, y: 386 }, { label: 'Косметолог', x: 711, y: 528 }],
    heading: ["Нина","Васильевна Бугор"],
  },
  'Глушенкова': {
    portrait: { x: 803, y: -26, width: 1207 }, ribbonX: 809,
    description: 'Косметолог-эстетист', tags: [{ label: 'Врач-косметолог', x: 1433, y: 144 }],
  },
  'Хасянова': {
    portrait: { x: 47, y: 0, width: 1160 }, ribbonX: 63,
    description: 'Медицинская сестра', tags: [{ label: 'Медицинская сестра', x: 177, y: 386 }],
  },
  'Мударисова': {
    portrait: { x: 545, y: -68, width: 1575 }, ribbonX: 809,
    description: 'Косметолог-эстетист', tags: [{ label: 'Врач-косметолог', x: 1433, y: 144 }],
  },
  'Зайкина': {
    portrait: { x: -47, y: -30, width: 1347 }, ribbonX: 63,
    description: 'Медицинская сестра', tags: [{ label: 'Медицинская сестра', x: 177, y: 386 }],
  },
  'Шейерман': {
    portrait: { x: 867, y: -210, width: 1047 }, ribbonX: 809,
    description: 'Косметолог-эстетист', tags: [{ label: 'Врач-косметолог', x: 1433, y: 144 }],
  },
}
