// Coordinates in the reviewed workbook → source keys in the previous imports.
// A shared placement refers to an existing rate, never to its medical code.
const legacy = 'demo:2026-12-25:'
export const version = 'customer:2026-12-01:'
export const itemKey = id => typeof id === 'number' ? legacy + 'row:' + id : 'service:' + id
export function categoryKey(id) {
  if (typeof id === 'number') return legacy + 'category:' + id
  if (/^s\d+$/.test(id)) return legacy + 'section:' + id.slice(1)
  if (['alex','diode'].includes(id)) return legacy + id
  if (['epigenetics','cleansing','consultations'].includes(id)) return 'service:' + id
  return version + id
}

// Header, category, new title (if needed), parent of a new category.
export const groups = [
  [2,'consultations','Консультации и диагностика'], [15,'diagnostics','ИИ-диагностика','consultations'],
  [22,'anesthesia','Анестезия'], [26,239], [51,'extras','Доплаты'], [52,389], [97,'prefillers','Биорепарация — префиллеры 11 точек красоты'],
  [103,'pdrn','PDRN'], [116,'eyes','Инъекции для глаз'], [117,'swelling','От отёков и грыж','eyes'],
  [126,'lifting','Омоложение и лифтинг','eyes'], [133,'intimate','Интимное омоложение'],
  [141,648], [146,673], [177,943,'Лечение волос — мезопрепараты по волосам'], [184,974],
  [201,1082], [218,1171], [226,1220], [231,842], [239,867], [240,'s867'], [253,'s929'],
  [255,1251], [255,'s1251'], [290,'s1442'], [294,'epigenetics'], [302,'cleansing'],
  [314,1566], [315,'s1566'], [328,'s1655'], [336,'ipl','Фотоомоложение IPLASER',1566],
  [344,'s1702'], [356,3129], [359,'s1776'], [363,'s1799'], [374,'s1857'],
  [384,1918], [385,'s1918'], [385,2028], [394,2069], [403,2147],
  [417,2225,'Массаж тела — женский'], [455,2439], [469,2511],
  [479,2711], [479,'alex'], [480,'s2711'], [502,'s2840'], [508,'s2875'], [530,'s3005'],
  [536,'diode'], [536,'s3040'], [547,'s3092'], [553,2559], [570,'couples','СПА для двоих',2559],
  [577,2626], [582,2645], [593,'acneInjections','Инъекции от акне'],
]

const range = (start, end) => Array.from({ length: end - start + 1 }, (_, i) => start + i)
const ids = new Map()
function match(start, ...keys) {
  keys.forEach((value,i) => { if (value) ids.set(start+i,itemKey(value)) })
}
match(5,'integrative','initial-yakubovskaya','follow-up-yakubovskaya','online-integrative','expert',
  'cosmetologist-integrative','initial','follow-up','cosmetologist','massage')
match(27,12,11,...range(13,17),19,18,21,20,...range(22,30),...range(32,35))
match(53,...range(36,50),52,51,...range(53,70),72,71,...range(73,79))
match(98,39,46,47)
match(115,65)
match(118,36,null,65,84)
match(124,135,136,null,50,null,65,null,null,84)
match(135,52)
match(142,81,82)
match(147,90,null,107,108,105,106,89,null,67)
match(159,103)
match(163,...range(85,88),...range(93,101))
match(178,...range(122,125),57,58)
match(186,...range(128,142))
match(203,143,null,...range(144,156))
match(219,...range(157,163))
match(227,...range(164,167))
match(233,111)
match(238,109)
match(241,112)
match(246,115)
match(250,113,114)
match(254,121)
match(256,...range(168,176),null,...range(177,200))
match(291,201,202)
match(295,204,'8af6cb80-f2de-4141-a4ab-4445e70ea03e',...range(206,210))
match(304,'565ef20f-95bb-4472-8858-5799a8ea7c12',212,213,'dd0fede8-acfe-448f-9dc6-1ab6bb02a74c',215,216,217,218)
match(316,229,227,228,232,222,230,224,null,223,219)
match(329,239,235,236,237,238,233,234)
match(345,240,246,241,242,243,244,...range(247,251))
match(357,477,476)
match(360,...range(252,254))
match(364,257,259,258,263,262,261,256,260,null,255)
match(375,265,266,264,268,269,267,270,271,272)
match(386,273,295,null,274,275,276,277)
match(396,...range(300,306))
match(404,...range(314,325))
match(418,...range(326,360))
match(456,...range(361,371))
match(470,...range(372,378))
match(481,422,412,414,413,415,430,410,411,416,417,418,419,420,421,...range(423,429))
match(503,...range(431,435))
match(509,...range(436,456))
match(531,...range(457,461))
match(539,...range(462,469))
match(548,...range(470,474))
match(555,381,382,380,379,384,386,385,388,389,387,null,390,394)
match(571,383,391,392,393,395)
match(578,...range(396,399))
match(583,...range(400,409))

// Same products and volumes in multiple sections of the main sheet.
const shared = new Map([[122,108],[123,113],[130,113],[161,131],[185,119]])
export const mainKey = row => ids.get(row) ?? version + 'row:' + (shared.get(row) ?? row)
export const skipped = [41,43]
export const mirrors = new Map([[386,294],[389,296],[391,298],[392,299]])

// Specialty sheets reuse the same items. Only three additional rates are unique to acne.
const consult = {3:5,4:9,5:10,7:16,8:17,9:18}
export const acne = {...consult,11:80,12:104,13:105,14:106,15:69,16:68,17:593,18:594,19:74,20:75,
  21:595,23:142,24:143,25:144,27:257,28:259,29:258,30:262,31:263,32:295,33:299,35:357,36:358,
  38:142,39:143,40:144}
export const hair = {...consult,11:178,12:179,13:180,14:181,15:74,16:75,17:105,18:106,19:65,
  20:107,21:108,22:109,23:110,24:111,25:112,27:142,28:143,29:144,30:145}
