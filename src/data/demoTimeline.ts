import type { TimelineData } from '../types/timeline';
import { dateToDecimalYear } from '../utils/dateUtils';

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
];

export const THEME_PRESETS = [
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
    id: 'first-story',
    question: 'Как написать свой первый рассказ (историю)?',
    answer:
      '1. Откройте раздел «Истории» на тёмной боковой панели редактора справа.\n2. Нажмите «Добавить историю». Укажите заголовок и дату события — достаточно знать только год, либо введите/вставьте целую дату в поле «День» (например, 14 Oct 1066, 14/10/1066 или 12 апреля 1961).\n3. Нажмите «Добавить на временную шкалу» — история сразу появится на шкале.\n4. Дополните карточку введением, подробным текстом, изображениями, видео или звуком, категорией, тегами и веб-ссылкой.\n5. Нажмите «Сохранить» внизу панели.',
  },
  {
    id: 'date-format',
    question: 'Как указать дату для статьи?',
    answer:
      'Для каждой даты доступны поля «День», «Месяц», «Год» и переключатель «н.э.» / «до н.э.». Обязательным является только год — если день или месяц не указаны, на шкале отобразятся лишь заполненные части. Можно вставить целую дату в поле «День» (14 Oct 1066, 14/10/1066, 1066-10-14, 44 BC), выбрать дату через «Выбрать из календаря», добавить дату окончания промежутка, время (часы и минуты) или изменить индивидуальный формат отображения даты.',
  },
  {
    id: 'edit-stories',
    question: 'Как редактировать и искать свои рассказы?',
    answer:
      'Выберите «Истории» на боковой панели и нажмите на нужную историю в списке. Для быстрого поиска введите часть названия или год в поле «Найти историю». Также можно открыть историю прямо со шкалы, нажав «Редактировать историю» на карточке. Стрелки вверху панели переключают на предыдущую или следующую историю, а кнопка «Все истории» возвращает к списку. С клавиатуры список открывается клавишей Tab, перемещение — стрелками Вверх/Вниз, открытие — Enter.',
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
      'Все правки отображаются на временной шкале мгновенно в реальном времени, но фиксируются только после нажатия «Сохранить» внизу панели. Кнопка «Отмена» откатывает несохранённые правки к последней сохранённой версии. Для совместной работы класса или команды включите «Групповое редактирование» в разделе «Доступ», задайте секретный код приглашения и передайте ссылку участникам.',
  },
];

export function createDemoTimeline(): TimelineData {
  const tlId = 'demo_space_history';
  return {
    id: tlId,
    ownerId: 'demo',
    ownerName: 'Редакция Ленты',
    title: 'История освоения космоса',
    intro:
      'Интерактивная мультимедийная хронология главных вех человечества на пути к звёздам — от первого спутника до орбитальных станций и дальнего космоса.',
    about:
      'Эта демонстрационная шкала показывает возможности конструктора «Лента»: перемещайтесь по десятилетиям с помощью нижнего ползунка, переключайтесь в объёмный 3D-вид, фильтруйте события по категориям и открывайте карточки с фотографиями и видео.\n\nПопробуйте отредактировать любую историю справа или добавьте собственное событие. Подробнее об истории космонавтики можно прочитать на [портале Роскосмоса](https://www.roscosmos.ru) или [в архиве NASA](https://www.nasa.gov).',
    introImage: '/src/assets/images/space_intro_banner_1797132490315.jpg',
    opensAt: 'first',
    startYear: 1955,
    endYear: 2028,
    privacy: 'public',
    groupEditEnabled: false,
    isDemo: true,
    look: {
      viewMode: '2d',
      layout: 'categories',
      backgroundColor: '#563e73',
      backgroundImage: '',
      primaryColor: '#a478db',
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
      { id: 'cat_milestones', title: 'Первые шаги', color: '#a478db', description: 'Исторические прорывы на орбите' },
      { id: 'cat_manned', title: 'Пилотируемые полёты', color: '#4f9cf9', description: 'Полёты человека в космос и выходы в открытый космос' },
      { id: 'cat_moon', title: 'Луна и планеты', color: '#e59a45', description: 'Исследование спутника Земли и других планет' },
      { id: 'cat_stations', title: 'Орбитальные станции', color: '#3bc2a3', description: 'Долговременные научные комплексы' },
    ],
    periods: [
      {
        id: 'per_dawn',
        title: 'Заря космической эры',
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
        title: 'Первый полёт человека в космос',
        intro: 'Юрий Гагарин на корабле «Восток-1» совершил первый орбитальный виток вокруг Земли продолжительностью 108 минут.',
        body: 'Утром 12 апреля 1961 года в 09:07 по московскому времени корабль «Восток-1» стартовал с площадки №1 космодрома Байконур. Знаменитое «Поехали!» стало символом новой эпохи.\n\nПолёт доказал, что человек способен сохранять работоспособность в невесомости и безопасно возвращаться на Землю. Подробнее об экспедиции см. в [историческом очерке](https://ru.wikipedia.org/wiki/Восток-1).',
        startDate: { year: 1961, month: 4, day: 12, era: 'AD', hour: 9, minute: 7 },
        endDate: null,
        sortKey: dateToDecimalYear({ year: 1961, month: 4, day: 12, era: 'AD', hour: 9, minute: 7 }),
        categoryId: 'cat_manned',
        groupName: 'Первые пилотируемые миссии',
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
        title: 'Первый выход в открытый космос',
        intro: 'Алексей Леонов покинул борт корабля «Восход-2» в скафандре «Беркут» и провёл 12 минут в открытом пространстве.',
        body: '18 марта 1965 года во время полёта корабля «Восход-2» (командир Павел Беляев) Алексей Леонов через надувную шлюзовую камеру «Волга» вышел в открытый космос на страховочном фале длиной 5,35 метра.\n\nНесмотря на внештатное раздувание скафандра, космонавт проявил хладнокровие, сбросил давление и благополучно вернулся в шлюз.',
        startDate: { year: 1965, month: 3, day: 18, era: 'AD' },
        endDate: null,
        sortKey: dateToDecimalYear({ year: 1965, month: 3, day: 18, era: 'AD' }),
        categoryId: 'cat_manned',
        groupName: 'Первые пилотируемые миссии',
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
        title: 'Высадка человека на Луну',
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
        title: 'Орбитальная станция «Мир»',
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
            url: '/src/assets/images/space_intro_banner_1797132490315.jpg',
            caption: 'Вид на рассветный горизонт Земли с низкой околоземной орбиты',
            credit: 'Редакция Ленты',
            index: 1,
          },
        ],
      },
      {
        id: 'st_iss',
        timelineId: tlId,
        authorId: 'demo',
        title: 'Начало строительства МКС',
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
        categoryId: 'cat_moon',
        tags: ['телескоп', 'астрономия', 'дальняя орбита'],
        link: 'https://ru.wikipedia.org/wiki/Джеймс_Уэбб_(телескоп)',
        media: [
          {
            id: 'm_jwst_1',
            type: 'image',
            url: '/src/assets/images/space_intro_banner_1797132490315.jpg',
            caption: 'Глубокий космос и земная атмосфера',
            credit: 'Редакция Ленты',
            index: 1,
          },
        ],
      },
    ],
  };
}

export function createBlankTimeline(ownerId: string, ownerName: string, title = 'Новая временная шкала'): TimelineData {
  const id = `tl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const nowYear = new Date().getFullYear();
  return {
    id,
    ownerId,
    ownerName,
    title,
    intro: 'Краткое описание вашей новой временной шкалы.',
    about: '',
    introImage: '',
    opensAt: 'first',
    startYear: nowYear - 10,
    endYear: nowYear + 2,
    privacy: 'private',
    groupEditEnabled: false,
    look: {
      viewMode: '2d',
      layout: 'standard',
      backgroundColor: '#563e73',
      backgroundImage: '',
      primaryColor: '#a478db',
      spacing: 'normal',
      zoom: 30,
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
      { id: 'cat_general', title: 'Главные события', color: '#a478db', description: '' },
    ],
    periods: [
      {
        id: 'per_1',
        title: 'Основной период',
        startDate: { year: nowYear - 5, month: 1, day: 1, era: 'AD' },
        endDate: { year: nowYear, month: 12, day: 31, era: 'AD' },
        color: '#a478db',
        description: '',
      },
    ],
    stories: [
      {
        id: `st_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        timelineId: id,
        authorId: ownerId,
        title: 'Первая история',
        intro: 'Нажмите «Редактировать историю», чтобы изменить дату, текст и добавить фотографии или видео.',
        body: '',
        startDate: { year: nowYear, month: 1, day: 1, era: 'AD' },
        endDate: null,
        sortKey: dateToDecimalYear({ year: nowYear, month: 1, day: 1, era: 'AD' }),
        categoryId: 'cat_general',
        tags: [],
        link: '',
        media: [],
      },
    ],
  };
}
