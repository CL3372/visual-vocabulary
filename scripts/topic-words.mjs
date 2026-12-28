/**
 * How to say the topic word itself in the ten page languages. People search "wine in japanese"
 * or "holidays in spanish" to get that one word, so the language pages answer it first.
 * Order: es, pt, pt-BR, fr, de, it, ja, zh, ko, ru. "word|romanisation" for non-Latin scripts.
 */
const ORDER = ['es', 'pt', 'pt-br', 'fr', 'de', 'it', 'ja', 'zh', 'ko', 'ru'];

const WORDS = {
  'Holidays': ['días festivos', 'feriados', 'feriados', 'jours fériés', 'Feiertage', 'giorni festivi', '祝日|shukujitsu', '节日|jiérì', '공휴일|gonghyuil', 'праздники|prazdniki'],
  'Wine': ['vino', 'vinho', 'vinho', 'vin', 'Wein', 'vino', 'ワイン|wain', '葡萄酒|pútáojiǔ', '와인|wain', 'вино|vino'],
  'Dishes': ['platos', 'pratos', 'pratos', 'plats', 'Gerichte', 'piatti', '料理|ryōri', '菜肴|càiyáo', '요리|yori', 'блюда|blyuda'],
  'Drinks': ['bebidas', 'bebidas', 'bebidas', 'boissons', 'Getränke', 'bevande', '飲み物|nomimono', '饮料|yǐnliào', '음료|eumnyo', 'напитки|napitki'],
  'Meat': ['carne', 'carne', 'carne', 'viande', 'Fleisch', 'carne', '肉|niku', '肉|ròu', '고기|gogi', 'мясо|myaso'],
  'Seafood': ['mariscos', 'marisco', 'frutos do mar', 'fruits de mer', 'Meeresfrüchte', 'frutti di mare', 'シーフード|shīfūdo', '海鲜|hǎixiān', '해산물|haesanmul', 'морепродукты|moreprodukty'],
  'Vegetables': ['verduras', 'legumes', 'legumes', 'légumes', 'Gemüse', 'verdure', '野菜|yasai', '蔬菜|shūcài', '채소|chaeso', 'овощи|ovoshchi'],
  'Fruits': ['frutas', 'frutas', 'frutas', 'fruits', 'Obst', 'frutta', '果物|kudamono', '水果|shuǐguǒ', '과일|gwail', 'фрукты|frukty'],
  'Desserts': ['postres', 'sobremesas', 'sobremesas', 'desserts', 'Nachspeisen', 'dolci', 'デザート|dezāto', '甜点|tiándiǎn', '디저트|dijeoteu', 'десерты|deserty'],
  'Sports': ['deportes', 'desportos', 'esportes', 'sports', 'Sportarten', 'sport', 'スポーツ|supōtsu', '运动|yùndòng', '스포츠|seupocheu', 'спорт|sport'],
  'Colors': ['colores', 'cores', 'cores', 'couleurs', 'Farben', 'colori', '色|iro', '颜色|yánsè', '색|saek', 'цвета|tsveta'],
  'Animals': ['animales', 'animais', 'animais', 'animaux', 'Tiere', 'animali', '動物|dōbutsu', '动物|dòngwù', '동물|dongmul', 'животные|zhivotnyye'],
  'Family': ['familia', 'família', 'família', 'famille', 'Familie', 'famiglia', '家族|kazoku', '家庭|jiātíng', '가족|gajok', 'семья|semya'],
  'Bathroom': ['baño', 'casa de banho', 'banheiro', 'salle de bains', 'Badezimmer', 'bagno', '浴室|yokushitsu', '卫生间|wèishēngjiān', '욕실|yoksil', 'ванная|vannaya'],
  'Kitchen': ['cocina', 'cozinha', 'cozinha', 'cuisine', 'Küche', 'cucina', '台所|daidokoro', '厨房|chúfáng', '부엌|bueok', 'кухня|kukhnya'],
  'Nature': ['naturaleza', 'natureza', 'natureza', 'nature', 'Natur', 'natura', '自然|shizen', '大自然|dàzìrán', '자연|jayeon', 'природа|priroda'],
  'Shapes': ['formas', 'formas', 'formas', 'formes', 'Formen', 'forme', '形|katachi', '形状|xíngzhuàng', '모양|moyang', 'фигуры|figury'],
  'Clothes': ['ropa', 'roupa', 'roupas', 'vêtements', 'Kleidung', 'vestiti', '服|fuku', '衣服|yīfu', '옷|ot', 'одежда|odezhda'],
  'Herbs & Spices': ['hierbas y especias', 'ervas e especiarias', 'ervas e especiarias', 'herbes et épices', 'Kräuter und Gewürze', 'erbe e spezie', 'ハーブとスパイス|hābu to supaisu', '香草和香料|xiāngcǎo hé xiāngliào', '허브와 향신료|heobeuwa hyangsinnyo', 'травы и специи|travy i spetsii'],
  'Nuts & Legumes': ['frutos secos y legumbres', 'frutos secos e leguminosas', 'nozes e leguminosas', 'noix et légumineuses', 'Nüsse und Hülsenfrüchte', 'frutta secca e legumi', 'ナッツと豆類|nattsu to mamerui', '坚果和豆类|jiānguǒ hé dòulèi', '견과류와 콩류|gyeongwaryuwa kongnyu', 'орехи и бобовые|orekhi i bobovyye'],
  'Dairy & Eggs': ['lácteos y huevos', 'laticínios e ovos', 'laticínios e ovos', 'produits laitiers et œufs', 'Milchprodukte und Eier', 'latticini e uova', '乳製品と卵|nyūseihin to tamago', '乳制品和鸡蛋|rǔzhìpǐn hé jīdàn', '유제품과 달걀|yujepumgwa dalgyal', 'молочные продукты и яйца|molochnyye produkty i yaytsa'],
};

/** English words with two everyday meanings: the second meaning gets its own answer. */
const SECOND = {
  'Holidays': { first: 'public holidays', second: 'time off', words: ['vacaciones', 'férias', 'férias', 'vacances', 'Urlaub', 'vacanze', '休暇|kyūka', '假期|jiàqī', '휴가|hyuga', 'отпуск|otpusk'] },
  'Dishes': { first: 'food', second: 'plates and bowls', words: ['vajilla', 'loiça', 'louça', 'vaisselle', 'Geschirr', 'stoviglie', '食器|shokki', '餐具|cānjù', '그릇|geureut', 'посуда|posuda'] },
};

const split = s => { const [word, roman] = s.split('|'); return { word, roman, text: roman ? `${word} (${roman})` : word }; };

export function topicWord(topicName, langKey) {
  const i = ORDER.indexOf(langKey);
  const list = WORDS[topicName];
  if (i < 0 || !list) return null;
  const s = SECOND[topicName];
  return { ...split(list[i]), second: s ? { firstMeaning: s.first, secondMeaning: s.second, ...split(s.words[i]) } : null };
}
export const TOPIC_WORD_TOPICS = Object.keys(WORDS);
