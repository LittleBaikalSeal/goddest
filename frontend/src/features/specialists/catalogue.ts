// Coordinates in the 1920 × 1080 artwork, including the 32 px outer gutters.
type CatalogueCard = {
  id: string
  portrait: { x: number; y: number; width: number }
  ribbonX: number
  description: string
  tags: { label: string; x: number; y: number }[]
  heading?: [string, string]
}

export const catalogue: Record<string, CatalogueCard> = {
  'Якубовская': {
    id: 'c8df93f1-8680-4614-ba8b-ae848d681d5e',
    portrait: { x: 922, y: 0, width: 775 }, ribbonX: 790,
    description: 'Врач-косметолог, дерматолог, терапевт.', tags: [{ label: 'Дерматолог', x: 1444, y: 115 }, { label: 'Врач-косметолог', x: 936, y: 383 }, { label: 'Терапевт', x: 1474, y: 442 }],
  },
  'Тегерлина': {
    id: '563685b3-996d-4db5-be9d-a831f369fe14',
    portrait: { x: 79, y: 0, width: 1081 }, ribbonX: 63,
    description: 'Врач-косметолог, дерматолог, терапевт.', tags: [{ label: 'Дерматолог', x: 717, y: 115 }, { label: 'Косметолог', x: 240, y: 383 }, { label: 'педиатр', x: 747, y: 442 }],
  },
  'Красноярская': {
    id: '32487652-ab61-4a0d-b07e-46478c27a970',
    portrait: { x: 823, y: 0, width: 1168 }, ribbonX: 790,
    description: 'Врач-косметолог, дерматолог, терапевт.', tags: [{ label: 'Дерматолог', x: 1444, y: 115 }, { label: 'Врач-косметолог', x: 936, y: 383 }],
  },
  'Курова': {
    id: '76473d9f-d2f8-4c5b-8cf0-353461b3f0ec',
    portrait: { x: 93, y: 13, width: 1312 }, ribbonX: 63,
    description: 'Врач-косметолог, дерматолог, терапевт.', tags: [{ label: 'Дерматолог', x: 717, y: 115 }, { label: 'Косметолог', x: 240, y: 383 }],
  },
  'Благовская': {
    id: '9cf0fdf7-a093-4e6d-94be-4f4926df0baa',
    portrait: { x: 855, y: 0, width: 998 }, ribbonX: 790,
    description: 'Врач-косметолог, дерматолог.', tags: [{ label: 'Дерматолог', x: 1444, y: 115 }, { label: 'Врач-косметолог', x: 936, y: 383 }],
  },
  'Мухаметжанова': {
    id: '1b320c72-f667-4c40-a045-fc2452b8fa01',
    portrait: { x: -31, y: 13, width: 1416 }, ribbonX: 63,
    description: 'Медицинская сестра', tags: [{ label: 'Медицинская сестра', x: 177, y: 386 }],
  },
  'Бизяева': {
    id: 'd1230ebc-217b-4e43-824f-b404467c4ed6',
    portrait: { x: 677, y: -30, width: 1050 }, ribbonX: 809,
    description: 'Врач-косметолог, дерматолог, педиатр.', tags: [{ label: 'Дерматолог', x: 1463, y: 115 }, { label: 'Врач-косметолог', x: 955, y: 383 }, { label: 'Педиатр', x: 1493, y: 442 }],
  },
  'Позднякова': {
    id: '8dc0fe00-1f0f-482c-89b7-7d82f3204ada',
    portrait: { x: -55, y: 0, width: 1297 }, ribbonX: 63,
    description: 'Косметолог-эстетист', tags: [{ label: 'Косметолог-эстетист', x: 655, y: 270 }],
  },
  'Бруква': {
    id: '74848756-5b30-4f9d-8881-28299a2510de',
    portrait: { x: 695, y: 0, width: 1335 }, ribbonX: 809,
    description: 'Косметолог-эстетист', tags: [{ label: 'Врач-косметолог', x: 1433, y: 144 }],
    heading: ["Бруква Светлана","Александровна"],
  },
  'Бугор': {
    id: 'b543e5dc-5da5-4ebd-a9fb-db95684cd7bd',
    portrait: { x: 0, y: 13, width: 1204 }, ribbonX: 63,
    description: 'Косметолог-медицинская сестра', tags: [{ label: 'Медицинская сестра', x: 177, y: 386 }, { label: 'Косметолог', x: 711, y: 528 }],
    heading: ["Нина","Васильевна Бугор"],
  },
  'Глушенкова': {
    id: '6b83c32f-5c26-403a-b7b1-756a8b2d5715',
    portrait: { x: 803, y: -26, width: 1207 }, ribbonX: 809,
    description: 'Косметолог-эстетист', tags: [{ label: 'Врач-косметолог', x: 1433, y: 144 }],
  },
  'Хасянова': {
    id: '919c4e2a-5799-4ac4-866b-8dd3765dad43',
    portrait: { x: 47, y: 0, width: 1160 }, ribbonX: 63,
    description: 'Медицинская сестра', tags: [{ label: 'Медицинская сестра', x: 177, y: 386 }],
  },
  'Мударисова': {
    id: '505bb1bb-b96e-42ce-83c3-f504338fbf7c',
    portrait: { x: 545, y: -68, width: 1575 }, ribbonX: 809,
    description: 'Косметолог-эстетист', tags: [{ label: 'Врач-косметолог', x: 1433, y: 144 }],
  },
  'Зайкина': {
    id: '6620d969-e47d-4592-994c-0ff0c2b92e7f',
    portrait: { x: -47, y: -30, width: 1347 }, ribbonX: 63,
    description: 'Медицинская сестра', tags: [{ label: 'Медицинская сестра', x: 177, y: 386 }],
  },
  'Шейерман': {
    id: '0dee2bb3-9433-4c7e-a7af-fb05ad66cb97',
    portrait: { x: 867, y: -210, width: 1047 }, ribbonX: 809,
    description: 'Косметолог-эстетист', tags: [{ label: 'Врач-косметолог', x: 1433, y: 144 }],
  },
}
