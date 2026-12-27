import type { Lang } from "./rust";

/** Русские названия часто используемых предметов (остальные показываются на английском). */
export const RU_ITEM_NAMES: Record<string, string> = {
  // Resources
  wood: "Дерево",
  stones: "Камень",
  "metal.ore": "Металлическая руда",
  "hq.metal.ore": "Руда высококачественного металла",
  "sulfur.ore": "Серная руда",
  "metal.fragments": "Металлические фрагменты",
  "metal.refined": "Высококачественный металл",
  sulfur: "Сера",
  charcoal: "Уголь",
  cloth: "Ткань",
  leather: "Кожа",
  scrap: "Металлолом",
  lowgradefuel: "Топливо низкого качества",
  "fat.animal": "Животный жир",
  "bone.fragments": "Кости",
  water: "Вода",
  "water.salt": "Солёная вода",
  "water.radioactive": "Радиоактивная вода",
  "crude.oil": "Сырая нефть",
  diesel_barrel: "Дизельное топливо",
  gunpowder: "Порох",
  explosives: "Взрывчатка",
  paper: "Бумага",
  plantfiber: "Растительное волокно",
  wool: "Шерсть",
  horsedung: "Навоз",
  nucleus: "Пчелиное ядро",

  // Components
  metalpipe: "Металлическая труба",
  gears: "Шестерёнки",
  metalspring: "Металлическая пружина",
  metalblade: "Металлическое лезвие",
  sheetmetal: "Листовой металл",
  riflebody: "Корпус винтовки",
  smgbody: "Корпус пистолета-пулемёта",
  semibody: "Корпус полуавтомата",
  techparts: "Технический хлам",
  roadsigns: "Дорожные знаки",
  rope: "Верёвка",
  tarp: "Тарпаулин",
  sewingkit: "Набор для шитья",
  ducttape: "Клейкая лента",
  glue: "Клей",
  bleach: "Отбеливатель",
  fuse: "Электрический предохранитель",
  "fuse.highgrade": "Тяжёлый предохранитель",
  propanetank: "Пустой пропановый баллон",
  sticks: "Палки",

  // Tools & explosives
  hammer: "Молоток",
  "building.planner": "План строительства",
  "hammer.salvaged": "Самодельный молоток",
  hatchet: "Топор",
  pickaxe: "Кирка",
  stonehatchet: "Каменный топор",
  "stone.pickaxe": "Каменная кирка",
  torch: "Факел",
  "flashlight.held": "Фонарик",
  compass: "Компас",
  "tool.binoculars": "Бинокль",
  jackhammer: "Отбойный молоток",
  chainsaw: "Бензопила",
  "axe.salvaged": "Самодельный топор",
  "explosive.satchel": "Сатчель",
  "explosive.timed": "C4",
  "grenade.beancan": "Банка с бобами",
  "grenade.f1": "Граната F1",
  "grenade.molotov": "Коктейль Молотова",
  "rocket.launcher": "Ракетница",
  "rocket.launcher.rpg7": "РПГ-7",
  "weapon.mod.silencer": "Глушитель",
  "weapon.mod.extendedmags": "Расширенный магазин",
  "weapon.mod.holosight": "Голографический прицел",
  "weapon.mod.8x.scope": "Прицел переменной кратности",
  "weapon.mod.small.scope": "Прицел 8x",
  "weapon.mod.simplesight": "Простой самодельный прицел",
  "weapon.mod.lasersight": "Лазерный целеуказатель",
  "weapon.mod.flashlight": "Оружейный фонарик",

  // Medical
  bandage: "Бинт",
  largemedkit: "Большая аптечка",
  "syringe.medical": "Медицинский шприц",
  antiradpills: "Антирадиационные таблетки",
  "medical.honey.bandage": "Медовый бинт",
  blood: "Кровь",

  // Food
  apple: "Яблоко",
  "can.beans": "Консервированная фасоль",
  "can.tuna": "Консервированный тунец",
  corn: "Кукуруза",
  pumpkin: "Тыква",
  mushroom: "Гриб",
  "berry.blue": "Синяя ягода",
  "berry.red": "Красная ягода",
  "berry.white": "Белая ягода",
  "berry.black": "Чёрная ягода",
  "berry.green": "Зелёная ягода",
  "berry.yellow": "Жёлтая ягода",

  // Weapons
  "rifle.ak": "Автомат AK",
  "rifle.lr300": "LR-300",
  "rifle.bolt": "Винтовка с ручным затвором",
  "rifle.semiauto": "Полуавтоматическая винтовка",
  "rifle.sks": "Винтовка SKS",
  "rifle.m39": "Винтовка M39",
  "rifle.l96": "Винтовка L96",
  "smg.2": "Самодельный пистолет-пулемёт",
  "smg.mp5": "MP5A4",
  "smg.thompson": "Томпсон",
  t1_smg: "Кустарный пистолет-пулемёт",
  "lmg.m249": "M249",
  hmlmg: "HMLMG",
  m16a2: "M16A2",
  "pistol.semiauto": "Полуавтоматический пистолет",
  "pistol.python": "Револьвер Python",
  "pistol.eoka": "Пистолет Eoka",
  "pistol.revolver": "Револьвер",
  "revolver.hc": "Крупнокалиберный револьвер",
  "pistol.m92": "Пистолет M92",
  "pistol.nailgun": "Гвоздомет",
  "shotgun.pump": "Помповый дробовик",
  "shotgun.double": "Двуствольный дробовик",
  "shotgun.spas12": "Spas-12",
  "shotgun.m4": "M4 Shotgun",
  "shotgun.waterpipe": "Дробовик из трубы",
  "bow.hunting": "Охотничий лук",
  "bow.compound": "Составной лук",
  crossbow: "Арбалет",
  "spear.wooden": "Деревянное копьё",
  "spear.stone": "Каменное копьё",
  machete: "Мачете",
  "knife.combat": "Боевой нож",
  "knife.bone": "Костяной нож",
  "knife.skinning": "Нож для свежевания",
  "salvaged.sword": "Самодельный меч",
  mace: "Булава",
  longsword: "Длинный меч",
  flamethrower: "Огнемёт",
  minigun: "Миниган",
  "homingmissile.launcher": "ПТРК",
  multiplegrenadelauncher: "Многозарядный гранатомёт",

  // Construction
  "door.hinged.wood": "Деревянная дверь",
  "door.hinged.metal": "Металлическая дверь",
  "door.hinged.toptier": "Бронированная дверь",
  "door.double.hinged.wood": "Двойная деревянная дверь",
  "door.double.hinged.metal": "Двойная металлическая дверь",
  "door.double.hinged.toptier": "Двойная бронированная дверь",
  "wall.frame.garagedoor": "Гаражная дверь",
  "wall.frame.shopfront": "Витрина",
  "wall.window.bars.metal": "Металлические решётки",
  "lock.code": "Кодовый замок",
  "lock.key": "Замок с ключом",
  "cupboard.tool": "Шкаф инструментов",
  furnace: "Печь",
  "furnace.large": "Большая печь",
  "water.catcher.small": "Малый сборщик воды",
  "water.catcher.large": "Большой сборщик воды",
  "wall.external.high": "Высокая деревянная стена",
  "wall.external.high.stone": "Высокая каменная стена",
  "gates.external.high.wood": "Высокие деревянные ворота",
  "gates.external.high.stone": "Высокие каменные ворота",
  "floor.ladder.hatch": "Люк с лестницей",
  "wall.window.glass.reinforced": "Укреплённое стекло",

  // Ammunition
  "ammo.rifle": "Патрон 5.56",
  "ammo.rifle.explosive": "Разрывной патрон 5.56",
  "ammo.rifle.hv": "Высокоскоростной патрон 5.56",
  "ammo.rifle.incendiary": "Зажигательный патрон 5.56",
  "ammo.pistol": "Пистолетный патрон",
  "ammo.pistol.fire": "Зажигательный пистолетный патрон",
  "ammo.pistol.hv": "Высокоскоростной пистолетный патрон",
  "ammo.shotgun": "Дробь 12 калибра",
  "ammo.shotgun.slug": "Пуля 12 калибра",
  "ammo.shotgun.fire": "Зажигательный патрон 12 калибра",
  "ammo.rocket.basic": "Ракета",
  "ammo.rocket.hv": "Высокоскоростная ракета",
  "ammo.rocket.fire": "Зажигательная ракета",
  "arrow.wooden": "Деревянная стрела",
  "arrow.hv": "Высокоскоростная стрела",
  "arrow.fire": "Зажигательная стрела",

  // Attire
  "metal.facemask": "Металлическая маска",
  "metal.plate.torso": "Металлический нагрудник",
  "heavy.plate.helmet": "Тяжёлый шлем",
  "heavy.plate.jacket": "Тяжёлая куртка",
  "roadsign.jacket": "Куртка из дорожных знаков",
  "roadsign.kilt": "Юбка из дорожных знаков",
  "burlap.shirt": "Рубаха из мешковины",
  "burlap.trousers": "Штаны из мешковины",
  "burlap.gloves": "Рукавицы из мешковины",
  "burlap.headwrap": "Обмотка для головы",
  "burlap.shoes": "Обувь из мешковины",
  "leather.gloves": "Кожаные перчатки",
  "leather.jacket": "Кожаная куртка",
  "leather.pants": "Кожаные штаны",
  "wood.armor.helmet": "Деревянный шлем",
  "wood.armor.jacket": "Деревянная броня",
  "wood.armor.pants": "Деревянные штаны",
  hazmatsuit: "Костюм химзащиты",
  hoodie: "Худи",
  "mask.bandana": "Бандана",
  "coffeecan.helmet": "Шлем-ведро",
};

export const CATEGORY_RU: Record<string, string> = {
  Ammunition: "Патроны",
  Attire: "Одежда",
  Component: "Компоненты",
  Construction: "Строительство",
  Electrical: "Электрика",
  Food: "Еда",
  Fun: "Развлечения",
  Items: "Предметы",
  Medical: "Медицина",
  Misc: "Разное",
  Resources: "Ресурсы",
  Tool: "Инструменты",
  Traps: "Ловушки",
  Weapon: "Оружие",
};

export const RARITY_RU: Record<string, string> = {
  None: "Обычный",
  Common: "Обычный",
  Uncommon: "Необычный",
  Rare: "Редкий",
  VeryRare: "Очень редкий",
};

const PROTECTION_RU: Record<string, string> = {
  bullet: "Пули",
  slash: "Порезы",
  blunt: "Дробящий урон",
  stab: "Колющий урон",
  explosion: "Взрывы",
  arrow: "Стрелы",
  bite: "Укусы",
  coldExposure: "Холод",
  radiation: "Радиация",
};

const AREA_RU: Record<string, string> = {
  head: "Голова",
  chest: "Грудь",
  stomach: "Живот",
  legs: "Ноги",
  hands: "Руки",
  feet: "Ступни",
};

const EFFECT_RU: Record<string, string> = {
  health: "Здоровье",
  healthOverTime: "Здоровье со временем",
  calories: "Калории",
  hydration: "Жажда",
  radiation: "Радиация",
  poison: "Яд",
  bleeding: "Кровотечение",
  warmth: "Тепло",
};

export function itemName(shortname: string, lang: Lang, fallback?: string): string {
  if (lang === "ru" && RU_ITEM_NAMES[shortname]) return RU_ITEM_NAMES[shortname];
  return fallback || shortname;
}

export function categoryName(category: string, lang: Lang): string {
  return lang === "ru" ? CATEGORY_RU[category] || category : category;
}

export function rarityName(rarity: string, lang: Lang): string {
  if (lang !== "ru") return rarity === "None" ? "Common" : rarity;
  return RARITY_RU[rarity] || rarity;
}

export function protectionName(key: string, lang: Lang): string {
  return lang === "ru" ? PROTECTION_RU[key] || key : key;
}

export function areaName(key: string, lang: Lang): string {
  return lang === "ru" ? AREA_RU[key] || key : key;
}

export function effectName(key: string, lang: Lang): string {
  return lang === "ru" ? EFFECT_RU[key] || key : key;
}
