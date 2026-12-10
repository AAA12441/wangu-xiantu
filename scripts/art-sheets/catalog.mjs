// 每项素材的画面描述（英文给图像模型看，中文名由游戏数据提供）。
// 描述只写"画什么"，统一画风、视角、光源等约束由 prompts.mjs 中的通用风格块负责。

// ───────── 物品 ─────────
export const ITEM_DESC = {
  // 灵草
  herb1: 'small pale-green grass tuft with glistening dew drops',
  herb2: 'blazing red-orange flower shaped like a small sun',
  herb3: 'ginseng root with purple vein patterns and three leaves',
  herb4: 'ice-blue lotus blossom with frost crystals on the petals',
  herb5: 'lingzhi mushroom with deep-blue cap speckled with star dots',
  herb6: 'twisting dark-red vine dripping blood-red sap',
  herb7: 'round golden-jade fruit with nine tiny holes, soft glow',
  herb8: 'silver-white orchid glowing with moonlight',
  herb9: 'nine-leaf herb whose leaves shift through five element colors, iridescent aura',
  // 矿石
  ore1: 'rough grey iron ore chunk', ore2: 'polished reddish copper nugget', ore3: 'icy pale-cyan jade chunk with frost',
  ore4: 'steel ingot with glowing purple veins', ore5: 'dark meteorite iron with tiny glowing star specks',
  ore6: 'brilliant white-gold metal ingot with a sharp gleam', ore7: 'small heap of dark-violet crystal sand sparkling like the void',
  ore8: 'black crystal cluster with primordial golden light inside',
  lingshi_ore: 'grey rock with embedded translucent cyan spirit-stone crystals',
  xianjing_ore: 'white rock with embedded pink-gold immortal crystals',
  // 妖丹
  core1: 'small dark-red blood crystal shard', core2: 'teal beast-core orb with green vein patterns', core3: 'red beast-core orb with a flame inside',
  core4: 'beast-core orb with gold vein patterns', core5: 'purple beast-core orb with swirling mist', core6: 'black-blue beast-core orb with icy dark aura',
  core7: 'violet beast-core orb crackling with lightning', core8: 'radiant white-gold inner core wrapped in cloud aura',
  core9: 'ancient amber core ringed by glowing rune circles',
  shard: 'floating translucent crystal fragment covered in glowing runes', chaos: 'swirling orb of grey-white chaos energy flickering with every color',
  // 天材地宝
  tr_zhuguo: 'round vermilion fruit with two green leaves', tr_puti: 'single pale-gold bodhi seed with a faint halo',
  tr_lingru: 'shallow jade dish holding glowing milky-white spirit milk', tr_shisui: 'glowing white drop of stone marrow on a rock',
  tr_hunmu: 'piece of heartwood glowing soft blue', tr_wudaocha: 'three ancient tea leaves glowing golden',
  tr_jinlian: 'golden lotus seed with a shining aura', tr_shoutao: 'large pink-white longevity peach with leaves',
  tr_xiling: 'small crystal vial of glowing dew', tr_longxue: 'crystal orb holding a drop of golden-red dragon blood',
  tr_qinglian: 'small blue-green lotus radiating creation light', tr_ziqi: 'wisp of primordial purple qi sealed in a crystal sphere',
  // 丹药（"散"为纸包药粉，其余为丹丸）
  pill_qi1: 'paper packet of white qi-nurturing powder', pill_qi2: 'pale-blue round pill', pill_qi3: 'cyan round pill with a faint glow',
  pill_qi4: 'shiny pill of liquid gold', pill_qi5: 'violet pill with a soft spirit glow', pill_qi6: 'jade-green pill with a spiral pattern',
  pill_qi7: 'gold pill wrapped by nine thin spiral rings', pill_qi8: 'white immortal pill haloed by cloud glow', pill_qi9: 'radiant gold pill engraved with a glowing rune circle',
  pill_heal1: 'paper packet of red blood-stopping powder', pill_heal2: 'green rejuvenation pill', pill_heal3: 'pink flesh-mending pill',
  pill_heal4: 'deep-red pill with gold flecks', pill_heal5: 'orange pill wreathed in phoenix flame', pill_heal6: 'radiant white-gold pill of immortality',
  pill_mp1: 'paper packet of blue qi powder', pill_mp2: 'light-blue pill', pill_mp3: 'clear dewdrop-shaped crystal pill',
  pill_mp4: 'blue pill with a water-swirl pattern', pill_mp5: 'deep-blue pill with a tiny star inside', pill_mp6: 'silver-blue pill trailing mist',
  pill_break4: 'small white pill with a wisp of qi', pill_break5: 'earthy brown-gold foundation pill', pill_break6: 'gleaming solid-gold pill',
  pill_break7: 'pale-gold pill with a tiny glowing figure inside', pill_break8: 'purple pill with a spirit flame', pill_break9: 'translucent pill with a dark void core',
  pill_break10: 'two-tone black and white pill', pill_break11: 'ornate gold pill with a lotus pattern', pill_break12: 'violet pill crackling with tiny lightning',
  pill_break13: 'white pill with a crane-and-cloud glow',
  pill_life1: 'green longevity pill', pill_life2: 'jade pill with a small leaf', pill_life3: 'peach-colored pill', pill_life4: 'gold pill with carved ring pattern and green glow',
  pill_detox: 'green-black antidote pill', pill_injury: 'bone-white pill', pill_heart: 'pale-blue calming pill with a gentle glow',
  pill_found: 'sturdy brown pill with a stone texture', pill_insight: 'gold pill with an eye-like swirl', pill_trib: 'purple pill crackling with lightning',
  pill_atk: 'blood-red spiky pill', pill_def: 'metallic gold pill with an armored shell pattern', pill_spd: 'light-green pill with wind streaks',
  pill_cult1: 'cyan pill with a spiral', pill_cult2: 'larger cyan pill with a double spiral and glow', pill_bone: 'translucent white marrow-cleansing pill',
  pill_wu: 'indigo pill with a single star dot', pill_soul: 'ghostly pale-blue pill', pill_xin: 'calm white-green pill',
  // 符箓
  tali_fire1: 'yellow paper talisman with a red flame rune', tali_fire2: 'dark-blue paper talisman with a gold flame rune', tali_fire3: 'gold paper talisman with a blazing flame rune', tali_fire4: 'glowing white-gold talisman with a flame rune and fire aura',
  tali_thunder1: 'yellow paper talisman with a purple lightning rune', tali_thunder2: 'dark-blue talisman with a gold lightning rune', tali_thunder3: 'gold talisman with a crackling lightning rune', tali_thunder4: 'glowing white-gold talisman wrapped in lightning',
  tali_ice1: 'yellow paper talisman with a blue snowflake rune', tali_ice2: 'dark-blue talisman with a silver snowflake rune', tali_ice3: 'gold talisman frosted with ice crystals',
  tali_sword1: 'yellow paper talisman with a silver sword rune', tali_sword2: 'dark-blue talisman with a gold sword rune', tali_sword3: 'gold talisman with a glowing sword rune', tali_sword4: 'glowing white-gold talisman with sword light',
  tali_shield1: 'yellow paper talisman with a gold shield aura', tali_shield2: 'dark-blue talisman with a golden barrier rune', tali_shield3: 'gold talisman radiating a golden barrier',
  tali_heal1: 'yellow paper talisman with a green leaf rune', tali_heal2: 'dark-blue talisman with a green leaf rune', tali_heal3: 'gold talisman with a glowing green leaf rune',
  tali_haste: 'yellow paper talisman with a green wind rune', tali_seal: 'yellow paper talisman bound by black chains', tali_weak: 'yellow paper talisman tied with red rope', tali_escape: 'yellow paper talisman with a brown earth rune sinking into the ground',
  // 阵盘（材质随阶：青铜 → 玉 → 金 → 星辰）
  array_qi1: 'small bronze array disc with a cyan spiral pattern', array_qi2: 'jade array disc with a cyan spiral', array_qi3: 'gold array disc with a glowing cyan spiral', array_qi4: 'starry array disc with a radiant cyan vortex',
  array_ward1: 'bronze array disc with a hexagram shield pattern', array_ward2: 'jade array disc with a turtle-shell shield pattern', array_ward3: 'gold array disc with a glowing layered barrier',
  array_trib1: 'jade array disc with a lightning-rod pattern', array_trib2: 'gold array disc channeling lightning into its center', array_trib3: 'starry array disc with nine lightning rings',
  array_trap1: 'bronze array disc with a green maze pattern', array_trap2: 'jade array disc with a misty maze pattern', array_trap3: 'gold array disc with a glowing net pattern',
  array_kill1: 'bronze array disc with crossed silver swords', array_kill2: 'jade array disc with seven red sword marks', array_kill3: 'gold array disc ringed by glowing swords',
  // 种子、灵兽蛋、令牌、杂项
  seed1: 'small pale-green seed', seed2: 'red-orange seed', seed3: 'purple-striped seed', seed4: 'ice-blue seed', seed5: 'dark-blue seed with star specks', seed6: 'dark-red twisted seed',
  egg_wolf: 'grey egg with claw-mark pattern', egg_snake: 'green scaly egg', egg_ape: 'brown mottled egg', egg_bird: 'red-gold egg with flame pattern',
  egg_turtle: 'dark-blue egg with a hexagon shell pattern', egg_golem: 'stone heart with a glowing amber core', egg_ghost: 'small lantern holding a blue ghost flame', egg_dragon: 'large egg with thunder-blue scales and sparks',
  token_shengxian: 'jade token plaque carved with a flying crane', token_shenyu: 'gold divine token with a sun-disk carving',
  map_fragment: 'torn scrap of an old treasure map', beast_food: 'small dish of round brown pet-food pills',
};

// ───────── 装备：形状 + 品阶材质 + 元素点缀 ─────────
export const EQUIP_SHAPE = {
  sword: 'straight double-edged jian sword, diagonal from lower-left hilt to upper-right tip',
  blade: 'single-edged dao saber with a curved blade, diagonal',
  staff: 'magic staff with an ornate head, diagonal',
  fan: 'open folding fan', whisk: 'daoist horsetail whisk (fuchen) with a long handle',
  armor: 'chest armor cuirass, front view', robe: 'daoist robe laid flat, front view',
  pendant: 'jade pendant with a tassel', ring: 'finger ring with a gem', bracelet: 'bangle bracelet',
  boat: 'small flying boat seen from the side', gourd: 'large riding gourd trailing cloud', lotus: 'lotus-flower throne platform',
  bag: 'drawstring storage pouch', sring: 'storage ring with a large square gem',
  mirror: 'round hand mirror with a carved back', furnace: 'alchemy furnace with three legs and a lid',
  bell: 'hanging bronze bell', seal: 'square seal stamp with a beast-shaped handle', disc: 'round array compass plate',
  pagoda: 'miniature multi-tier pagoda', cauldron: 'three-legged ding cauldron', hulu: 'small treasure gourd releasing a swirl of energy',
  amulet: 'heart-protecting mirror amulet on a cord', crystal: 'floating faceted law crystal',
};
export const GRADE_LOOK = {
  1: 'plain iron, wood or cloth, dull colors', 2: 'bronze and brass, simple decoration', 3: 'polished steel with jade trim, cool tones',
  4: 'dark violet steel, subtle glow', 5: 'gold trim and teal gems, soft aura', 6: 'starry metal with a green-jade spirit glow',
  7: 'holy gold with radiant highlights', 8: 'immortal white and lilac with cloud patterns', 9: 'imperial crimson and red-gold, heavy ornament',
  10: 'white-gold with a violet chaos aura and glowing dao runes',
};
export const ELEM_LOOK = {
  ice: 'frost-blue ice accents', thunder: 'purple lightning accents', fire: 'flame accents', water: 'blue wave accents', wind: 'green wind swirls',
  light: 'golden light rays', dark: 'black-red miasma', metal: 'bright silver sheen', earth: 'brown-yellow earth tones', space: 'starry void ripples',
  time: 'clock-like rings', soul: 'ghostly blue soul glow', chaos: 'grey iridescent chaos glow', wood: 'green vine accents',
};

// ───────── 界面图标 ─────────
export const SKILL_DESC = {
  icon_main: 'cultivation manual: rolled scroll with a meditating-figure seal', icon_atk: 'attack art: sword slash arc',
  icon_def: 'defense art: round golden shield', icon_move: 'movement art: foot stepping on a cloud with speed lines',
  icon_aux: 'support art: glowing talisman with a plus-shaped sparkle', icon_soul: 'soul art: glowing third eye with blue flame',
  icon_forbid: 'forbidden art: red blood seal with a skull', icon_body: 'body art: clenched fist with golden aura', icon_array: 'formation art: glowing array circle',
};
export const EMBLEM_DESC = {
  sect_0: 'alliance or holy-land emblem: white cloud ring around a golden sun, round badge',
  sect_1: 'sword-sect emblem: upright silver sword inside a teal ring',
  sect_2: 'alchemy-sect emblem: bronze cauldron with a green leaf',
  sect_3: 'demonic-sect emblem: red blood moon behind black horns',
  sect_4: 'merchant or clan emblem: gold square-holed coin with a jade knot',
  sect_5: 'beast-taming emblem: brown beast claw inside a green ring',
  sect_6: 'formation or forge emblem: eight-trigram ring with a hammer',
  sect_7: 'buddhist emblem: golden lotus with a dharma wheel',
};
export const MAPICON_DESC = {
  mapicon_city: 'walled city gate', mapicon_town: 'small village house', mapicon_sect: 'curved pagoda roof with a flag',
  mapicon_forest: 'round pine tree', mapicon_mountain: 'twin mountain peaks', mapicon_mine: 'crossed pickaxe and ore',
  mapicon_cave: 'dark cave mouth in rock', mapicon_demon: 'red horned skull', mapicon_battlefield: 'crossed swords',
  mapicon_ruin: 'broken stone pillar', mapicon_forbidden: 'red seal stamp with chains', mapicon_tomb: 'tombstone',
  mapicon_island: 'island with a palm-like tree', mapicon_star: 'four-pointed star', mapicon_rift: 'purple jagged crack in space',
  mapicon_road: 'wooden signpost', mapicon_secret: 'swirling cyan portal', mapicon_event: 'golden starburst exclamation glow (no text)',
  mapicon_lock: 'iron padlock', mapicon_player: 'cyan diamond map pin with a tiny figure',
};
export const APP_ICON_DESC = 'game app icon: a silver flying sword over a misty mountain peak and a pale moon, dark teal background, square, fills the whole cell';

// ───────── 妖兽与首领（朝左） ─────────
export const BEAST_DESC = {
  wolf: 'demon wolf: lean grey wolf with glowing green eyes and wind-swept fur',
  snake: 'spirit snake: coiled green python with jade scales and a small horn',
  ape: 'mountain ape: hulking brown ape with a stone-grey face and long arms',
  bird: 'spirit bird: fiery red-gold crane-like bird with flame tail feathers',
  turtle: 'black tortoise: dark-blue turtle with a rune-etched shell and snake-like tail',
  golem: 'stone spirit: hunched rock golem with glowing amber cracks',
  ghost: 'wraith: tattered pale-blue ghost with long sleeves and hollow eyes',
  dragon: 'flood dragon (jiao): serpentine blue dragon without wings, thunder sparks along its body',
};
export const BOSS_DESC = {
  wolf: 'wolf king: giant silver-white wolf with a mane of wind and a scar over one eye',
  snake: 'serpent queen: massive emerald python with a crown-like crest and venom mist',
  ape: 'titan ape: towering ape covered in rock armor, fists glowing with earth energy',
  bird: 'phoenix-like fire bird: huge bird wreathed in flames, spread wings',
  turtle: 'ancient black tortoise: mountain-sized turtle with a shrine on its shell, water swirling',
  golem: 'stone colossus: giant rune-covered golem with a glowing core in its chest',
  ghost: 'ghost lord: wraith in black-red robes holding a soul lantern, many faces in the mist',
  dragon: 'thunder dragon king: coiled azure dragon with antlers, lightning crackling, glowing eyes',
};

// ───────── 人物半身像（每格一人；男女各 16） ─────────
export const PORTRAIT_M = [
  'young village boy, simple brown clothes, hopeful eyes', 'scholar in blue robe with topknot and hairpin', 'muscular martial artist with headband',
  'cold young swordsman in white robe, sword hilt at shoulder', 'kind old daoist with long white beard and whisk', 'bald young monk with prayer beads',
  'scarred mercenary with stubble and leather armor', 'smiling merchant with round hat and coin purse', 'demonic cultivator with pale skin, red eyes, black-red robe',
  'noble young master in embroidered purple robe and jade crown', 'middle-aged sect elder with stern face and grey goatee', 'hunter with fur cloak and bow',
  'alchemist with soot marks and herb pouch', 'blacksmith-forger with rolled sleeves and hammer', 'mysterious masked man in dark hood', 'ancient immortal with glowing eyes and flowing silver hair',
];
export const PORTRAIT_F = [
  'young village girl with braids and plain clothes', 'gentle lady in pale-green robe with hair bun', 'fierce swordswoman with ponytail and red ribbon',
  'cold beauty in white with veil hairpiece', 'cheerful herb-gatherer with basket strap', 'buddhist nun with shaved head and calm smile',
  'female mercenary with short hair and leather bracers', 'wealthy merchant lady with gold hairpins', 'demonic seductress in black-red robe with crimson lips',
  'noble princess in embroidered robe and phoenix hairpin', 'stern middle-aged female sect elder', 'beast tamer with fur collar and fox companion on shoulder',
  'alchemist girl with bright eyes and a small cauldron charm', 'formation master with talisman-covered sleeves', 'masked assassin with dark scarf', 'ancient immortal goddess with glowing eyes and floating ribbons',
];

// ───────── 场景插画 ─────────
export const SCENE_DESC = {
  scene_village: 'mortal village at the foot of hills: thatched houses, rice fields, path, distant mountains',
  scene_city: 'bustling walled city street: tiled roofs, lanterns, shop banners, city wall behind',
  scene_market: 'night market street with stalls, lanterns and crowds of silhouettes',
  scene_sect: 'cultivation sect on a mountain: grand halls, long stone stairs, floating clouds',
  scene_forest: 'deep ancient forest with mossy trees, ferns and shafts of light',
  scene_mount: 'rugged mountain ridge with pine trees on cliffs and sea of clouds',
  scene_mine: 'underground mine tunnel with wooden supports and glowing ore veins',
  scene_cave: 'dark cave with stalactites, underground pool and faint blue glow',
  scene_forbidden: 'forbidden demonic valley: red mist, dead trees, bones, blood-red sky',
  scene_ruin: 'ancient battlefield ruins: broken pillars, rusted swords in the ground, dusk',
  scene_t2: 'immortal island in a vast sea: floating pavilions, waterfalls into the ocean',
  scene_t3: 'celestial platform above the clouds: white jade terrace, rainbow light, heavenly gate',
  scene_star: 'starry void: floating rock islands, nebula, distant planets',
};
export const PANEL_DESC = {
  trib_thunder: 'heavenly tribulation: black storm clouds with a vortex, purple lightning striking down',
  trib_nine: 'ninefold tribulation: massive thunder vortex with nine rings of golden-purple lightning',
  trib_heart: 'inner-demon tribulation: dark red mist with ghostly shadows and a cracked mirror',
  trib_five: 'five-element tribulation: sky split into fire, water, wood, metal and earth zones',
  trib_immortal: 'immortal tribulation: golden clouds parting, celestial thunder made of light',
  trib_dao: 'great dao tribulation: giant glowing rune circles in the sky, rays of law',
  trib_chaos: 'chaos tribulation: grey-black swirling chaos with multicolored lightning',
  trib_emperor: 'emperor tribulation: crimson-gold sky, a colossal shadowy hand descending',
  trib_ancient: 'era tribulation: cosmic scene with a shattered moon and falling stars',
  bg_break: 'breakthrough moment: a meditating cultivator silhouette bursting with golden light, clouds swirling outward',
  bg_death: 'death: lone tombstone on a hill at dusk, withered tree, scattered petals',
  cover: 'game cover art: a young cultivator standing on a cliff edge facing a vast sea of clouds, floating mountains and a flying sword, moonrise (no text)',
};

// ───────── 地表图块（无缝平铺，正俯视） ─────────
export const GROUND_DESC = {
  grass0: 'short green grass', grass1: 'lush green grass with small clover', grass2: 'darker green grass with tiny flowers',
  dirt: 'brown packed dirt path', stone: 'grey stone paving slabs', stone2: 'dark cave rock floor',
  plank: 'wooden floor planks', sand: 'pale yellow sand', snow: 'white snow with blue shadows', rock: 'rough grey rocky ground',
  demon: 'cracked dark-purple demonic ground with red veins', ruin: 'broken ancient stone tiles with moss',
  water0: 'clear blue water with light ripples', cloud: 'soft white cloud surface', void: 'dark void with faint purple specks',
  star0: 'night-blue starry sand with tiny stars', lava0: 'glowing orange lava with dark crust', blood0: 'dark red blood pool',
  farm: 'tilled farm soil rows', herbfield: 'herb garden soil with small green sprouts',
};
// 其余动画帧（water1/water2/star1/lava1/blood1）由脚本平移首帧生成；64 个边缘过渡图块由脚本从基底图块自动生成。

export const DECOR_DESC = {
  tuft: 'small grass tufts', flowers_w: 'tiny white and yellow flowers', flowers_p: 'tiny pink and purple flowers', pebbles: 'few small pebbles',
  mushroom: 'small cluster of red mushrooms', leaves: 'scattered autumn leaves', petals: 'scattered pink petals', bones: 'scattered bones',
  skull: 'single skull', crack: 'ground crack', rune_mark: 'faint glowing rune carved in the ground', moss: 'moss patches',
  shell: 'small seashells', blood: 'blood splatter', embers: 'glowing embers', stardust: 'sparkling stardust',
  lily: 'lily pads on water', reed: 'reeds', stepping: 'round stepping stones', sword_broken: 'broken sword stuck in the ground',
  snowdrift: 'small snowdrift', glowmoss: 'glowing cyan moss', rails: 'short mine-cart rail section', cloudwisp: 'small cloud wisp',
};

export const PROP_DESC = {
  pine: 'pine tree', pine_snow: 'snow-covered pine tree', pine_dark: 'dark gnarled pine tree', broadleaf: 'broadleaf tree, summer green',
  broadleaf_autumn: 'broadleaf tree, autumn orange', broadleaf_winter: 'bare broadleaf tree with snow', broadleaf_dark: 'withered dark tree with purple leaves',
  peach: 'peach-blossom tree in pink bloom', spirit_tree: 'spirit tree with glowing cyan leaves', bamboo: 'cluster of bamboo', dead: 'dead tree', dead_grey: 'grey petrified dead tree',
  rock: 'small rock', boulder: 'large mossy boulder', cliff: 'rocky cliff face segment', cliff_top: 'cliff top edge with grass', stalagmite: 'stalagmite',
  meteor: 'small glowing meteorite', spike: 'sharp rock spike', ore: 'grey ore deposit', ore_pur: 'purple crystal ore deposit', ore_gol: 'gold ore deposit',
  herb: 'green spirit herb plant', herb_red: 'red spirit herb plant', herb_pur: 'purple spirit herb plant', bush: 'round green bush', bush_flower: 'flowering bush',
  lantern: 'red paper lantern on a wooden post', stone_lamp: 'stone garden lantern', lion: 'stone guardian lion statue', stele: 'stone stele tablet (no readable text)',
  sword_float: 'flying sword hovering point-down with glow', burner: 'bronze incense burner with smoke', furnace: 'alchemy furnace with fire beneath', banner: 'tall sect banner on a pole',
  flag: 'small flag on a pole', well: 'stone water well with roof', stall: 'market stall with awning and goods', stall_black: 'shady black-market stall with dark cloth',
  crates: 'stacked wooden crates', fence: 'wooden fence segment', remains: 'skeletal remains', skullpile: 'pile of skulls', pillar: 'red lacquered pillar', pillar_broken: 'broken stone pillar',
  rune0: 'glowing teleport rune circle on the ground', rune1: 'glowing summoning array circle on the ground', crystal: 'tall cyan crystal', crystal_pur: 'tall purple crystal', crystal_gol: 'tall gold crystal',
  grave: 'small grave mound', tombstone: 'stone tombstone', cushion: 'meditation cushion', sign_exit: 'wooden exit signpost with arrow', sign_trail: 'wooden trail marker',
  board: 'wooden bounty notice board with papers', wall: 'stone wall segment', cart: 'small wooden cart', buddha: 'stone buddha statue', rack: 'weapon rack with spears',
  disc: 'small round array plate on the ground', haystack: 'haystack', drum: 'large war drum on a stand',
};

export const BUILDING_DESC = {
  alchemy: 'alchemy hall', arena: 'martial arena platform', beast: 'spirit-beast pen and stable', dorm: 'disciple dormitory', forge: 'forge workshop with chimney',
  garden: 'medicinal herb garden with fence', hall: 'main sect hall', library: 'scripture library pavilion', mine: 'spirit-stone mine entrance', qi: 'qi-gathering array platform',
  vault: 'treasury vault building', ward: 'protective array pylon tower',
  ascend: 'ascension altar with pillars and glowing beam', auction: 'auction house', cave: 'cave dwelling entrance in a rock face with a door', demon_hall: 'demonic hall with skull ornaments and red lanterns',
  gate: 'sect mountain gate (paifang archway)', guild: 'adventurers guild hall with notice board', house: 'commoner house with tiled roof', house2: 'two-story town house',
  hut: 'thatched hut', hut2: 'small wooden shack', inn: 'inn with hanging lanterns and sign flag (no text)', market: 'market pavilion with stalls', pagoda: 'tall multi-tier pagoda',
  portal: 'stone teleportation gate with swirling portal', shrine_ruin: 'ruined small shrine', temple: 'buddhist temple', tomb: 'ancient tomb entrance with stone doors',
};
export const TIER_LOOK = { 1: 'tier 1: small and modest, plain wooden walls, single roof', 2: 'tier 2: larger, stone foundation, carved beams, small banners', 3: 'tier 3: grand, gold trim, glowing ornaments, extra roof level' };

export const FX_DESC = {
  fx_slash: 'white-silver crescent slash arc', fx_hit: 'white-yellow impact burst with sparks', fx_crit: 'big gold-white critical-hit burst with star shards',
  fx_sword: 'flying sword projectile with light trail, then sword-light burst on impact', fx_swordqi: 'crescent of cyan sword qi flying right, then splitting burst',
  fx_flame: 'fireball flying right, then fiery explosion', fx_frost: 'ice shard flying right, then ice crystal shatter', fx_bolt: 'small lightning bolt flying right, then electric burst',
  fx_orb: 'glowing spirit orb flying right, then ring burst', fx_beam: 'cyan energy beam pulse flying right, then flash', fx_wind: 'green wind blade flying right, then swirling gust',
  fx_thunder: 'purple lightning strike from above', fx_quake: 'earth spikes and rock shards bursting from the ground', fx_wave: 'blue water wave crashing',
  fx_poison: 'green poison cloud bubbling', fx_dark: 'black-red miasma tendrils', fx_soul: 'ghostly blue soul flames swirling', fx_light: 'golden holy light pillar',
  fx_void: 'purple void rift opening and closing', fx_time: 'clock-face rune ring rotating with sand particles', fx_chaos: 'multicolor chaos vortex',
  fx_array: 'glowing array circle expanding on the ground', fx_shield: 'golden hexagonal barrier forming', fx_heal: 'green healing sparkles rising',
  fx_treasure: 'golden treasure flash with spinning artifact glow', fx_levelup: 'golden pillar of light with rising sparkles',
};

// ───────── 中文名（地表、装饰、道具、建筑、特效、界面） ─────────
export const CN = {
  grass0: '草地', grass1: '茂草', grass2: '深草', dirt: '土路', stone: '石板', stone2: '洞窟岩地', plank: '木地板', sand: '沙地', snow: '雪地', rock: '碎岩地',
  demon: '魔土', ruin: '残破石砖', water0: '水面', cloud: '云地', void: '虚空', star0: '星砂', lava0: '岩浆', blood0: '血池', farm: '农田', herbfield: '药田',
  tuft: '草丛', flowers_w: '白黄野花', flowers_p: '粉紫野花', pebbles: '碎石', mushroom: '蘑菇', leaves: '落叶', petals: '花瓣', bones: '骸骨', skull: '头骨', crack: '地裂',
  rune_mark: '地面符文', moss: '苔藓', shell: '贝壳', blood: '血迹', embers: '余烬', stardust: '星尘', lily: '睡莲', reed: '芦苇', stepping: '踏石', sword_broken: '断剑',
  snowdrift: '雪堆', glowmoss: '荧光苔', rails: '矿轨', cloudwisp: '云絮',
  pine: '松树', pine_snow: '雪松', pine_dark: '枯松', broadleaf: '阔叶树', broadleaf_autumn: '秋树', broadleaf_winter: '冬树', broadleaf_dark: '魔化树', peach: '桃花树',
  spirit_tree: '灵树', bamboo: '竹丛', dead: '枯树', dead_grey: '石化枯树', rock: '岩石', boulder: '巨石', cliff: '崖壁', cliff_top: '崖顶', stalagmite: '石笋', meteor: '陨石',
  spike: '石刺', ore: '矿脉', ore_pur: '紫晶矿', ore_gol: '金矿', herb: '灵草', herb_red: '赤灵草', herb_pur: '紫灵草', bush: '灌木', bush_flower: '花丛', lantern: '灯笼',
  stone_lamp: '石灯', lion: '石狮', stele: '石碑', sword_float: '悬剑', burner: '香炉', furnace: '丹炉', banner: '宗门旗', flag: '小旗', well: '水井', stall: '摊位',
  stall_black: '黑市摊', crates: '木箱', fence: '篱笆', remains: '遗骸', skullpile: '骷髅堆', pillar: '朱柱', pillar_broken: '断柱', rune0: '传送阵纹', rune1: '召唤阵纹',
  crystal: '青晶', crystal_pur: '紫晶', crystal_gol: '金晶', grave: '坟包', tombstone: '墓碑', cushion: '蒲团', sign_exit: '出口路牌', sign_trail: '路标', board: '告示板',
  wall: '石墙', cart: '推车', buddha: '石佛', rack: '兵器架', disc: '阵盘', haystack: '草垛', drum: '战鼓',
  alchemy: '丹房', arena: '演武场', beast: '灵兽苑', dorm: '弟子居', forge: '炼器坊', garden: '药园', hall: '主殿', library: '藏经阁', mine: '灵矿', qi: '聚灵阵',
  vault: '宝库', ward: '护山阵', ascend: '飞升台', auction: '拍卖行', cave: '洞府', demon_hall: '魔殿', gate: '山门', guild: '悬赏堂', house: '民居', house2: '楼房',
  hut: '茅屋', hut2: '木屋', inn: '客栈', market: '坊市', pagoda: '宝塔', portal: '传送门', shrine_ruin: '破庙', temple: '寺庙', tomb: '古墓',
  fx_slash: '斩击', fx_hit: '命中', fx_crit: '暴击', fx_sword: '飞剑', fx_swordqi: '剑气', fx_flame: '火球', fx_frost: '冰锥', fx_bolt: '雷弹', fx_orb: '灵珠', fx_beam: '光束',
  fx_wind: '风刃', fx_thunder: '落雷', fx_quake: '地刺', fx_wave: '水浪', fx_poison: '毒雾', fx_dark: '魔气', fx_soul: '魂火', fx_light: '圣光', fx_void: '虚空裂隙',
  fx_time: '时光', fx_chaos: '混沌', fx_array: '阵法', fx_shield: '护盾', fx_heal: '治疗', fx_treasure: '法宝', fx_levelup: '突破升级',
  icon_main: '主修功法', icon_atk: '攻击功法', icon_def: '防御功法', icon_move: '身法', icon_aux: '辅助功法', icon_soul: '神魂功法', icon_forbid: '禁术', icon_body: '炼体功法', icon_array: '阵法',
  sect_0: '徽记·联盟/圣地', sect_1: '徽记·剑宗', sect_2: '徽记·丹宗', sect_3: '徽记·魔道', sect_4: '徽记·商会/古族', sect_5: '徽记·御兽', sect_6: '徽记·阵宗/器宗', sect_7: '徽记·佛门',
  mapicon_city: '城池', mapicon_town: '村镇', mapicon_sect: '宗门', mapicon_forest: '山林', mapicon_mountain: '山岳', mapicon_mine: '矿脉', mapicon_cave: '洞窟', mapicon_demon: '魔域',
  mapicon_battlefield: '战场', mapicon_ruin: '遗迹', mapicon_forbidden: '禁地', mapicon_tomb: '古墓', mapicon_island: '海岛', mapicon_star: '星域', mapicon_rift: '裂隙', mapicon_road: '道路',
  mapicon_secret: '秘境', mapicon_event: '事件', mapicon_lock: '未解锁', mapicon_player: '玩家位置', app_icon: '应用图标',
  scene_village: '村庄', scene_city: '城池', scene_market: '坊市夜景', scene_sect: '宗门', scene_forest: '山林', scene_mount: '山岭', scene_mine: '矿洞', scene_cave: '洞窟',
  scene_forbidden: '魔域禁地', scene_ruin: '古战场遗迹', scene_t2: '仙岛', scene_t3: '天台', scene_star: '星空',
  trib_thunder: '雷劫', trib_nine: '九九雷劫', trib_heart: '心魔劫', trib_five: '五行劫', trib_immortal: '仙劫', trib_dao: '大道劫', trib_chaos: '混沌劫', trib_emperor: '帝劫', trib_ancient: '纪元劫',
  bg_break: '突破', bg_death: '身死', cover: '封面',
};

// ───────── 第二期（批次 6–8）：界面一新、世界地图、人物分层，描述用中文 ─────────
export const GRADE_CN = ['', '凡阶', '黄阶', '玄阶', '地阶', '天阶', '灵阶', '圣阶', '仙阶', '帝阶', '道阶'];
/** 品阶边框：同一套造型，从朴素到华丽逐级递进，颜色与游戏内品阶文字色一致 */
export const FRAME_DESC = ['',
  '灰白色（#c8ccd4）细边方框，最朴素，四角无装饰',
  '土黄色（#d9c36a）细边方框，四角各一个小方钉',
  '天蓝色（#7fb7ff）方框，四角小三角角饰',
  '古铜棕金色（#c9a26a）方框，边框稍粗，四角小云纹',
  '青碧色（#7fe3e0）方框，四角云纹角饰，上下边中点各一颗小玉珠',
  '翠绿色（#8ee28e）方框，四角藤叶纹角饰，边框内侧一道细亮线',
  '金色（#ffd76a）双线方框，四角华丽的如意云头，边中点有小宝石',
  '粉紫色（#ff9ad5）双线方框，四角莲瓣角饰，边框有细小的光点',
  '赤金色（#ff7a5a 与金色）粗边方框，四角龙爪形角饰，边中点有红宝石',
  '白金与紫色流光（#ffffff、#b98cf0、#7fe0d0）粗边方框，四角星芒角饰，边框上有多色流光点，最华丽',
];
/** 世界地图：在保持参考图的海岸线、山脉、河流与地点位置的前提下，各界的整体色调与地貌风格 */
export const MAP_LOOK = [
  '整体色调：青绿平原、黄褐丘陵、深绿森林、蓝色海洋，田园牧歌、人间烟火。',
  '整体色调：青山绿水、云雾缭绕的仙山、灵脉发出淡青色微光，宗门林立。',
  '整体色调：浓郁的灵雾，紫蓝与青白交织，巨木与浮空山石，妖域部分偏暗绿。',
  '整体色调：金白色仙云、琼楼玉宇般的仙山、金色河流，天光明亮。',
  '整体色调：神祇遗骸化成的山脉，暗金与石灰色，法则符文在大地上发光。',
  '整体色调：灰紫色混沌海，漂浮的大陆碎块，翻涌的混沌气流，色彩浑浊神秘。',
  '整体色调：深蓝星空中的古老石路，连接悬浮的界域碎片，星光点点。',
  '整体色调：近乎纯白的原初之光，淡金与淡青的道纹流淌，极简而神圣。',
];
const OUTFIT_CN = { cloth: '粗布衣', robe: '道袍', martial: '劲装', fayi: '法衣', demon: '魔袍', monk: '僧衣', noble: '华服' };
const OUTFIT_DESC = {
  cloth: '朴素的粗布短衣长裤，腰间系布带，打补丁的平民装束',
  robe: '宽袖交领道袍，长及脚踝，腰带垂下，衣摆随步伐摆动',
  martial: '利落的束袖劲装，护腕、绑腿、短披风，适合打斗',
  fayi: '飘逸的多层法衣，大袖与披帛，衣摆有云纹',
  demon: '暗色魔道长袍，高立领，肩部有尖角护肩，衣摆破碎如烟',
  monk: '僧人袈裟，一侧肩斜披，内衬短褂，腰系绳带',
  noble: '贵气华服，宽袖锦袍，领口与袖口有织金滚边，腰佩玉饰',
};
const HAIR_DESC = ['束发髻（头顶一个发髻，男子）', '披肩长发（男女通用）', '高马尾（男女通用）', '双丫髻（头两侧各一个小髻，女子）', '短发（男子）', '光头（只有极少的头皮阴影，几乎为空）', '束发冠（发髻上戴小冠，男子）', '长发簪（长发挽起插一支簪，女子）'];
const WEAPON_DESC = { sword: '细长的直剑', staff: '顶端有饰物的法杖', blade: '宽背单刀', fan: '折扇' };
const ACC_DESC = { hat: '宽檐斗笠', mask: '遮住下半张脸的面罩', halo: '头后一圈淡金色光环' };
const ORDER = ['body', 'outfit', 'hair', 'weapon', 'acc', 'fx'];
export const charOrder = id => ORDER.indexOf(id.split('_')[1]) * 100 + (parseInt(id.split('_').pop(), 10) || 0);
export function CHAR_LAYER_CN(id) {
  const [, kind, v] = id.split('_');
  if (kind === 'body') return v === 'f' ? '身体（女）' : '身体（男）';
  if (kind === 'outfit') return '服装·' + OUTFIT_CN[v];
  if (kind === 'hair') return '发型·' + HAIR_DESC[+v].split('（')[0];
  if (kind === 'weapon') return '武器·' + { sword: '剑', staff: '法杖', blade: '刀', fan: '扇' }[v];
  if (kind === 'acc') return '饰品·' + { hat: '斗笠', mask: '面罩', halo: '光环' }[v];
  return '御剑特效';
}
export function CHAR_LAYER_DESC(id) {
  const [, kind, v] = id.split('_');
  if (kind === 'body') return `${v === 'f' ? '女性' : '男性'}的光身体（只有皮肤、贴身白色内衬和鞋），头部、手臂、腿按参考图的动作排列。皮肤全部用品红色阶绘制。`;
  if (kind === 'outfit') return `只画衣服：${OUTFIT_DESC[v]}。不要画头、手、脚的皮肤（参考图中露出的皮肤处保持品红色），衣服主体用绿色阶、镶边与腰带用蓝色阶、内衬可用白灰色。`;
  if (kind === 'hair') return `只画头发：${HAIR_DESC[+v]}。头发全部用黄色阶绘制，发饰可用金色或玉色。`;
  if (kind === 'weapon') return `只画手中的武器：${WEAPON_DESC[v]}，位置和角度跟随参考图的每一帧（攻击帧挥出、施法帧举起）。握持的手指保持品红色。`;
  if (kind === 'acc') return `只画饰品：${ACC_DESC[v]}，跟随参考图每一帧头部的位置。用固定颜色（不用标记色）。`;
  return '只画脚下的御剑特效：一柄横放的飞剑与青白色剑光拖尾，只出现在参考图中有内容的帧（飞行帧），其余帧保持空白。用固定颜色。';
}
