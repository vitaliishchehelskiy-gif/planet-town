// UI language (Playables: English is required; the locale comes only from the SDK's getLanguage,
// never from navigator.language). Russian for ru-* locales, English for everything else.
// Pure: no DOM, so sim modules can use it too.

const ru = (n, one, few, many) => {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
};

const STRINGS = {
  ru: {
    perSec: '/с',
    'hud.planet': 'Планета', 'hud.zoomIn': 'Приблизить', 'hud.zoomOut': 'Отдалить', 'hud.sound': 'Звук',
    'hud.quests': 'Задания', 'hud.achievements': 'Достижения', 'hud.close': 'Закрыть',
    'hint.first': 'Тапни по светящемуся кругу',

    'b.house': 'Домик', 'b.farm': 'Ферма', 'b.park': 'Парк', 'b.shop': 'Лавка', 'b.factory': 'Завод',
    'season.spring': 'Весна', 'season.summer': 'Лето', 'season.autumn': 'Осень', 'season.winter': 'Зима',
    'bonus.spring': 'Фермы ×1.5', 'bonus.summer': 'Лавки ×1.5', 'bonus.autumn': 'Домики ×1.5', 'bonus.winter': 'Заводы ×1.5',

    'spec.cottage': 'Коттедж', 'spec.hotel': 'Гостиница', 'spec.agro': 'Агрохолдинг', 'spec.apiary': 'Пасека',
    'spec.garden': 'Ботанический сад', 'spec.rides': 'Аттракционы', 'spec.bazaar': 'Базар', 'spec.museum': 'Музей',
    'spec.conveyor': 'Конвейер', 'spec.power': 'Электростанция',
    'specd.mul': 'Доход ×{x}', 'specd.tap': 'Тап по зданию ×{x}', 'specd.aura': '+{p}% соседям за уровень',
    'specd.parkMul': 'Бонус соседям ×{x}', 'specd.income': 'Свой доход {n}/с за уровень',
    'spec.title': 'Специализация', 'spec.text': '{name} достиг {level} уровня. Выбери, кем ему стать:', 'spec.later': 'Решу позже',

    'panel.build': 'Постройка', 'panel.instantBuild': '▶ Бесплатная постройка', 'panel.instantUp': '▶ Улучшить бесплатно',
    'card.locked': '🔒 заработай', 'card.park': '+12% соседям', 'card.free': '🎫 даром',
    'up.level': 'ур. {l}/{m}', 'up.income': 'Доход: {a}/с', 'up.incomeNext': 'Доход: {a}/с → {b}/с',
    'up.specNote': 'Выбери, кем станет здание — это навсегда', 'up.specBtn': '✨ Выбрать специализацию',
    'up.max': '⭐ Максимальный уровень', 'up.btn': 'Улучшить · 🪙 {c}',
    'note.aura': 'Соседям: +{a}%', 'note.auraNext': 'Соседям: +{a}% → +{b}%', 'note.auraIncome': '{aura} дохода',
    'note.nearby': 'Зданий рядом: {n}', 'note.neighbors': '🤝 Соседи: +{p}%', 'note.tap': '{icon} Тап ×{x}',
    'note.season': '{icon} Сезон: ×1.5', 'note.flare': '☀️ Вспышка: ×2',

    'toast.noCoins': 'Не хватает: {res}', 'toast.locked': 'Откроется после {n} 🪙 заработка',
    'toast.freeBuild': '🎫 Бесплатная постройка!', 'toast.maxLevel': '⭐ Максимальный уровень!',
    'toast.pickFree': '🎫 Выбери здание — постройка бесплатна', 'toast.needBuild': 'Построй первое здание — появятся задания',
    'toast.ticketQuest': '🎫 Золотой билет: следующая постройка бесплатна', 'toast.ticketPlus': '🎫 + золотой билет!',
    'toast.questDone': '📜 Задание выполнено: {text}', 'toast.achMany': '🏆 Новых достижений: {n}',
    'toast.cometMissed': '☄️ Комета улетела… следующая скоро!',

    'ad.offer': '▶ Реклама: ×{mul} (🪙 {amount})', 'ad.failReward': 'Реклама недоступна — награда начислена',
    'ad.failGift': 'Реклама недоступна — подарок начислен', 'ad.tryLater': 'Реклама недоступна, попробуй позже',
    'ad.demo': 'Реклама (демо)', 'ad.demoNote': 'Здесь будет реклама YouTube',
    take: 'Забрать',

    'chest.title': 'Сундук кометы', 'chest.text': 'Комета оставила подарок!',
    'flare.title': '☀️ Солнечная вспышка', 'flare.sub': 'Доход ×{mul} на {time}', 'flare.fail': 'Реклама недоступна — вспышка на {time}',
    'flare.btn': '▶ Доход ×2',
    'time.m': '{m} мин', 'time.h': '{h} ч', 'time.hm': '{h} ч {m} мин',
    'return.title': 'С возвращением!', 'return.text': 'Тебя не было {time}. Городок заработал{capped}:', 'return.capped': ' (максимум за {time})',
    'daily.title': 'Ежедневный подарок', 'daily.first': 'Заходи каждый день — подарок растёт!',
    'daily.streak': (p) => `${p.n} ${ru(p.n, 'день', 'дня', 'дней')} подряд — подарок растёт!`,
    'complete.title': 'Планета мечты!', 'complete.ok': 'Ура!',
    'complete.text': 'Все места застроены и улучшены до {l} уровня — новых зданий и улучшений больше нет. Городок продолжает приносить монеты, ловите кометы и собирайте подарки!',
    'planet.earth': 'Земля', 'planet.mars': 'Марс', 'planet.jupiter': 'Юпитер', 'planet.pluto': 'Плутон',
    'res.earth': 'монеты', 'res.mars': 'руда', 'res.jupiter': 'энергия', 'res.pluto': 'кристаллы',
    'pdesc.earth': 'Реки, леса и уютные городки. Валюта — монеты.',
    'pdesc.mars': 'Красная пустыня без воды и деревьев: кратеры, сухие каньоны, купола колонистов. Добывают руду.',
    'pdesc.jupiter': 'Газовый гигант: город парит над вечными облаками, дирижабли и плазменные реакторы. Копят энергию.',
    'pdesc.pluto': 'Ледяной край системы: тёмное небо днём, замёрзшие реки, ледяные шпили и светящиеся грибы. Ценятся кристаллы.',
    'b.mars.house': 'Жилой купол', 'b.mars.farm': 'Теплица', 'b.mars.park': 'Кактусовый сад', 'b.mars.shop': 'Космопорт', 'b.mars.factory': 'Рудник',
    'b.jupiter.house': 'Аэродом', 'b.jupiter.farm': 'Газосборник', 'b.jupiter.park': 'Небесный сад', 'b.jupiter.shop': 'Воздушный рынок', 'b.jupiter.factory': 'Плазменный реактор',
    'b.pluto.house': 'Иглу', 'b.pluto.farm': 'Грибная ферма', 'b.pluto.park': 'Ледяной сад', 'b.pluto.shop': 'Обсерватория', 'b.pluto.factory': 'Кристальная шахта',
    'hud.fly': 'Полёт к новой планете',
    'gx.title': '🌌 Солнечная система', 'gx.back': '← Назад', 'gx.fly': '🚀 Лететь', 'gx.locked': '🔒 Сначала заверши: {name}',
    'gx.lockedShort': '🔒 закрыта', 'gx.ready': '🚀 можно лететь', 'gx.res': 'Ресурс: {icon} {name}',
    'fly.title': 'Планета готова!', 'fly.go': '🚀 Лететь', 'fly.later': 'Позже',
    'fly.text': 'Все места застроены и улучшены до {l} уровня. Впереди {name}: город начнётся заново, а весь доход навсегда вырастет до ×{mul}.',
    'fly.flight': 'Летим: {name}', 'fly.arrived': '{icon} {name}', 'fly.bonus': 'Доход ×{mul} навсегда',
    'hud.map': 'Карта планет', 'map.title': '🪐 Планеты', 'map.sub': 'Завершено {got} из {n}. Готовые города можно навестить',
    'map.home': 'Здесь строится твой город', 'map.locked': 'Заверши предыдущую планету',
    'map.done': (p) => `Завершена · ${p.n} ${ru(p.n, 'здание', 'здания', 'зданий')}`,
    'map.here': '📍 Ты здесь', 'map.visit': '👀 Навестить', 'map.goHome': '🏠 Домой',
    'gx.drag': 'Тяни — вращать · колесо — масштаб',
    'hud.quality': 'Качество графики', 'hud.fullscreen': 'Во весь экран (F)',
    'quality.toast': '⚙️ Графика: {q}', 'quality.high': 'высокая', 'quality.medium': 'средняя', 'quality.low': 'низкая',
    'hud.beta': 'Бета-тест', 'beta.title': '🧪 Бета-тест',
    'beta.text': 'Бесконечный ресурс, все планеты и здания открыты. Прогресс в бета-режиме не сохраняется — твоё настоящее сохранение не изменится.',
    'beta.enable': '🧪 Включить', 'beta.cancel': 'Отмена', 'beta.onTitle': '🧪 Бета-тест', 'beta.onSub': '∞ ресурса · все планеты открыты',
    'beta.sub': 'Ничего не сохраняется. «Выйти» вернёт настоящую игру.',
    'beta.status': '🧪 открыта', 'beta.go': '🧪 Открыть планету',
    'beta.planets': 'Любая планета', 'beta.planets.d': 'Открыть солнечную систему и перелететь куда угодно',
    'beta.showcase': 'Витрина зданий', 'beta.showcase.d': 'Все типы на всех уровнях и специализациях',
    'beta.max': 'Всё на максимум', 'beta.max.d': 'Улучшить все здания до 5 уровня',
    'beta.clear': 'Очистить планету', 'beta.clear.d': 'Снести все здания на этой планете',
    'beta.season': 'Следующий сезон', 'beta.season.d': 'Посмотреть планету в другое время года',
    'beta.exit': 'Выйти из бета-теста', 'beta.exit.d': 'Перезапустить игру с настоящим сохранением',

    'quests.title': '📜 Задания', 'quests.sub': 'Выполняй — получай монеты и золотые билеты 🎫', 'quests.claim': 'Забрать {r}',
    'q.build1': 'Построй: {name}', 'q.buildN': 'Построй {n} × {name}',
    'q.upgrade': (p) => `Сделай ${p.n} ${ru(p.n, 'улучшение', 'улучшения', 'улучшений')}`,
    'q.comets': (p) => (p.n === 1 ? 'Поймай комету' : `Поймай ${p.n} ${ru(p.n, 'комету', 'кометы', 'комет')}`),
    'q.taps': 'Тапни по зданиям {n} раз', 'q.rate': 'Достигни дохода {n}/с', 'q.level': 'Улучши здание до {n} ур.',

    'ach.title': '🏆 Достижения', 'ach.sub': 'Открыто {got} из {n}',
    'ach.first': 'Новосёл', 'ach.first.d': 'Первая постройка',
    'ach.town10': 'Городок', 'ach.town10.d': '10 зданий на планете',
    'ach.full': 'Полная планета', 'ach.full.d': 'Застрой все места ({n})',
    'ach.alltypes': 'Всего понемногу', 'ach.alltypes.d': 'Построй все типы зданий',
    'ach.lvl5': 'Мастер', 'ach.lvl5.d': 'Здание 5 уровня',
    'ach.spec': 'Специалист', 'ach.spec.d': 'Выбери первую специализацию',
    'ach.comet1': 'Звездочёт', 'ach.comet1.d': 'Поймай комету',
    'ach.comet10': 'Ловец комет', 'ach.comet10.d': 'Поймай 10 комет',
    'ach.taps100': 'Быстрые пальцы', 'ach.taps100.d': '100 тапов по зданиям',
    'ach.rate100': 'Предприниматель', 'ach.rate100.d': 'Доход 100/с',
    'ach.rate1k': 'Магнат', 'ach.rate1k.d': 'Доход 1000/с',
    'ach.year': 'Круглый год', 'ach.year.d': 'Проживи все 4 сезона',
    'ach.quests10': 'Исполнительный', 'ach.quests10.d': 'Выполни 10 заданий',
    'ach.streak3': 'Постоянный гость', 'ach.streak3.d': '3 дня подряд',
    'ach.streak7': 'Неделя на планете', 'ach.streak7.d': '7 дней подряд',
    'ach.complete': 'Планета мечты', 'ach.complete.d': 'Все {n} мест на {l} уровне',
  },

  en: {
    perSec: '/s',
    'hud.planet': 'Planet', 'hud.zoomIn': 'Zoom in', 'hud.zoomOut': 'Zoom out', 'hud.sound': 'Sound',
    'hud.quests': 'Quests', 'hud.achievements': 'Achievements', 'hud.close': 'Close',
    'hint.first': 'Tap the glowing circle',

    'b.house': 'House', 'b.farm': 'Farm', 'b.park': 'Park', 'b.shop': 'Shop', 'b.factory': 'Factory',
    'season.spring': 'Spring', 'season.summer': 'Summer', 'season.autumn': 'Autumn', 'season.winter': 'Winter',
    'bonus.spring': 'Farms ×1.5', 'bonus.summer': 'Shops ×1.5', 'bonus.autumn': 'Houses ×1.5', 'bonus.winter': 'Factories ×1.5',

    'spec.cottage': 'Cottage', 'spec.hotel': 'Hotel', 'spec.agro': 'Agro Holding', 'spec.apiary': 'Apiary',
    'spec.garden': 'Botanical Garden', 'spec.rides': 'Funfair', 'spec.bazaar': 'Bazaar', 'spec.museum': 'Museum',
    'spec.conveyor': 'Assembly Line', 'spec.power': 'Power Plant',
    'specd.mul': 'Income ×{x}', 'specd.tap': 'Building tap ×{x}', 'specd.aura': '+{p}% to neighbors per level',
    'specd.parkMul': 'Neighbor bonus ×{x}', 'specd.income': 'Own income {n}/s per level',
    'spec.title': 'Specialization', 'spec.text': '{name} reached level {level}. Choose what it becomes:', 'spec.later': 'Decide later',

    'panel.build': 'Build', 'panel.instantBuild': '▶ Free build', 'panel.instantUp': '▶ Free upgrade',
    'card.locked': '🔒 earn', 'card.park': '+12% neighbors', 'card.free': '🎫 free',
    'up.level': 'lv. {l}/{m}', 'up.income': 'Income: {a}/s', 'up.incomeNext': 'Income: {a}/s → {b}/s',
    'up.specNote': 'Choose what this building becomes — it’s permanent', 'up.specBtn': '✨ Choose specialization',
    'up.max': '⭐ Max level', 'up.btn': 'Upgrade · 🪙 {c}',
    'note.aura': 'Neighbors: +{a}%', 'note.auraNext': 'Neighbors: +{a}% → +{b}%', 'note.auraIncome': '{aura} income',
    'note.nearby': 'Buildings nearby: {n}', 'note.neighbors': '🤝 Neighbors: +{p}%', 'note.tap': '{icon} Tap ×{x}',
    'note.season': '{icon} Season: ×1.5', 'note.flare': '☀️ Flare: ×2',

    'toast.noCoins': 'Not enough {res}', 'toast.locked': 'Unlocks after earning {n} 🪙',
    'toast.freeBuild': '🎫 Free build!', 'toast.maxLevel': '⭐ Max level!',
    'toast.pickFree': '🎫 Pick a building — this one is free', 'toast.needBuild': 'Build your first building to get quests',
    'toast.ticketQuest': '🎫 Golden ticket: your next build is free', 'toast.ticketPlus': '🎫 + golden ticket!',
    'toast.questDone': '📜 Quest complete: {text}', 'toast.achMany': '🏆 New achievements: {n}',
    'toast.cometMissed': '☄️ The comet got away… another one soon!',

    'ad.offer': '▶ Watch ad: ×{mul} (🪙 {amount})', 'ad.failReward': 'Ad unavailable — reward added',
    'ad.failGift': 'Ad unavailable — gift added', 'ad.tryLater': 'Ad unavailable, try again later',
    'ad.demo': 'Ad (demo)', 'ad.demoNote': 'A YouTube ad will play here',
    take: 'Collect',

    'chest.title': 'Comet Chest', 'chest.text': 'The comet left you a gift!',
    'flare.title': '☀️ Solar Flare', 'flare.sub': 'Income ×{mul} for {time}', 'flare.fail': 'Ad unavailable — flare for {time}',
    'flare.btn': '▶ Income ×2',
    'time.m': '{m} min', 'time.h': '{h} h', 'time.hm': '{h} h {m} min',
    'return.title': 'Welcome back!', 'return.text': 'You were away for {time}. Your town earned{capped}:', 'return.capped': ' (max {time})',
    'daily.title': 'Daily Gift', 'daily.first': 'Come back every day — the gift grows!',
    'daily.streak': (p) => `${p.n} days in a row — the gift grows!`,
    'complete.title': 'Dream Planet!', 'complete.ok': 'Hooray!',
    'complete.text': 'All {n} spots are built and upgraded to level {l} — there are no more buildings or upgrades. Your town keeps earning coins, so keep catching comets and collecting gifts!',
    'planet.earth': 'Earth', 'planet.mars': 'Mars', 'planet.jupiter': 'Jupiter', 'planet.pluto': 'Pluto',
    'res.earth': 'coins', 'res.mars': 'ore', 'res.jupiter': 'energy', 'res.pluto': 'crystals',
    'pdesc.earth': 'Rivers, forests and cosy towns. Currency: coins.',
    'pdesc.mars': 'A red desert with no water or trees: craters, dry canyons, colony domes. They mine ore.',
    'pdesc.jupiter': 'A gas giant: the city floats above endless clouds, with airships and plasma reactors. They store energy.',
    'pdesc.pluto': 'The icy edge of the system: a dark daytime sky, frozen rivers, ice spires and glowing mushrooms. Crystals are prized.',
    'b.mars.house': 'Habitat Dome', 'b.mars.farm': 'Greenhouse', 'b.mars.park': 'Cactus Garden', 'b.mars.shop': 'Spaceport', 'b.mars.factory': 'Ore Mine',
    'b.jupiter.house': 'Sky Home', 'b.jupiter.farm': 'Gas Harvester', 'b.jupiter.park': 'Sky Garden', 'b.jupiter.shop': 'Air Market', 'b.jupiter.factory': 'Plasma Reactor',
    'b.pluto.house': 'Igloo', 'b.pluto.farm': 'Mushroom Farm', 'b.pluto.park': 'Ice Garden', 'b.pluto.shop': 'Observatory', 'b.pluto.factory': 'Crystal Mine',
    'hud.fly': 'Fly to a new planet',
    'gx.title': '🌌 Solar System', 'gx.back': '← Back', 'gx.fly': '🚀 Fly', 'gx.locked': '🔒 Complete first: {name}',
    'gx.lockedShort': '🔒 locked', 'gx.ready': '🚀 ready to fly', 'gx.res': 'Resource: {icon} {name}',
    'fly.title': 'Planet complete!', 'fly.go': '🚀 Fly', 'fly.later': 'Later',
    'fly.text': 'All {n} spots at level {l}. Next stop: {name}. Your town starts over there, and all income grows to ×{mul} for good.',
    'fly.flight': 'Flying to: {name}', 'fly.arrived': '{icon} {name}', 'fly.bonus': 'Income ×{mul} for good',
    'hud.map': 'Planet map', 'map.title': '🪐 Planets', 'map.sub': 'Completed {got} of {n}. Visit your finished towns any time',
    'map.home': 'Your town is growing here', 'map.locked': 'Complete the previous planet first',
    'map.done': (p) => `Completed · ${p.n} buildings`,
    'map.here': '📍 You are here', 'map.visit': '👀 Visit', 'map.goHome': '🏠 Home',
    'gx.drag': 'Drag to rotate · wheel to zoom',
    'hud.quality': 'Graphics quality', 'hud.fullscreen': 'Fullscreen (F)',
    'quality.toast': '⚙️ Graphics: {q}', 'quality.high': 'high', 'quality.medium': 'medium', 'quality.low': 'low',
    'hud.beta': 'Beta test', 'beta.title': '🧪 Beta test',
    'beta.text': 'Endless resource, every planet and building open. Nothing is saved in beta — your real save stays as it is.',
    'beta.enable': '🧪 Turn on', 'beta.cancel': 'Cancel', 'beta.onTitle': '🧪 Beta test', 'beta.onSub': '∞ resource · all planets open',
    'beta.sub': 'Nothing is saved. "Exit" brings back the real game.',
    'beta.status': '🧪 open', 'beta.go': '🧪 Open planet',
    'beta.planets': 'Any planet', 'beta.planets.d': 'Open the solar system and fly anywhere',
    'beta.showcase': 'Building showcase', 'beta.showcase.d': 'Every type at every level and specialisation',
    'beta.max': 'Max everything', 'beta.max.d': 'Upgrade every building to level 5',
    'beta.clear': 'Clear planet', 'beta.clear.d': 'Remove every building on this planet',
    'beta.season': 'Next season', 'beta.season.d': 'See the planet in another season',
    'beta.exit': 'Exit beta test', 'beta.exit.d': 'Restart the game with the real save',

    'quests.title': '📜 Quests', 'quests.sub': 'Complete them for coins and golden tickets 🎫', 'quests.claim': 'Collect {r}',
    'q.build1': 'Build: {name}', 'q.buildN': 'Build {n} × {name}',
    'q.upgrade': (p) => `Make ${p.n} upgrades`,
    'q.comets': (p) => (p.n === 1 ? 'Catch a comet' : `Catch ${p.n} comets`),
    'q.taps': 'Tap buildings {n} times', 'q.rate': 'Reach {n}/s income', 'q.level': 'Upgrade a building to lv. {n}',

    'ach.title': '🏆 Achievements', 'ach.sub': 'Unlocked {got} of {n}',
    'ach.first': 'Newcomer', 'ach.first.d': 'First building',
    'ach.town10': 'Small Town', 'ach.town10.d': '10 buildings on the planet',
    'ach.full': 'Full Planet', 'ach.full.d': 'Build on every spot ({n})',
    'ach.alltypes': 'A Bit of Everything', 'ach.alltypes.d': 'Build every type of building',
    'ach.lvl5': 'Master', 'ach.lvl5.d': 'A level 5 building',
    'ach.spec': 'Specialist', 'ach.spec.d': 'Choose your first specialization',
    'ach.comet1': 'Stargazer', 'ach.comet1.d': 'Catch a comet',
    'ach.comet10': 'Comet Catcher', 'ach.comet10.d': 'Catch 10 comets',
    'ach.taps100': 'Quick Fingers', 'ach.taps100.d': '100 taps on buildings',
    'ach.rate100': 'Entrepreneur', 'ach.rate100.d': 'Income 100/s',
    'ach.rate1k': 'Tycoon', 'ach.rate1k.d': 'Income 1000/s',
    'ach.year': 'All Year Round', 'ach.year.d': 'Live through all 4 seasons',
    'ach.quests10': 'Go-Getter', 'ach.quests10.d': 'Complete 10 quests',
    'ach.streak3': 'Regular Guest', 'ach.streak3.d': '3 days in a row',
    'ach.streak7': 'A Week on the Planet', 'ach.streak7.d': '7 days in a row',
    'ach.complete': 'Dream Planet', 'ach.complete.d': 'All {n} spots at level {l}',
  },
};

let lang = 'ru';

// BCP-47 tag from the platform ('ru-RU', 'en', …) → 'ru' | 'en'.
export function setLang(tag) {
  lang = /^ru\b/i.test(String(tag || '')) ? 'ru' : 'en';
  return lang;
}

export const getLang = () => lang;

// Theme = the home planet (config PLANETS id): building names and the resource icon/name follow it.
let theme = 'earth';
let resIco = '🪙';
export function setTheme(id, icon) { theme = id; resIco = icon || '🪙'; }
export const getTheme = () => theme;
export const resIcon = () => resIco;

// t('key', { name: 'x' }) — {name} placeholders ({res} = the theme's resource); a function entry gets the
// params (plurals). 🪙 in any text becomes the theme's resource icon.
export function t(key, params = {}) {
  const v = STRINGS[lang][key] ?? STRINGS.en[key] ?? key;
  const out = typeof v === 'function' ? v(params)
    : v.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : k === 'res' ? t('res.' + theme) : m));
  return resIco === '🪙' ? out : out.replaceAll('🪙', resIco);
}

// Specialisation description built from its numbers (config SPECS).
export function specDesc(sp) {
  if (sp.mul) return t('specd.mul', { x: sp.mul });
  if (sp.tap) return t('specd.tap', { x: sp.tap });
  if (sp.aura) return t('specd.aura', { p: Math.round(sp.aura * 100) });
  if (sp.parkMul) return t('specd.parkMul', { x: sp.parkMul });
  if (sp.income) return t('specd.income', { n: sp.income });
  return '';
}
