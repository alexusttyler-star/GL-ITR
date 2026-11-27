import type {
  Book,
  BookCategory,
  Bookmark,
  GenreDefinition,
  LanguageCode,
  RegionalCategoryDefinition,
} from './types';

export function slugifyGenre(name: string): string {
  return (
    name
      .trim()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]+/gi, '-')
      .replace(/^-+|-+$/g, '') || `genre-${Date.now()}`
  );
}

export function createDefaultGenres(nowIso = '2026-11-15T10:00:00.000Z'): GenreDefinition[] {
  const presets: Array<{
    id: string;
    name: BookCategory;
    localizedNames: Partial<Record<LanguageCode, string>>;
    description: string;
  }> = [
    {
      id: 'genre-xianxia',
      name: 'Xianxia & Cultivation',
      localizedNames: { en: 'Xianxia & Cultivation', zh: '仙侠修真', ja: '仙侠・修真', ko: '선협・무협', es: 'Xianxia y Cultivo' },
      description: 'Martial sects, Daoist cultivation, and spirit-vein chronicles.',
    },
    {
      id: 'genre-mystery',
      name: 'Mystery & Archive',
      localizedNames: { en: 'Mystery & Archive', zh: '悬疑档案', ja: 'ミステリー・書庫', ko: '미스터리・아카이브', es: 'Misterio y Archivo' },
      description: 'Investigations, ciphered ledgers, and atmospheric archives.',
    },
    {
      id: 'genre-historical',
      name: 'Historical & Philosophy',
      localizedNames: { en: 'Historical & Philosophy', zh: '历史哲学', ja: '歴史・哲学', ko: '역사・철학', es: 'Historia y Filosofía' },
      description: 'Classical correspondence, memoirs, and philosophical treatises.',
    },
    {
      id: 'genre-slice-of-life',
      name: 'Slice of Life',
      localizedNames: { en: 'Slice of Life', zh: '日常随笔', ja: '日常・ヒューマン', ko: '일상물', es: 'Recuentos de la Vida' },
      description: 'Quiet neighborhood portraits, teahouse letters, and human warmth.',
    },
    {
      id: 'genre-speculative',
      name: 'Speculative',
      localizedNames: { en: 'Speculative', zh: '幻想科幻', ja: 'スペキュレイティブ', ko: '사변소설', es: 'Ficción Especulativa' },
      description: 'Cosmology, alternate histories, and observatory cartography.',
    },
    {
      id: 'genre-action-adventure',
      name: 'Action & Adventure',
      localizedNames: { en: 'Action & Adventure', zh: '动作冒险', ja: 'アクション・冒険', ko: '액션・모험', es: 'Acción y Aventura' },
      description: 'High-tempo combat, expeditions, treasure hunts, and frontier quests.',
    },
    {
      id: 'genre-fantasy-magic',
      name: 'Fantasy & Magic',
      localizedNames: { en: 'Fantasy & Magic', zh: '奇幻魔法', ja: 'ファンタジー・魔法', ko: '판타지・마법', es: 'Fantasía y Magia' },
      description: 'Arcane academies, elemental spellcraft, mythical creatures, and high fantasy.',
    },
    {
      id: 'genre-isekai-transmigration',
      name: 'Isekai & Transmigration',
      localizedNames: { en: 'Isekai & Transmigration', zh: '异界穿越', ja: '異世界・転生', ko: '이세계・빙의', es: 'Isekai y Transmigración' },
      description: 'Summoned heroes, book-world transmigration, and reborn protagonists.',
    },
    {
      id: 'genre-litrpg-system',
      name: 'LitRPG & System',
      localizedNames: { en: 'LitRPG & System', zh: '系统流・游戏异界', ja: 'ステータス・ゲーム要素', ko: '시스템・상태창', es: 'LitRPG y Sistema' },
      description: 'Status windows, leveling trees, skill quests, and stat-driven progression.',
    },
    {
      id: 'genre-wuxia-martial',
      name: 'Wuxia & Martial Arts',
      localizedNames: { en: 'Wuxia & Martial Arts', zh: '武侠江湖', ja: '武侠・格闘', ko: '무협', es: 'Wuxia y Artes Marciales' },
      description: 'Jianghu brotherhoods, internal qi techniques, and sworn chivalry.',
    },
    {
      id: 'genre-xuanhuan-eastern',
      name: 'Xuanhuan & Eastern Fantasy',
      localizedNames: { en: 'Xuanhuan & Eastern Fantasy', zh: '玄幻东方奇幻', ja: '東方ファンタジー', ko: '동양 판타지', es: 'Xuanhuan y Fantasía Oriental' },
      description: 'World-forging bloodlines, ancient realms, and myth-infused progression epics.',
    },
    {
      id: 'genre-romance-romantasy',
      name: 'Romance & Romantasy',
      localizedNames: { en: 'Romance & Romantasy', zh: '言情・浪漫奇幻', ja: '恋愛・ロマンスファンタジー', ko: '로맨스・로판', es: 'Romance y Romantasía' },
      description: 'Heart-forward courtship, slow-burn bonds, and enchanted courtly romance.',
    },
    {
      id: 'genre-villainess-otome',
      name: 'Villainess & Otome Isekai',
      localizedNames: { en: 'Villainess & Otome Isekai', zh: '恶役千金・乙女穿越', ja: '悪役令嬢・乙女ゲーム', ko: '악녀・로맨스판타지', es: 'Villana y Otome Isekai' },
      description: 'Subverting condemnation routes, contract marriages, and noble house survival.',
    },
    {
      id: 'genre-bl-danmei-yaoi',
      name: 'BL / Danmei / Yaoi',
      localizedNames: { en: 'BL / Danmei / Yaoi', zh: '耽美・纯爱', ja: 'BL・ボーイズラブ', ko: 'BL・보이즈러브', es: 'BL / Danmei' },
      description: 'Male-male romance across historical courts, cultivation sects, and modern cities.',
    },
    {
      id: 'genre-gl-baihe-yuri',
      name: 'GL / Baihe / Yuri',
      localizedNames: { en: 'GL / Baihe / Yuri', zh: '百合', ja: '百合・ガールズラブ', ko: '백합・GL', es: 'GL / Baihe / Yuri' },
      description: 'Female-female romance, rivalries, and devotion in fantasy and contemporary settings.',
    },
    {
      id: 'genre-regression-timeloop',
      name: 'Regression, Time Loop & Reincarnation',
      localizedNames: { en: 'Regression, Time Loop & Reincarnation', zh: '重生・时间循环', ja: '回帰・タイムリープ', ko: '회귀・타임루프', es: 'Regresión y Bucle Temporal' },
      description: 'Returning to the past with future memories to rewrite fate.',
    },
    {
      id: 'genre-tower-hunter-dungeon',
      name: 'Tower, Hunter & Dungeon',
      localizedNames: { en: 'Tower, Hunter & Dungeon', zh: '高塔・猎人・地下城', ja: 'ダンジョン・ハンター', ko: '헌터・탑・던전', es: 'Torre, Cazadores y Mazmorras' },
      description: 'Awakened hunters, gate outbreaks, tower climbs, and guild raids.',
    },
    {
      id: 'genre-urban-fantasy',
      name: 'Urban Fantasy & Modern Supernatural',
      localizedNames: { en: 'Urban Fantasy & Modern Supernatural', zh: '都市奇幻・灵气复苏', ja: '現代ファンタジー・異能', ko: '현대판타지・이능력', es: 'Fantasía Urbana' },
      description: 'Hidden magic syndicates, awakened anomalies, and nocturnal metropolis lore.',
    },
    {
      id: 'genre-scifi-mecha',
      name: 'Sci-Fi & Mecha',
      localizedNames: { en: 'Sci-Fi & Mecha', zh: '科幻机甲', ja: 'SF・メカ', ko: 'SF・메카', es: 'Ciencia Ficción y Mecha' },
      description: 'Starfleet diplomacy, cyberpunk AI, and piloted orbital frames.',
    },
    {
      id: 'genre-psychological-thriller',
      name: 'Psychological & Thriller',
      localizedNames: { en: 'Psychological & Thriller', zh: '心理惊悚', ja: '心理・サスペンス', ko: '심리・스릴러', es: 'Psicológico y Suspenso' },
      description: 'Mind games, unreliable narrators, survival trials, and tense chases.',
    },
    {
      id: 'genre-horror-supernatural',
      name: 'Horror & Supernatural',
      localizedNames: { en: 'Horror & Supernatural', zh: '恐怖灵异', ja: 'ホラー・怪異', ko: '공포・오컬트', es: 'Terror y Sobrenatural' },
      description: 'Cursed rules, ghost folklore, occult anomalies, and creeping dread.',
    },
    {
      id: 'genre-comedy-parody',
      name: 'Comedy & Parody',
      localizedNames: { en: 'Comedy & Parody', zh: '搞笑吐槽', ja: 'コメディ・パロディ', ko: '코미디・개그', es: 'Comedia y Parodia' },
      description: 'Misunderstandings, genre subversions, and lighthearted ensemble banter.',
    },
    {
      id: 'genre-school-academy',
      name: 'School Life & Academy',
      localizedNames: { en: 'School Life & Academy', zh: '校园学园', ja: '学園・スクールライフ', ko: '학원물', es: 'Vida Escolar y Academia' },
      description: 'Dormitory rivalries, academy tournaments, and coming-of-age friendships.',
    },
    {
      id: 'genre-kingdom-building',
      name: 'Kingdom Building & Strategy',
      localizedNames: { en: 'Kingdom Building & Strategy', zh: '种田领主・争霸', ja: '内政・領地経営', ko: '영지물・전략', es: 'Construcción de Reinos' },
      description: 'Territory management, logistics, tech uplift, and grand strategic campaigns.',
    },
    {
      id: 'genre-tragedy-dark',
      name: 'Tragedy & Dark Fantasy',
      localizedNames: { en: 'Tragedy & Dark Fantasy', zh: '虐恋・黑暗奇幻', ja: 'ダークファンタジー・悲劇', ko: '다크판타지・피폐', es: 'Tragedia y Fantasía Oscura' },
      description: 'Grim moral stakes, doomed vows, and unforgiving worlds.',
    },
    {
      id: 'genre-harem-reverse',
      name: 'Harem & Reverse Harem',
      localizedNames: { en: 'Harem & Reverse Harem', zh: '后宫・逆后宫', ja: 'ハーレム・逆ハーレム', ko: '하렘・역하렘', es: 'Harén y Harén Inverso' },
      description: 'Multiple devoted suitors or companions vying for alliance and affection.',
    },
    {
      id: 'genre-josei-seinen',
      name: 'Josei & Seinen',
      localizedNames: { en: 'Josei & Seinen', zh: '青年・女性向', ja: '青年・女性向け', ko: '청년・여성향', es: 'Josei y Seinen' },
      description: 'Mature character studies, workplace dramas, and nuanced adult storytelling.',
    },
    {
      id: 'genre-shonen-shojo',
      name: 'Shonen & Shojo',
      localizedNames: { en: 'Shonen & Shojo', zh: '少年・少女向', ja: '少年・少女向け', ko: '소년・소녀만화', es: 'Shonen y Shojo' },
      description: 'Classic serialized youth adventure, rivalry, and heartfelt coming-of-age arcs.',
    },
    {
      id: 'genre-sports-competition',
      name: 'Sports & Competition',
      localizedNames: { en: 'Sports & Competition', zh: '体育竞技・电竞', ja: 'スポーツ・競技', ko: '스포츠・e스포츠', es: 'Deportes y Competición' },
      description: 'Tournaments, esports teams, athletic discipline, and championship climbs.',
    },
    {
      id: 'genre-drama-family',
      name: 'Drama & Family',
      localizedNames: { en: 'Drama & Family', zh: '家庭伦理・剧情', ja: 'ドラマ・家族', ko: '드라마・가족', es: 'Drama y Familia' },
      description: 'Generational households, healing bonds, adoption, and emotional reconciliation.',
    },
    {
      id: 'genre-vn-tien-hiep',
      name: 'Indigenous Tiên Hiệp & Huyền Huyễn',
      localizedNames: { en: 'Indigenous Tiên Hiệp & Huyền Huyễn', vi: 'Tiên Hiệp & Huyền Huyễn Thuần Việt' },
      description: 'Vietnam — Indigenous spirit cultivation, mountain-spirit covenants, and mythical realm lore.',
    },
    {
      id: 'genre-cerita-silat',
      name: 'Silat Martial Arts Fantasy (Cerita Silat)',
      localizedNames: { en: 'Silat Martial Arts Fantasy (Cerita Silat)', id: 'Cerita Silat & Pendekar', ms: 'Cerita Silat Melayu' },
      description: 'Indonesia & Malaysia — Pendekar academies, inner-energy kris duels, and archipelago martial epics.',
    },
    {
      id: 'genre-wicha-lom-pran',
      name: 'Wicha Sorcery & Lom Pran Cultivation',
      localizedNames: { en: 'Wicha Sorcery & Lom Pran Cultivation', th: 'วิชาอาคมและลมปราณ' },
      description: 'Thailand — Arcane yantra spells, breath-channeling cultivation, and forest-monk mysticism.',
    },
    {
      id: 'genre-tapasya-siddhis',
      name: 'Tapasya, Siddhis & Astra Hierarchies',
      localizedNames: { en: 'Tapasya, Siddhis & Astra Hierarchies', hi: 'तपस्या, सिद्धि एवं अस्त्र', ta: 'தவம் மற்றும் சித்திகள்', sa: 'तपस्या सिद्धयः अस्त्राणि च' },
      description: 'India — Ascetic austerity vows, supernatural siddhi attainments, and celestial astra invocations.',
    },
    {
      id: 'genre-anting-babaylan',
      name: 'Anting-Anting & Babaylan Elementalism',
      localizedNames: { en: 'Anting-Anting & Babaylan Elementalism', tl: 'Anting-Anting at Babaylan' },
      description: 'The Philippines — Sacred amulet scripture, spirit-medium elemental rites, and diwata covenants.',
    },
    {
      id: 'genre-simurgh-jinn',
      name: 'Simurgh Mysticism, Jinn Pact-Binding & Alchemy',
      localizedNames: { en: 'Simurgh Mysticism, Jinn Pact-Binding & Alchemy', fa: 'عرفان سیمرغ، کیمیاگری و پیمان جن' },
      description: 'Iran (Persian Fantasy) — Simurgh feather lore, esoteric alchemy, and royal jinn treaty hierarchies.',
    },
    {
      id: 'genre-kam-tilsim',
      name: 'Kam Shamanism & Tilsım Combat',
      localizedNames: { en: 'Kam Shamanism & Tilsım Combat', tr: 'Kam Şamanizmi ve Tılsım Sanatı' },
      description: 'Turkey — Steppe drum sky-walking, talismanic sigil forging, and Anatolian arcane blades.',
    },
    {
      id: 'genre-sihr-ruhaniyat',
      name: 'Sihr, Ruhaniyat & Jinn-Tribe Hierarchies',
      localizedNames: { en: 'Sihr, Ruhaniyat & Jinn-Tribe Hierarchies', ar: 'السحر والروحانيات وقبائل الجن' },
      description: 'The Arab World — High planetary ruhaniyat sciences, geomantic inscriptions, and sovereign jinn courts.',
    },
    {
      id: 'genre-orisha-ase',
      name: 'Orisha Channeling, Ase & Juju Systems',
      localizedNames: { en: 'Orisha Channeling, Ase & Juju Systems', yo: 'Àṣẹ Òrìṣà àti Ìṣègùn', ha: 'Al’adun Ruhaniya na Yammacin Afirka' },
      description: 'West Africa (Nigeria & Ghana) — Vital-force Ase invocation, Orisha patron blessings, and sacred charm crafting.',
    },
    {
      id: 'genre-tengri-bakhsy',
      name: 'Tengri Totemism & Bakhsy Steppe Magic',
      localizedNames: { en: 'Tengri Totemism & Bakhsy Steppe Magic', kk: 'Тәңірлік және Бақсы сиқыры', mn: 'Тэнгэр шүтлэг ба Бөөгийн ид шид' },
      description: 'Central Asia (Kazakhstan & Mongolia) — Eternal Blue Sky oaths, ancestral spirit mounts, and dombra trance magic.',
    },
    {
      id: 'genre-sangoma-muti',
      name: 'Sangoma Divination & Muti Alchemy',
      localizedNames: { en: 'Sangoma Divination & Muti Alchemy', zu: 'Ukubhula kweSangoma noMuti', sn: 'Un’anga neMuti' },
      description: 'Southern Africa (South Africa & Zimbabwe) — Ancestral bone divination, sacred botanical muti, and spiritual guardianship.',
    },
    {
      id: 'genre-wiedzmin-charakternyk',
      name: 'Wiedźmin Mutation & Charakternyk Magic',
      localizedNames: { en: 'Wiedźmin Mutation & Charakternyk Magic', pl: 'Mutacje Wiedźmińskie i Magia Charakterystyczna', uk: 'Характерницька магія та відьмацтво' },
      description: 'Eastern Europe (Poland & Ukraine) — Elixir-forged monster hunters, mirror illusions, and Cossack battle trances.',
    },
    {
      id: 'genre-weizza',
      name: 'Weizza Immortality Cultivation',
      localizedNames: { en: 'Weizza Immortality Cultivation', my: 'ဝိဇ္ဇာဓိုရ် ကျင့်စဉ်နှင့် ထွက်ရပ်လမ်း' },
      description: 'Myanmar (Burma) — Alchemical mercury elixirs, protective in-runes, and transcendental mastery.',
    },
    {
      id: 'genre-tummo-ngagpa',
      name: 'Tummo Inner Fire & Ngagpa Tantric Systems',
      localizedNames: { en: 'Tummo Inner Fire & Ngagpa Tantric Systems', bo: 'གཏུམ་མོ་དང་སྔགས་པའི་རིག་གནས', ne: 'तुम्मो र तान्त्रिक साधना', dz: 'གཏུམ་མོ་དང་སྔགས་པའི་ལམ' },
      description: 'Tibet & The Himalayas (Nepal/Bhutan) — High-altitude inner heat mastery, mantra syllables, and storm-warding.',
    },
    {
      id: 'genre-debtera-zar',
      name: 'Debtera Scrolls & Zar Spirit Hierarchies',
      localizedNames: { en: 'Debtera Scrolls & Zar Spirit Hierarchies', am: 'የደብተራ ጥቅልሎች እና የዛር መንፈሶች', so: 'Qoraallada Debtera iyo Ruuxyada Zar' },
      description: 'Ethiopia & The Horn of Africa — Illuminated talismanic parchment scrolls, Ge’ez invocations, and Zar spirit courts.',
    },
  ];

  return presets.map((item, idx) => ({
    id: item.id,
    name: item.name,
    slug: slugifyGenre(item.name),
    sortOrder: idx,
    localizedNames: item.localizedNames,
    description: item.description,
    isArchived: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));
}

export function createDefaultRegionalCategories(
  nowIso = '2026-11-15T10:00:00.000Z'
): RegionalCategoryDefinition[] {
  const entries: Array<Omit<RegionalCategoryDefinition, 'sortOrder' | 'isActive' | 'createdAt' | 'updatedAt'>> = [
    // Regions
    { id: 'reg-east-asia', name: 'East Asia', type: 'region', code: 'EA', localizedNames: { en: 'East Asia', zh: '东亚', ja: '東アジア', ko: '동아시아' } },
    { id: 'reg-southeast-asia', name: 'Southeast Asia', type: 'region', code: 'SEA', localizedNames: { en: 'Southeast Asia', vi: 'Đông Nam Á', id: 'Asia Tenggara', th: 'เอเชียตะวันออกเฉียงใต้', my: 'အရှေ့တောင်အာရှ' } },
    { id: 'reg-south-asia', name: 'South Asia', type: 'region', code: 'SA', localizedNames: { en: 'South Asia', hi: 'दक्षिण एशिया', ta: 'தெற்காசியா', bn: 'দক্ষিণ এশিয়া' } },
    { id: 'reg-mena', name: 'Middle East & North Africa', type: 'region', code: 'MENA', localizedNames: { en: 'Middle East & North Africa', ar: 'الشرق الأوسط وشمال أفريقيا', fa: 'خاورمیانه و شمال آفریقا', tr: 'Orta Doğu ve Kuzey Afrika' } },
    { id: 'reg-west-africa', name: 'West Africa', type: 'region', code: 'WA', localizedNames: { en: 'West Africa', yo: 'Ìwọ̀-oòrùn Áfríkà', ha: 'Yammacin Afirka' } },
    { id: 'reg-central-asia', name: 'Central Asia', type: 'region', code: 'CA', localizedNames: { en: 'Central Asia', kk: 'Орталық Азия', mn: 'Төв Ази' } },
    { id: 'reg-southern-africa', name: 'Southern Africa', type: 'region', code: 'SAF', localizedNames: { en: 'Southern Africa', zu: 'ENingizimu Afrika', sn: 'Kuchamhembe kweAfrica' } },
    { id: 'reg-eastern-europe', name: 'Eastern Europe', type: 'region', code: 'EEU', localizedNames: { en: 'Eastern Europe', pl: 'Europa Wschodnia', uk: 'Східна Європа' } },
    { id: 'reg-himalayas', name: 'Tibet & The Himalayas', type: 'region', code: 'HIM', localizedNames: { en: 'Tibet & The Himalayas', bo: 'བོད་དང་ཧི་མ་ལ་ཡ', ne: 'तिब्बत र हिमालय' } },
    { id: 'reg-horn-africa', name: 'Horn of Africa', type: 'region', code: 'HOA', localizedNames: { en: 'Horn of Africa', am: 'የአፍሪካ ቀንድ', so: 'Geeska Afrika' } },
    { id: 'reg-europe-med', name: 'Europe & Mediterranean', type: 'region', code: 'EU', localizedNames: { en: 'Europe & Mediterranean', es: 'Europa y Mediterráneo', fr: 'Europe et Méditerranée', de: 'Europa und Mittelmeer' } },
    { id: 'reg-global', name: 'Global', type: 'region', code: 'GL', localizedNames: { en: 'Global' } },

    // Country & Subregional Hubs
    { id: 'country-vn', name: 'Vietnam', type: 'region', code: 'VN', localizedNames: { en: 'Vietnam', vi: 'Việt Nam' } },
    { id: 'country-id-my', name: 'Indonesia & Malaysia', type: 'region', code: 'ID-MY', localizedNames: { en: 'Indonesia & Malaysia', id: 'Indonesia & Malaysia', ms: 'Indonesia & Malaysia' } },
    { id: 'country-th', name: 'Thailand', type: 'region', code: 'TH', localizedNames: { en: 'Thailand', th: 'ประเทศไทย' } },
    { id: 'country-in', name: 'India', type: 'region', code: 'IN', localizedNames: { en: 'India', hi: 'भारत', ta: 'இந்தியா', bn: 'ভারত' } },
    { id: 'country-ph', name: 'The Philippines', type: 'region', code: 'PH', localizedNames: { en: 'The Philippines', tl: 'Pilipinas' } },
    { id: 'country-ir', name: 'Iran (Persian Fantasy)', type: 'region', code: 'IR', localizedNames: { en: 'Iran', fa: 'ایران' } },
    { id: 'country-tr', name: 'Turkey', type: 'region', code: 'TR', localizedNames: { en: 'Turkey', tr: 'Türkiye' } },
    { id: 'country-arab', name: 'The Arab World', type: 'region', code: 'ARAB', localizedNames: { en: 'The Arab World', ar: 'العالم العربي' } },
    { id: 'country-ng-gh', name: 'Nigeria & Ghana', type: 'region', code: 'NG-GH', localizedNames: { en: 'Nigeria & Ghana', yo: 'Nàìjíríà àti Gánà' } },
    { id: 'country-kz-mn', name: 'Kazakhstan & Mongolia', type: 'region', code: 'KZ-MN', localizedNames: { en: 'Kazakhstan & Mongolia', kk: 'Қазақстан және Моңғолия', mn: 'Казахстан ба Монгол' } },
    { id: 'country-za-zw', name: 'South Africa & Zimbabwe', type: 'region', code: 'ZA-ZW', localizedNames: { en: 'South Africa & Zimbabwe', zu: 'INingizimu Afrika neZimbabwe' } },
    { id: 'country-pl-ua', name: 'Poland & Ukraine', type: 'region', code: 'PL-UA', localizedNames: { en: 'Poland & Ukraine', pl: 'Polska i Ukraina', uk: 'Польща та Україна' } },
    { id: 'country-mm', name: 'Myanmar (Burma)', type: 'region', code: 'MM', localizedNames: { en: 'Myanmar (Burma)', my: 'မြန်မာ' } },
    { id: 'country-np-bt-bo', name: 'Tibet, Nepal & Bhutan', type: 'region', code: 'HIM-HUB', localizedNames: { en: 'Tibet, Nepal & Bhutan', ne: 'नेपाल र भुटान' } },
    { id: 'country-et-horn', name: 'Ethiopia & Horn of Africa', type: 'region', code: 'ET-HOA', localizedNames: { en: 'Ethiopia & Horn of Africa', am: 'ኢትዮጵያ' } },

    // Languages
    { id: 'lang-zh', name: 'Chinese (Simplified)', type: 'language', code: 'zh', localizedNames: { en: 'Chinese', zh: '简体中文' } },
    { id: 'lang-ja', name: 'Japanese', type: 'language', code: 'ja', localizedNames: { en: 'Japanese', ja: '日本語' } },
    { id: 'lang-ko', name: 'Korean', type: 'language', code: 'ko', localizedNames: { en: 'Korean', ko: '한국어' } },
    { id: 'lang-vi', name: 'Vietnamese', type: 'language', code: 'vi', localizedNames: { en: 'Vietnamese', vi: 'Tiếng Việt' } },
    { id: 'lang-id', name: 'Indonesian', type: 'language', code: 'id', localizedNames: { en: 'Indonesian', id: 'Bahasa Indonesia' } },
    { id: 'lang-ms', name: 'Malay', type: 'language', code: 'ms', localizedNames: { en: 'Malay', ms: 'Bahasa Melayu' } },
    { id: 'lang-th', name: 'Thai', type: 'language', code: 'th', localizedNames: { en: 'Thai', th: 'ภาษาไทย' } },
    { id: 'lang-hi', name: 'Hindi', type: 'language', code: 'hi', localizedNames: { en: 'Hindi', hi: 'हिन्दी' } },
    { id: 'lang-ta', name: 'Tamil', type: 'language', code: 'ta', localizedNames: { en: 'Tamil', ta: 'தமிழ்' } },
    { id: 'lang-bn', name: 'Bengali', type: 'language', code: 'bn', localizedNames: { en: 'Bengali', bn: 'বাংলা' } },
    { id: 'lang-sa', name: 'Sanskrit', type: 'language', code: 'sa', localizedNames: { en: 'Sanskrit', sa: 'संस्कृतम्' } },
    { id: 'lang-tl', name: 'Filipino / Tagalog', type: 'language', code: 'tl', localizedNames: { en: 'Filipino / Tagalog', tl: 'Tagalog' } },
    { id: 'lang-fa', name: 'Persian / Farsi', type: 'language', code: 'fa', localizedNames: { en: 'Persian / Farsi', fa: 'فارسی' } },
    { id: 'lang-tr', name: 'Turkish', type: 'language', code: 'tr', localizedNames: { en: 'Turkish', tr: 'Türkçe' } },
    { id: 'lang-ar', name: 'Arabic', type: 'language', code: 'ar', localizedNames: { en: 'Arabic', ar: 'العربية' } },
    { id: 'lang-yo', name: 'Yoruba', type: 'language', code: 'yo', localizedNames: { en: 'Yoruba', yo: 'Èdè Yorùbá' } },
    { id: 'lang-ha', name: 'Hausa', type: 'language', code: 'ha', localizedNames: { en: 'Hausa', ha: 'Hausa' } },
    { id: 'lang-tw', name: 'Twi / Akan', type: 'language', code: 'tw', localizedNames: { en: 'Twi / Akan', tw: 'Twi' } },
    { id: 'lang-kk', name: 'Kazakh', type: 'language', code: 'kk', localizedNames: { en: 'Kazakh', kk: 'Қазақша' } },
    { id: 'lang-mn', name: 'Mongolian', type: 'language', code: 'mn', localizedNames: { en: 'Mongolian', mn: 'Монгол' } },
    { id: 'lang-zu', name: 'Zulu', type: 'language', code: 'zu', localizedNames: { en: 'Zulu', zu: 'isiZulu' } },
    { id: 'lang-sn', name: 'Shona', type: 'language', code: 'sn', localizedNames: { en: 'Shona', sn: 'chiShona' } },
    { id: 'lang-pl', name: 'Polish', type: 'language', code: 'pl', localizedNames: { en: 'Polish', pl: 'Polski' } },
    { id: 'lang-uk', name: 'Ukrainian', type: 'language', code: 'uk', localizedNames: { en: 'Ukrainian', uk: 'Українська' } },
    { id: 'lang-my', name: 'Burmese', type: 'language', code: 'my', localizedNames: { en: 'Burmese', my: 'မြန်မာဘာသာ' } },
    { id: 'lang-bo', name: 'Tibetan', type: 'language', code: 'bo', localizedNames: { en: 'Tibetan', bo: 'བོད་སྐད' } },
    { id: 'lang-ne', name: 'Nepali', type: 'language', code: 'ne', localizedNames: { en: 'Nepali', ne: 'नेपाली' } },
    { id: 'lang-dz', name: 'Dzongkha', type: 'language', code: 'dz', localizedNames: { en: 'Dzongkha', dz: 'རྫོང་ཁ' } },
    { id: 'lang-am', name: 'Amharic', type: 'language', code: 'am', localizedNames: { en: 'Amharic', am: 'አማርኛ' } },
    { id: 'lang-so', name: 'Somali', type: 'language', code: 'so', localizedNames: { en: 'Somali', so: 'Af-Soomaali' } },
    { id: 'lang-om', name: 'Oromo', type: 'language', code: 'om', localizedNames: { en: 'Oromo', om: 'Afaan Oromoo' } },
  ];

  return entries.map((item, idx) => ({
    ...item,
    sortOrder: idx,
    isActive: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));
}

export function normalizeBookTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[·•・:：\-—_()（）[\]【】'"`.,!?！？\s]+/g, '')
    .trim();
}

export function normalizeSourceUrlKey(url?: string): string {
  if (!url) return '';
  return url
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/+$/, '');
}

export function computeStringSimilarity(a: string, b: string): number {
  const na = normalizeBookTitleKey(a);
  const nb = normalizeBookTitleKey(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) return 0.9;

  const bigrams = (s: string) => {
    const out = new Set<string>();
    for (let i = 0; i < s.length - 1; i += 1) {
      out.add(s.slice(i, i + 2));
    }
    return out;
  };
  const ba = bigrams(na);
  const bb = bigrams(nb);
  if (ba.size === 0 || bb.size === 0) return 0;
  let overlap = 0;
  for (const gram of ba) {
    if (bb.has(gram)) overlap += 1;
  }
  return (2 * overlap) / (ba.size + bb.size);
}

export interface DuplicatePairDescriptor {
  key: string;
  reason: string;
  similarityScore: number;
  primaryBookId: string;
  duplicateBookId: string;
}

export function detectDuplicateBooks(books: Book[]): DuplicatePairDescriptor[] {
  const activeBooks = books.filter((b) => b.catalogStatus !== 'removed');
  const results: DuplicatePairDescriptor[] = [];

  for (let i = 0; i < activeBooks.length; i += 1) {
    for (let j = i + 1; j < activeBooks.length; j += 1) {
      const a = activeBooks[i];
      const b = activeBooks[j];
      const urlA = normalizeSourceUrlKey(a.sourceUrl);
      const urlB = normalizeSourceUrlKey(b.sourceUrl);
      const titleScore = computeStringSimilarity(a.title, b.title);

      let reason: string | null = null;
      let score = titleScore;
      if (urlA && urlB && urlA === urlB) {
        reason = 'Identical canonical source URL';
        score = 1;
      } else if (titleScore >= 0.82) {
        const sameAuthor = normalizeBookTitleKey(a.author) === normalizeBookTitleKey(b.author);
        reason = sameAuthor
          ? 'High title similarity with matching author'
          : 'High normalized title similarity';
      }

      if (reason) {
        // Choose record with more chapters (or older creation) as primary by default
        const aPrimary =
          a.chapters.length > b.chapters.length ||
          (a.chapters.length === b.chapters.length && a.createdAt <= b.createdAt);
        const primary = aPrimary ? a : b;
        const dup = aPrimary ? b : a;
        results.push({
          key: `${primary.id}::${dup.id}`,
          reason,
          similarityScore: Number(score.toFixed(2)),
          primaryBookId: primary.id,
          duplicateBookId: dup.id,
        });
      }
    }
  }

  return results.sort((x, y) => y.similarityScore - x.similarityScore);
}

/**
 * Pure non-destructive merge helper:
 * - Preserves all unique chapters from the duplicate book by appending them cleanly.
 * - Remaps any bookmarks referencing `duplicate.id` -> `primary.id` (and keeps chapter IDs intact).
 * - Preserves higher reading progress between the two records.
 */
export function mergeBooksNonDestructively(params: {
  primary: Book;
  duplicate: Book;
  bookmarks: Bookmark[];
  nowIso: string;
}): {
  mergedPrimary: Book;
  updatedDuplicate: Book;
  remappedBookmarks: Bookmark[];
  appendedChaptersCount: number;
  remappedBookmarksCount: number;
} {
  const { primary, duplicate, bookmarks, nowIso } = params;
  const existingChapterFingerprints = new Set(
    primary.chapters.map((ch) => normalizeBookTitleKey(ch.title) + ':' + ch.paragraphs.map((p) => p.text).join('').slice(0, 60))
  );

  const nextChapters = [...primary.chapters];
  let appendedChaptersCount = 0;

  for (const dupCh of duplicate.chapters) {
    const fp =
      normalizeBookTitleKey(dupCh.title) +
      ':' +
      dupCh.paragraphs.map((p) => p.text).join('').slice(0, 60);
    if (!existingChapterFingerprints.has(fp)) {
      const nextNum = nextChapters.length + 1;
      nextChapters.push({
        ...dupCh,
        bookId: primary.id,
        chapterNumber: nextNum,
      });
      existingChapterFingerprints.add(fp);
      appendedChaptersCount += 1;
    }
  }

  const useDupProgress =
    duplicate.progress.percentComplete > primary.progress.percentComplete ||
    (duplicate.progress.percentComplete === primary.progress.percentComplete &&
      duplicate.progress.lastReadAt > primary.progress.lastReadAt);

  const mergedProgress = useDupProgress
    ? { ...duplicate.progress }
    : { ...primary.progress };

  let remappedBookmarksCount = 0;
  const remappedBookmarks = bookmarks.map((bm) => {
    if (bm.bookId !== duplicate.id) return bm;
    remappedBookmarksCount += 1;
    return {
      ...bm,
      bookId: primary.id,
      bookTitle: primary.title,
      updatedAt: nowIso,
    };
  });

  const mergedPrimary: Book = {
    ...primary,
    chapters: nextChapters,
    progress: mergedProgress,
    popularityScore: Math.max(primary.popularityScore, duplicate.popularityScore),
    synopsis:
      primary.synopsis.length >= duplicate.synopsis.length ? primary.synopsis : duplicate.synopsis,
    updatedAt: nowIso,
  };

  const updatedDuplicate: Book = {
    ...duplicate,
    catalogStatus: 'archived',
    removedAt: nowIso,
    removalReason: `Merged into primary book "${primary.title}" (${primary.id}). Chapters and user data preserved.`,
    updatedAt: nowIso,
  };

  return {
    mergedPrimary,
    updatedDuplicate,
    remappedBookmarks,
    appendedChaptersCount,
    remappedBookmarksCount,
  };
}
