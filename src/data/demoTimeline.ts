import type { Story, TimelineData } from '../types/timeline';
import { dateToDecimalYear } from '../utils/dateUtils';
import { assetUrl, withAppAssetUrls } from '../utils/assetPaths';

export interface GalleryPreset {
  id: string;
  title: string;
  url: string;
}

export const BUILT_IN_GALLERY: GalleryPreset[] = [
  {
    id: 'img_earth_dawn',
    title: 'Горизонт Земли на рассвете',
    url: '/src/assets/images/space_intro_banner_1797132490315.jpg',
  },
  {
    id: 'img_sputnik',
    title: 'Первый искусственный спутник (1957)',
    url: '/src/assets/images/story_sputnik_1957_1797132489854.jpg',
  },
  {
    id: 'img_vostok',
    title: 'Старт ракеты «Восток-1» (1961)',
    url: '/src/assets/images/story_gagarin_vostok_1797132490173.jpg',
  },
  {
    id: 'img_leonov',
    title: 'Первый выход в открытый космос (1965)',
    url: '/src/assets/images/story_leonov_spacewalk_1797132493102.jpg',
  },
  {
    id: 'img_moon',
    title: 'Посадка лунного модуля (1969)',
    url: '/src/assets/images/story_moon_landing_1797132490166.jpg',
  },
  {
    id: 'img_iss',
    title: 'Международная космическая станция',
    url: '/src/assets/images/story_iss_orbit_1797132492587.jpg',
  },
].map((image) => ({ ...image, url: assetUrl(image.url) }));

export const THEME_PRESETS = [
  { id: 'graphite', name: 'Графит и коралл', backgroundColor: '#12181f', primaryColor: '#ea6255' },
  { id: 'studio', name: 'Ночная синь', backgroundColor: '#0b101c', primaryColor: '#469bff' },
  {
    id: 'amethyst',
    name: 'Аметист (классика)',
    backgroundColor: '#563e73',
    primaryColor: '#a478db',
  },
  {
    id: 'midnight',
    name: 'Космический индиго',
    backgroundColor: '#1e2749',
    primaryColor: '#5b8def',
  },
  {
    id: 'obsidian',
    name: 'Графит и янтарь',
    backgroundColor: '#23262e',
    primaryColor: '#d99038',
  },
  {
    id: 'emerald',
    name: 'Изумрудный архив',
    backgroundColor: '#1d403b',
    primaryColor: '#3eb89a',
  },
  {
    id: 'burgundy',
    name: 'Бордовый музей',
    backgroundColor: '#522536',
    primaryColor: '#d46a88',
  },
];

export const FAQ_ITEMS = [
  {
    id: 'what-is-lenta',
    question: 'Что такое Лента и кому она подходит?',
    answer:
      'Лента — это веб-приложение на русском языке для создания интерактивных мультимедийных временных шкал прямо в браузере. В шкалы можно встраивать изображения, текст, звук и видео (YouTube, Vimeo и прямые файлы, включая MP4 и AVI). Лента подходит журналистам, учителям и ученикам для совместных хронологических таблиц, авторам онлайн-дневников и деловым командам для презентаций.',
  },
  {
    id: 'wheel',
    question: 'Где находятся инструменты?',
    answer: 'Нажмите на шестерёнку вверху справа и выберите «О ленте», чтобы прочитать описание. В режиме редактирования владельцу также доступны «Название и даты», «Оформление» и «Настройки ленты».\n\nНажмите кнопку с четырьмя точками слева внизу или Ctrl + K. В редакторе круговое меню открывает категории, периоды, выбор вида, фильтры и поиск. Нажмите на значок или поверните меню колесом мыши, пальцем или стрелками. Нажатие в центре или Enter выполняет выбранную команду. Esc закрывает меню.\n\nУ карточек на дорожках есть своё меню. Щёлкните правой кнопкой мыши или задержите палец на карточке. Здесь можно быстро изменить заголовок, сделать копию, добавить соседнее событие или выбрать событие для сравнения.',
  },
  {
    id: 'first-story',
    question: 'Как создать ленту и добавить события?',
    answer: 'Нажмите на название проекта и выберите «Мои ленты». Задайте название и диапазон лет. Для событий до нашей эры укажите отрицательные годы.\n\nНажмите «+ Событие» или клавишу N. Двойной щелчок по дорожке сразу подставит категорию и год. Если даты уже в таблице, выберите «Вставить список» и скопируйте два столбца — дату и название.\n\nПосле добавления можно заполнить описание, прикрепить медиа и указать источник. Сохраните изменения в верхней панели или сочетанием Ctrl + S.',
  },
  {
    id: 'date-format',
    question: 'Как указать дату для статьи?',
    answer:
      'Для каждой даты доступны поля «День», «Месяц», «Год» и переключатель «н.э.» / «до н.э.». Обязательным является только год — если день или месяц не указаны, на шкале отобразятся лишь заполненные части. Можно вставить целую дату в поле «День» (14 Oct 1066, 14/10/1066, 1066-10-14, 44 BC), выбрать дату через «Выбрать из календаря», добавить дату окончания промежутка, время (часы и минуты) или изменить индивидуальный формат отображения даты.',
  },
  {
    id: 'edit-stories',
    question: 'Как найти и переместить событие?',
    answer: 'Выберите лупу в круговом меню или нажмите клавишу / и введите год, название или тег. Карандаш на карточке открывает редактор. На компьютере перетаскивание карточки меняет год и дорожку. Для точного ввода даты откройте редактор.\n\nМассовое редактирование находится в меню с шестерёнкой вверху справа. В нём можно выбрать несколько событий, заменить текст или перенести их в другую категорию.',
  },
  {
    id: 'navigation',
    question: 'Как приблизить период или показать всю ленту?',
    answer: 'Нажмите на название периода над шкалой или потяните за край рамки внизу. Для перемещения вдоль шкалы тяните за середину рамки. Вся лента помещается на экран по кнопке с четырьмя уголками рядом с масштабом. Масштаб при открытии задаётся в оформлении.',
  },
  {
    id: 'add-media',
    question: 'Как добавить изображение, видео или звук в историю?',
    answer:
      'Откройте историю в редакторе и в блоке «Изображения, видео и звук» нажмите «Добавить изображение, видео или звук». Выберите тип («Изображение», «Видео» или «Звук»), укажите веб-адрес или нажмите кнопку галереи перед полем для выбора готового файла. Параметр «Индекс» задаёт порядок показа: изображение с наименьшим номером становится основной обложкой статьи на временной шкале. Не забудьте нажать «Сохранить».',
  },
  {
    id: 'save-and-group',
    question: 'Как работает сохранение и групповое редактирование?',
    answer:
      'Правки видны сразу. Чтобы сохранить их в браузере, нажмите «Сохранить» вверху. После входа через Google можно сохранять ленты в облаке. Совместная работа настраивается в разделе «Экспорт и доступ».',
  },
];

function mission(id: string, category: string, year: number, month: number, day: number, title: string, intro: string, link: string): Story {
  const startDate = { year, month, day, era: 'AD' as const };
  return {
    id: 'st_' + id, timelineId: 'demo_space_history', authorId: 'demo',
    categoryId: 'cat_' + category, title, intro, body: '', link, tags: [],
    startDate, endDate: null, sortKey: dateToDecimalYear(startDate),
    media: [{ id: 'img_' + id, type: 'image', index: 1, url: '/space/' + id + '.webp', caption: title, credit: 'Лента · ИИ-иллюстрация' }],
  };
}

export function createDemoTimeline(): TimelineData {
  const tlId = 'demo_space_history';
  return withAppAssetUrls({
    id: tlId,
    ownerId: 'demo',
    ownerName: 'Редакция Ленты',
    title: 'История освоения космоса',
    intro:
      'Интерактивная мультимедийная хронология главных вех человечества на пути к звёздам — от первого спутника до орбитальных станций и дальнего космоса.',
    about:
      'Эта демонстрационная шкала показывает возможности конструктора «Лента»: перемещайтесь по десятилетиям с помощью нижнего ползунка, переключайтесь в объёмный 3D-вид, фильтруйте события по категориям и открывайте карточки с фотографиями и видео.\n\nПопробуйте отредактировать любую историю справа или добавьте собственное событие. Подробнее об истории космонавтики можно прочитать на [портале Роскосмоса](https://www.roscosmos.ru) или [в архиве NASA](https://www.nasa.gov).',
    introImage: '/src/assets/images/space_intro_banner_1797132490315.jpg',
    opensAt: 'start',
    timeSystem:'astronomical-v1',
    startYear: 1955,
    endYear: 2028,
    privacy: 'public',
    groupEditEnabled: false,
    isDemo: true,
    look: {
      viewMode: '2d',
      layout: 'categories',
      backgroundColor: '#12181f',
      backgroundImage: '',
      primaryColor: '#ea6255',
      spacing: 'normal',
      zoom: 1,
      panel3dAngle: 56,
      panel3dDepth: 1,
    },
    settings: {
      language: 'ru',
      fontFamily: 'manrope',
      dateFormat: 'auto',
      showMinimap: true,
      showZoomControls: true,
      showSearch: true,
      show3dButton: true,
      classicEditor: false,
    },
    categories: [
      { id: 'cat_milestones', title: 'Спутники и телескопы', color: '#57afff', description: 'Аппараты для наблюдений из космоса' },
      { id: 'cat_manned', title: 'Пилотируемые полёты', color: '#b294ff', description: 'Полёты человека в космос и выходы в открытый космос' },
      { id: 'cat_moon', title: 'Луна и планеты', color: '#ffb458', description: 'Исследование спутника Земли и других планет' },
      { id: 'cat_stations', title: 'Орбитальные станции', color: '#37d5b0', description: 'Долговременные научные комплексы' },
    ],
    processes: [],
    periods: [
      {
        id: 'per_dawn',
        title: 'Первые запуски',
        startDate: { year: 1957, month: 1, day: 1, era: 'AD' },
        endDate: { year: 1966, month: 12, day: 31, era: 'AD' },
        color: '#a478db',
        description: 'Первые искусственные спутники и выход человека на околоземную орбиту.',
      },
      {
        id: 'per_lunar',
        title: 'Лунная гонка и станции',
        startDate: { year: 1967, month: 1, day: 1, era: 'AD' },
        endDate: { year: 1989, month: 12, day: 31, era: 'AD' },
        color: '#e59a45',
        description: 'Высадка на Луну, первые марсоходы и модульные орбитальные комплексы.',
      },
      {
        id: 'per_modern',
        title: 'Международное сотрудничество',
        startDate: { year: 1998, month: 1, day: 1, era: 'AD' },
        endDate: { year: 2026, month: 12, day: 31, era: 'AD' },
        color: '#3bc2a3',
        description: 'Эпоха МКС, телескопов нового поколения и возвращаемых ракет.',
      },
    ],
    stories: [
      mission('hubble', 'milestones', 1990, 4, 24, 'Телескоп «Хаббл»', 'Шаттл «Дискавери» стартовал с телескопом «Хаббл» на борту. Обсерватория позволила изучать далёкие галактики без помех земной атмосферы.', 'https://www.nasa.gov/mission/sts-31/'),
      mission('columbia', 'manned', 1981, 4, 12, 'Старт «Колумбии»', 'Джон Янг и Роберт Криппен отправились в первый испытательный полёт программы Space Shuttle.', 'https://www.nasa.gov/mission/sts-1/'),
      mission('dragon', 'manned', 2020, 5, 30, 'Экипаж Crew Dragon', 'Корабль Crew Dragon впервые отправился к МКС с людьми на борту. Испытательный полёт получил название Demo-2.', 'https://www.nasa.gov/news-release/nasa-astronauts-launch-from-america-in-historic-test-flight-of-spacex-crew-dragon/'),
      mission('voyager', 'moon', 1977, 9, 5, 'Запуск «Вояджера-1»', 'Межпланетная станция отправилась исследовать Юпитер и Сатурн, а затем продолжила путь к границам Солнечной системы.', 'https://www.jpl.nasa.gov/missions/voyager-1/'),
      mission('curiosity', 'moon', 2012, 8, 6, 'Curiosity на Марсе', 'Марсоход совершил посадку в кратере Гейла. Дата указана по всемирному времени.', 'https://science.nasa.gov/resource/curiosity-has-landed/'),
      mission('salyut', 'stations', 1971, 4, 19, 'Станция «Салют-1»', 'СССР вывел на орбиту первую в мире космическую станцию. На ней экипаж мог жить и работать в течение нескольких недель.', 'https://www.nasa.gov/missions/station/50-years-ago-launch-of-salyut-the-worlds-first-space-station/'),
      mission('tiangong', 'stations', 2021, 4, 29, 'Станция «Тяньгун»', 'С запуска базового модуля «Тяньхэ» началась сборка китайской модульной станции на орбите.', 'https://english.www.gov.cn/premier/photos/202104/29/content_WS608ac8e8c6d0df57f98d8d51.html'),
      {
        id: 'st_sputnik',
        timelineId: tlId,
        authorId: 'demo',
        title: 'Запуск «Спутника-1»',
        intro: 'Первый в истории человечества искусственный спутник Земли вышел на орбиту с космодрома Байконур.',
        body: '4 октября 1957 года ракета-носитель Р-7 вывела на околоземную орбиту аппарат ПС-1 массой 83,6 кг. Четыре металлические антенны передавали характерные радиосигналы, которые смогли поймать радиолюбители по всему миру.\n\nЭто событие официально открыло космическую эру человечества и дало старт глобальным научным исследованиям ионосферы.',
        startDate: { year: 1957, month: 10, day: 4, era: 'AD', hour: 22, minute: 28 },
        endDate: null,
        sortKey: dateToDecimalYear({ year: 1957, month: 10, day: 4, era: 'AD', hour: 22, minute: 28 }),
        categoryId: 'cat_milestones',
        tags: ['спутник', 'байконур', 'орбита'],
        link: 'https://ru.wikipedia.org/wiki/Спутник-1',
        media: [
          {
            id: 'm_sputnik_1',
            type: 'image',
            url: '/src/assets/images/story_sputnik_1957_1797132489854.jpg',
            caption: 'ПС-1 на околоземной орбите с четырьмя антеннами',
            credit: 'Архивная иллюстрация Ленты',
            index: 1,
          },
        ],
      },
      {
        id: 'st_gagarin',
        timelineId: tlId,
        authorId: 'demo',
        title: 'Полёт Юрия Гагарина',
        intro: 'Юрий Гагарин на корабле «Восток-1» совершил первый орбитальный виток вокруг Земли продолжительностью 108 минут.',
        body: 'Утром 12 апреля 1961 года в 09:07 по московскому времени корабль «Восток-1» стартовал с площадки №1 космодрома Байконур. Знаменитое «Поехали!» стало символом новой эпохи.\n\nПолёт доказал, что человек способен сохранять работоспособность в невесомости и безопасно возвращаться на Землю. Подробнее об экспедиции см. в [историческом очерке](https://ru.wikipedia.org/wiki/Восток-1).',
        startDate: { year: 1961, month: 4, day: 12, era: 'AD', hour: 9, minute: 7 },
        endDate: null,
        sortKey: dateToDecimalYear({ year: 1961, month: 4, day: 12, era: 'AD', hour: 9, minute: 7 }),
        categoryId: 'cat_manned',
        groupName: 'Первые полёты',
        tags: ['гагарин', 'восток-1', 'пилотируемый'],
        link: 'https://ru.wikipedia.org/wiki/Восток-1',
        media: [
          {
            id: 'm_gagarin_1',
            type: 'image',
            url: '/src/assets/images/story_gagarin_vostok_1797132490173.jpg',
            caption: 'Старт ракеты-носителя «Восток» на рассвете',
            credit: 'Редакция Ленты',
            index: 1,
          },
          {
            id: 'm_gagarin_video',
            type: 'video',
            url: 'https://www.youtube.com/watch?v=J2C1l5h6xW8',
            caption: 'Документальная хроника первого полёта (YouTube)',
            credit: 'YouTube',
            index: 2,
          },
        ],
      },
      {
        id: 'st_leonov',
        timelineId: tlId,
        authorId: 'demo',
        title: 'Выход в открытый космос',
        intro: 'Алексей Леонов покинул борт корабля «Восход-2» в скафандре «Беркут» и провёл 12 минут в открытом пространстве.',
        body: '18 марта 1965 года во время полёта корабля «Восход-2» (командир Павел Беляев) Алексей Леонов через надувную шлюзовую камеру «Волга» вышел в открытый космос на страховочном фале длиной 5,35 метра.\n\nНесмотря на внештатное раздувание скафандра, космонавт проявил хладнокровие, сбросил давление и благополучно вернулся в шлюз.',
        startDate: { year: 1965, month: 3, day: 18, era: 'AD' },
        endDate: null,
        sortKey: dateToDecimalYear({ year: 1965, month: 3, day: 18, era: 'AD' }),
        categoryId: 'cat_manned',
        groupName: 'Первые полёты',
        tags: ['леонов', 'восход-2', 'открытый космос'],
        link: 'https://ru.wikipedia.org/wiki/Восход-2',
        media: [
          {
            id: 'm_leonov_1',
            type: 'image',
            url: '/src/assets/images/story_leonov_spacewalk_1797132493102.jpg',
            caption: 'Выход космонавта в открытый космос над облаками Земли',
            credit: 'Редакция Ленты',
            index: 1,
          },
        ],
      },
      {
        id: 'st_apollo11',
        timelineId: tlId,
        authorId: 'demo',
        title: 'Высадка на Луну',
        intro: 'Лунный модуль «Орёл» миссии «Аполлон-11» совершил мягкую посадку в Море Спокойствия.',
        body: '20 июля 1969 года Нил Армстронг и Базз Олдрин посадили лунный модуль на поверхность спутника Земли, пока Майкл Коллинз ожидал их на окололунной орбите.\n\nАстронавты собрали 21,5 кг лунного грунта, установили научные сейсмометры и лазерный отражатель, который используется учёными по сей день.',
        startDate: { year: 1969, month: 7, day: 20, era: 'AD' },
        endDate: { year: 1969, month: 7, day: 24, era: 'AD' },
        sortKey: dateToDecimalYear({ year: 1969, month: 7, day: 20, era: 'AD' }),
        categoryId: 'cat_moon',
        tags: ['луна', 'аполлон-11', 'экспедиция'],
        link: 'https://ru.wikipedia.org/wiki/Аполлон-11',
        media: [
          {
            id: 'm_moon_1',
            type: 'image',
            url: '/src/assets/images/story_moon_landing_1797132490166.jpg',
            caption: 'Лунный посадочный модуль на поверхности реголита',
            credit: 'Редакция Ленты',
            index: 1,
          },
        ],
      },
      {
        id: 'st_mir',
        timelineId: tlId,
        authorId: 'demo',
        title: 'Станция «Мир»',
        intro: 'На орбиту выведен базовый блок первой в мире многомодульной научно-исследовательской станции.',
        body: 'Станция «Мир» проработала на орбите 15 лет — втрое дольше расчётного срока. На её борту побывали 104 космонавта и астронавта из 12 стран, было проведено более 23 000 научных экспериментов.\n\nОпыт сборки и эксплуатации «Мира» лёг в основу проекта Международной космической станции.',
        startDate: { year: 1986, month: 2, day: 20, era: 'AD' },
        endDate: { year: 2001, month: 3, day: 23, era: 'AD' },
        sortKey: dateToDecimalYear({ year: 1986, month: 2, day: 20, era: 'AD' }),
        categoryId: 'cat_stations',
        tags: ['мир', 'станция', 'орбита'],
        link: 'https://ru.wikipedia.org/wiki/Мир_(орбитальная_станция)',
        media: [
          {
            id: 'm_mir_1',
            type: 'image',
            url: '/space/mir.webp',
            caption: 'Орбитальная станция «Мир»',
            credit: 'Лента · ИИ-иллюстрация',
            index: 1,
          },
        ],
      },
      {
        id: 'st_iss',
        timelineId: tlId,
        authorId: 'demo',
        title: 'Первый модуль МКС',
        intro: 'Запуск функционально-грузового блока «Заря» положил начало сборке Международной космической станции.',
        body: '20 ноября 1998 года на орбиту был выведен первый модуль МКС. С ноября 2000 года станция стала постоянно обитаемой — на её борту непрерывно работают международные экипажи.\n\nМКС является самым масштабным научно-техническим проектом в истории международного сотрудничества в космосе.',
        startDate: { year: 1998, month: 11, day: 20, era: 'AD' },
        endDate: null,
        sortKey: dateToDecimalYear({ year: 1998, month: 11, day: 20, era: 'AD' }),
        categoryId: 'cat_stations',
        tags: ['мкс', 'заря', 'международный'],
        link: 'https://ru.wikipedia.org/wiki/Международная_космическая_станция',
        media: [
          {
            id: 'm_iss_1',
            type: 'image',
            url: '/src/assets/images/story_iss_orbit_1797132492587.jpg',
            caption: 'Международная космическая станция на фоне облачного покрова Земли',
            credit: 'Редакция Ленты',
            index: 1,
          },
        ],
      },
      {
        id: 'st_jwst',
        timelineId: tlId,
        authorId: 'demo',
        title: 'Телескоп «Джеймс Уэбб»',
        intro: 'Крупнейшая инфракрасная космическая обсерватория с зеркалом 6,5 метра отправилась в точку Лагранжа L2.',
        body: 'Запущенный 25 декабря 2021 года телескоп позволил заглянуть в первые сотни миллионов лет после Большого взрыва и детально изучить атмосферы далеких экзопланет.',
        startDate: { year: 2021, month: 12, day: 25, era: 'AD' },
        endDate: null,
        sortKey: dateToDecimalYear({ year: 2021, month: 12, day: 25, era: 'AD' }),
        categoryId: 'cat_milestones',
        tags: ['телескоп', 'астрономия', 'дальняя орбита'],
        link: 'https://ru.wikipedia.org/wiki/Джеймс_Уэбб_(телескоп)',
        media: [
          {
            id: 'm_jwst_1',
            type: 'image',
            url: '/space/webb.webp',
            caption: 'Телескоп «Джеймс Уэбб»',
            credit: 'Лента · ИИ-иллюстрация',
            index: 1,
          },
        ],
      },
    ],
  });
}

export function createBlankTimeline(ownerId: string, ownerName: string, title = 'Новая временная шкала'): TimelineData {
  const id = `tl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const nowYear = new Date().getFullYear();
  return {
    id,
    ownerId,
    ownerName,
    title,
    intro: '',
    about: '',
    introImage: '',
    opensAt: 'start',
    timeSystem:'astronomical-v1',
    startYear: nowYear - 10,
    endYear: nowYear + 2,
    privacy: 'private',
    groupEditEnabled: false,
    look: {
      viewMode: '2d',
      layout: 'categories',
      backgroundColor: '#12181f',
      backgroundImage: '',
      primaryColor: '#ea6255',
      spacing: 'normal',
      zoom: 1,
      panel3dAngle: 56,
      panel3dDepth: 1,
    },
    settings: {
      language: 'ru',
      fontFamily: 'manrope',
      dateFormat: 'auto',
      showMinimap: true,
      showZoomControls: true,
      showSearch: true,
      show3dButton: true,
      classicEditor: false,
    },
    categories: [
      { id: 'cat_general', title: 'Главные события', color: '#57afff', description: '' },
    ],
    processes: [],
    periods: [],
    stories: [],
  };
}
