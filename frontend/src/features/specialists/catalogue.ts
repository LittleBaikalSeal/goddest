// Desktop frames at 1920px before admin adjustments. Keep the portrait's natural aspect ratio.
type PortraitFrame = [x: number, y: number, width: number]

type CatalogueCard = {
  id: string
  home: { primary: PortraitFrame; secondary: PortraitFrame; mirrored?: boolean }
  showcase: PortraitFrame
  // Desktop crop of the API image, including the 32px gutters. When the source
  // has different transparent margins, match the subject rather than its canvas.
  portrait: { x: number; y: number; width: number }
  ribbonX: number
  description: string
  tags: { label: string; x: number; y: number }[]
  heading?: [string, string]
}

export const catalogue: Record<string, CatalogueCard> = {
  'Якубовская': {
    home: { primary: [759, 84, 668], secondary: [1213, 215, 558] },
    showcase: [918, 29, 735],
    id: 'c8df93f1-8680-4614-ba8b-ae848d681d5e',
    portrait: { x: 922, y: 0, width: 775 }, ribbonX: 790,
    description: 'Врач-косметолог, дерматолог, терапевт.', tags: [{ label: 'Дерматолог', x: 1444, y: 115 }, { label: 'Врач-косметолог', x: 936, y: 383 }, { label: 'Терапевт', x: 1474, y: 442 }],
  },
  'Тегерлина': {
    home: { primary: [720, 88, 811], secondary: [1208, 174, 629] },
    showcase: [858, 28, 906],
    id: '563685b3-996d-4db5-be9d-a831f369fe14',
    portrait: { x: 79, y: 5, width: 1081 }, ribbonX: 63,
    description: 'Врач-косметолог, дерматолог, терапевт.', tags: [{ label: 'Дерматолог', x: 717, y: 115 }, { label: 'Косметолог', x: 240, y: 383 }, { label: 'педиатр', x: 747, y: 442 }],
  },
  'Красноярская': {
    home: { primary: [697, 84, 969], secondary: [1180, 174, 757] },
    showcase: [800, 30, 1076],
    id: '32487652-ab61-4a0d-b07e-46478c27a970',
    portrait: { x: 823, y: 5, width: 1168 }, ribbonX: 790,
    description: 'Врач-косметолог, дерматолог, терапевт.', tags: [{ label: 'Дерматолог', x: 1444, y: 115 }, { label: 'Врач-косметолог', x: 936, y: 383 }],
  },
  'Курова': {
    home: { primary: [733, 84, 989], secondary: [1189, 208, 810] },
    showcase: [807, 40, 1110],
    id: '76473d9f-d2f8-4c5b-8cf0-353461b3f0ec',
    portrait: { x: 93, y: 14, width: 1312 }, ribbonX: 63,
    description: 'Врач-косметолог, дерматолог, терапевт.', tags: [{ label: 'Дерматолог', x: 717, y: 115 }, { label: 'Косметолог', x: 240, y: 383 }],
  },
  'Благовская': {
    home: { primary: [691, 44, 867], secondary: [1206, 182, 655] },
    showcase: [815, 38, 902],
    id: '9cf0fdf7-a093-4e6d-94be-4f4926df0baa',
    portrait: { x: 855, y: 12, width: 998 }, ribbonX: 790,
    description: 'Врач-косметолог, дерматолог.', tags: [{ label: 'Дерматолог', x: 1444, y: 115 }, { label: 'Врач-косметолог', x: 936, y: 383 }],
  },
  'Мухаметжанова': {
    home: { primary: [663, 34, 1118], secondary: [1145, 203, 889] },
    showcase: [765, 38, 1145],
    id: '1b320c72-f667-4c40-a045-fc2452b8fa01',
    portrait: { x: -31, y: 12, width: 1416 }, ribbonX: 63,
    description: 'Медицинская сестра', tags: [{ label: 'Медицинская сестра', x: 177, y: 386 }],
  },
  'Бизяева': {
    home: { primary: [567, 22, 922], secondary: [1106, 154, 705] },
    showcase: [735, 15, 960],
    id: 'd1230ebc-217b-4e43-824f-b404467c4ed6',
    portrait: { x: 677, y: -15, width: 1050 }, ribbonX: 809,
    description: 'Врач-косметолог, дерматолог, педиатр.', tags: [{ label: 'Дерматолог', x: 1463, y: 115 }, { label: 'Врач-косметолог', x: 955, y: 383 }, { label: 'Педиатр', x: 1493, y: 442 }],
  },
  'Позднякова': {
    home: { primary: [690, 45, 880], secondary: [1161, 181, 735], mirrored: true },
    showcase: [882, 34, 840],
    id: '8dc0fe00-1f0f-482c-89b7-7d82f3204ada',
    portrait: { x: -55, y: 5, width: 1297 }, ribbonX: 63,
    description: 'Косметолог-эстетист', tags: [{ label: 'Косметолог-эстетист', x: 655, y: 270 }],
  },
  'Бруква': {
    home: { primary: [632, 66, 1079], secondary: [1150, 211, 845] },
    showcase: [777, 38, 1145],
    id: '74848756-5b30-4f9d-8881-28299a2510de',
    portrait: { x: 695, y: 12, width: 1335 }, ribbonX: 809,
    description: 'Косметолог-эстетист', tags: [{ label: 'Врач-косметолог', x: 1433, y: 144 }],
    heading: ["Бруква Светлана","Александровна"],
  },
  'Бугор': {
    home: { primary: [689, 53, 928], secondary: [1213, 205, 687] },
    showcase: [835, 38, 910],
    id: 'b543e5dc-5da5-4ebd-a9fb-db95684cd7bd',
    portrait: { x: 0, y: 10, width: 1204 }, ribbonX: 63,
    description: 'Косметолог-медицинская сестра', tags: [{ label: 'Медицинская сестра', x: 177, y: 386 }, { label: 'Косметолог', x: 711, y: 528 }],
    heading: ["Нина","Васильевна Бугор"],
  },
  'Глушенкова': {
    home: { primary: [693, 36, 935], secondary: [1228, 181, 694] },
    showcase: [812, 27, 1015],
    id: '6b83c32f-5c26-403a-b7b1-756a8b2d5715',
    portrait: { x: 803, y: 0, width: 1207 }, ribbonX: 809,
    description: 'Косметолог-эстетист', tags: [{ label: 'Врач-косметолог', x: 1433, y: 144 }],
  },
  'Хасянова': {
    home: { primary: [754, 49, 803], secondary: [1255, 201, 596] },
    showcase: [918, 32, 815],
    id: '919c4e2a-5799-4ac4-866b-8dd3765dad43',
    portrait: { x: 47, y: 4, width: 1160 }, ribbonX: 63,
    description: 'Медицинская сестра', tags: [{ label: 'Медицинская сестра', x: 177, y: 386 }],
  },
  'Мударисова': {
    home: { primary: [702, 6, 808], secondary: [1242, 148, 595] },
    showcase: [833, -26, 875],
    id: '505bb1bb-b96e-42ce-83c3-f504338fbf7c',
    portrait: { x: 793, y: -66, width: 1076 }, ribbonX: 809,
    description: 'Косметолог-эстетист', tags: [{ label: 'Врач-косметолог', x: 1433, y: 144 }],
  },
  'Зайкина': {
    home: { primary: [832, 48, 744], secondary: [1300, 184, 571] },
    showcase: [979, 26, 803],
    id: '6620d969-e47d-4592-994c-0ff0c2b92e7f',
    portrait: { x: 183, y: 2, width: 1122 }, ribbonX: 63,
    description: 'Медицинская сестра', tags: [{ label: 'Медицинская сестра', x: 177, y: 386 }],
  },
  'Шейерман': {
    home: { primary: [760, 58, 810], secondary: [1240, 188, 606] },
    showcase: [904, 38, 874],
    id: '0dee2bb3-9433-4c7e-a7af-fb05ad66cb97',
    portrait: { x: 881, y: 12, width: 1019 }, ribbonX: 809,
    description: 'Косметолог-эстетист', tags: [{ label: 'Врач-косметолог', x: 1433, y: 144 }],
  },
}
