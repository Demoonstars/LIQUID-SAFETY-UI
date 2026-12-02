import type {
  AssessmentSpec,
  Course,
  Direction,
  Lesson,
  NormativeReference,
} from '@/core/contracts/learning';
import type { ScenarioSpec } from '@/core/contracts/scenario';

export const DIRECTIONS: readonly Direction[] = [
  {
    id: 'occupational-safety',
    slug: 'occupational-safety',
    title: 'Охрана труда',
    shortTitle: 'Охрана труда',
    worldTitle: '01 · ОХРАНА ТРУДА',
    summary:
      'Идентификация производственных опасностей, оценка профессиональных рисков, применение СИЗ и безопасные алгоритмы работ.',
    sceneId: 'industrial',
    accentToken: 'var(--world-industrial)',
    order: 1,
    isEnabled: true,
  },
  {
    id: 'fire-safety',
    slug: 'fire-safety',
    title: 'Пожарная безопасность',
    shortTitle: 'Пожарная безопасность',
    worldTitle: '02 · ПОЖАРНАЯ БЕЗОПАСНОСТЬ',
    summary:
      'Противопожарный режим, предупреждение возгораний, порядок эвакуации и грамотное применение первичных средств пожаротушения.',
    sceneId: 'fire',
    accentToken: 'var(--world-fire)',
    order: 2,
    isEnabled: false,
  },
  {
    id: 'electrical-safety',
    slug: 'electrical-safety',
    title: 'Электробезопасность',
    shortTitle: 'Электробезопасность',
    worldTitle: '03 · ЭЛЕКТРОБЕЗОПАСНОСТЬ',
    summary:
      'Защита от поражения электрическим током, безопасная эксплуатация электроустановок, электроинструмента и средства электрозащиты.',
    sceneId: 'electrical',
    accentToken: 'var(--world-electrical)',
    order: 3,
    isEnabled: false,
  },
  {
    id: 'first-aid',
    slug: 'first-aid',
    title: 'Оказание первой помощи',
    shortTitle: 'Первая помощь',
    worldTitle: '04 · ПЕРВАЯ ПОМОЩЬ',
    summary:
      'Оценка обстановки, вызов экстренных служб и чёткие алгоритмы оказания первой помощи пострадавшим до прибытия медиков.',
    sceneId: 'life',
    accentToken: 'var(--world-life)',
    order: 4,
    isEnabled: false,
  },
  {
    id: 'civil-defense',
    slug: 'civil-defense',
    title: 'Гражданская оборона и ЧС',
    shortTitle: 'ГО и ЧС',
    worldTitle: '05 · ГО И ЧС',
    summary:
      'Порядок действий по сигналам оповещения, защита персонала, эвакуация и устойчивость при природных и техногенных угрозах.',
    sceneId: 'resilience',
    accentToken: 'var(--world-resilience)',
    order: 5,
    isEnabled: false,
  },
];

export const NORMATIVE_REFERENCES: Readonly<Record<string, NormativeReference>> = {
  'pp-rf-2464': {
    documentId: 'pp-rf-2464',
    title:
      'Постановление Правительства РФ «О порядке обучения по охране труда и проверки знания требований охраны труда»',
    documentNumber: '№ 2464',
    documentDate: '2021-12-24',
    revisionDate: '2026-06-30',
    effectiveFrom: '2022-09-01',
    effectiveTo: '2032-09-01',
    referencePoint:
      'Правила обучения по охране труда (с учётом изменений Постановления Правительства РФ от 30.06.2026 № 805)',
    officialSourceUrl: 'https://www.consultant.ru/document/cons_doc_LAW_405174/',
    applicability:
      'Организация инструктажей, обучения требованиям охраны труда, применению СИЗ и проверки знаний',
    reviewedAt: '2026-12-02',
    reviewedBy: 'Требуется подпись ответственного специалиста по ОТ',
    nextReviewAt: '2027-06-01',
    status: 'active',
  },
  'mintrud-766n': {
    documentId: 'mintrud-766n',
    title:
      'Приказ Минтруда России «Об утверждении Правил обеспечения работников средствами индивидуальной защиты и смывающими средствами»',
    documentNumber: '№ 766н',
    documentDate: '2021-10-29',
    revisionDate: '2021-10-29',
    effectiveFrom: '2023-09-01',
    effectiveTo: '2029-09-01',
    referencePoint:
      'Правила обеспечения работников СИЗ, обязательность осмотра и применения исправных СИЗ',
    officialSourceUrl: 'http://publication.pravo.gov.ru/Document/View/0001202112290039',
    applicability:
      'Подбор, выдача, проверка исправности и применение СИЗ с учётом СОУТ и оценки профрисков',
    reviewedAt: '2026-12-02',
    reviewedBy: 'Требуется подпись ответственного специалиста по ОТ',
    nextReviewAt: '2027-06-01',
    status: 'active',
  },
};

export const OT_DEMO_COURSE: Course = {
  id: 'course-ot-risks-ppe',
  courseVersion: '0.1.0-demo',
  directionId: 'occupational-safety',
  slug: 'workplace-risks-and-ppe',
  title: 'Выявление опасностей на рабочем месте и применение СИЗ',
  summary:
    'Базовый ознакомительный модуль: как осмотреть рабочую зону до начала работ, выявить ключевые риски, проверить исправность СИЗ и действовать при обнаружении нарушений.',
  targetAudience: [
    'Работники производственных, инженерных и хозяйственных подразделений',
    'Вновь принимаемые сотрудники (обобщённый ознакомительный уровень)',
    'Руководители работ и специалисты, контролирующие безопасный допуск',
  ],
  goals: [
    'Проводить системный предсменный осмотр рабочего места до включения оборудования',
    'Отличать исправные СИЗ от непригодных к эксплуатации',
    'Выбирать безопасную последовательность действий при обнаружении угрозы',
  ],
  durationMinutes: 25,
  modules: [
    {
      id: 'mod-ot-1',
      title: 'Модуль 1. Предсменная оценка рисков и базовая защита',
      lessonIds: ['lesson-ot-inspection-ppe'],
    },
  ],
  simulatorIds: ['sim-ot-zone-check'],
  assessmentId: 'test-ot-risks-ppe',
  requiresPracticalTraining: true,
  legalMode: 'informational',
  normativeRefIds: ['pp-rf-2464', 'mintrud-766n'],
  reviewStatus: 'needs_review',
  updatedAt: '2026-12-02',
};

export const OT_DEMO_LESSON: Lesson = {
  id: 'lesson-ot-inspection-ppe',
  lessonVersion: '0.1.0-demo',
  courseId: 'course-ot-risks-ppe',
  moduleId: 'mod-ot-1',
  slug: 'pre-shift-check-and-ppe',
  title: 'Предсменный осмотр рабочего места и проверка СИЗ',
  durationMinutes: 10,
  learningObjective:
    'После изучения урока вы сможете выполнить 4-шаговый осмотр рабочей зоны, выявить критические неисправности СИЗ и не допустить начала работ при неустранённой опасности.',
  explanation: [
    {
      heading: '1. Почему СИЗ — это последний, а не единственный барьер',
      paragraphs: [
        'В управлении профессиональными рисками приоритет всегда остаётся за техническими и организационными мерами: исправным защитным ограждением, блокировками, отключением питания, порядком в проходах и чётким разграничением опасной зоны.',
        'Средства индивидуальной защиты (СИЗ) снижают тяжесть последствий, когда полностью исключить опасный фактор невозможно. Использование СИЗ не отменяет обязанности проверить состояние самой рабочей зоны.',
      ],
    },
    {
      heading: '2. Что проверяют до начала работ',
      paragraphs: [
        'Осмотрите проходы, освещённость, устойчивость конструкций, отсутствие пролитых жидкостей, целостность защитных кожухов и кабелей. Убедитесь, что предупреждающие знаки и ограждения опасных зон находятся на месте.',
        'Осмотрите СИЗ перед каждым применением: отсутствие трещин на корпусе каски, целостность подбородочного ремня и оголовья, чистота и целостность защитных очков, отсутствие порезов и прожогов на перчатках, неистёкший срок годности.',
      ],
    },
  ],
  demonstration: {
    title: 'Базовый алгоритм допуска к задаче (4 шага)',
    steps: [
      'Оцените обстановку вокруг рабочей точки: проходы, ограждения, коммуникации, работа соседних участков.',
      'Проверьте исправность инструмента, оборудования и наличие защитных кожухов.',
      'Осмотрите и правильно наденьте СИЗ, предусмотренные для выполняемого вида работ и выявленных рисков.',
      'При обнаружении неустранимой неисправности или повреждения СИЗ остановите подготовку и сообщите непосредственному руководителю работ.',
    ],
    visualCaption:
      'Последовательность единая для практического тренажёра и текстового чек-листа на рабочем месте.',
  },
  commonMistake: {
    myth: '«Если работа займёт всего пять минут, можно обойтись без защитных очков или с треснувшей каской — ничего не случится».',
    risk: 'Повреждённая каска теряет амортизирующую и ударопрочную способность, а травма глаз от разлетающейся стружки или пыли происходит за доли секунды.',
    correctAction:
      'Даже кратковременная операция в зоне риска требует исправных СИЗ. Повреждённое изделие немедленно выводится из эксплуатации и подлежит замене.',
  },
  practicalCase: {
    situation:
      'Сотруднику поручено осмотреть инженерный узел в технической зоне, где выше по уровню идут монтажные работы. Временное ограждение сдвинуто, а на выданной каске обнаружена трещина на корпусе.',
    analysis:
      'Здесь присутствуют сразу два критических фактора: незащищённый проход в зону возможного падения предметов и неисправное СИЗ головы.',
    takeaway:
      'Вход в зону запрещён до восстановления ограждения/согласования безопасного доступа и получения исправной каски.',
  },
  organizationScopeNote:
    'Этот модуль описывает общие требования, единые для разных отраслей. Конкретный перечень профессиональных рисков на вашем участке, действующие локальные инструкции, нормы выдачи СИЗ, порядок замены неисправного снаряжения и маршруты эвакуации вам дополнительно разъяснит ваш непосредственный руководитель или специалист по охране труда при проведении инструктажа на рабочем месте.',
  selfCheck: {
    id: 'sc-ot-1',
    prompt:
      'Вы обнаружили трещину на корпусе защитной каски прямо перед началом короткой задачи. Как следует поступить?',
    options: [
      { id: 'a', text: 'Выполнить задачу аккуратно, а после смены сдать каску на склад' },
      { id: 'b', text: 'Заклеить трещину изолентой, чтобы корпус не расходился' },
      {
        id: 'c',
        text: 'Не приступать к работе в опасной зоне, вывести каску из эксплуатации и запросить замену у руководителя',
      },
    ],
    correctOptionId: 'c',
    explanation:
      'Повреждённые СИЗ не обеспечивают заявленный уровень защиты и не подлежат «кустарному ремонту». Работу начинают только с исправной заменой.',
  },
  keyTakeaways: [
    'Сначала проверяйте саму зону и ограждения, затем инструмент, затем СИЗ.',
    'Любое повреждение или истёкший срок годности делают СИЗ непригодными.',
    'Ознакомительный онлайн-урок не заменяет обязательный инструктаж и очную практику применения СИЗ.',
  ],
  normativeRefIds: ['pp-rf-2464', 'mintrud-766n'],
  reviewStatus: 'needs_review',
  updatedAt: '2026-12-02',
};

export const OT_DEMO_SCENARIO: ScenarioSpec = {
  id: 'sim-ot-zone-check',
  scenarioVersion: '0.1.0-demo',
  directionId: 'occupational-safety',
  courseId: 'course-ot-risks-ppe',
  title: 'Допуск к работе на участке с зоной монтажа и механических рисков',
  summary:
    'Осмотрите рабочую зону, выявите нарушения и примите безопасное решение до начала выполнения задачи. Тренажёр работает на едином конечном автомате в 3D и HTML.',
  learningObjectives: [
    'Выявлять сдвинутое ограждение и риск падения предметов до входа в зону',
    'Отбраковывать повреждённую каску и проверять наличие защитных очков',
    'Приостанавливать вход в опасную зону до устранения нарушений',
  ],
  initialStateId: 'st-arrival',
  maxScore: 100,
  passingScore: 70,
  objects: [
    {
      id: 'obj-barrier',
      label: 'Временное ограждение участка',
      description: 'Сигнальная стойка сдвинута, проход под зоной монтажа открыт.',
      meshAnchorId: 'industrial_barrier_01',
    },
    {
      id: 'obj-helmet',
      label: 'Защитная каска на стенде',
      description: 'На боковой части корпуса заметна трещина, подбородочный ремень ослаблен.',
      meshAnchorId: 'industrial_helmet_01',
    },
    {
      id: 'obj-goggles',
      label: 'Защитные очки закрытого типа',
      description: 'Линзы чистые, корпус и резинка без повреждений.',
      meshAnchorId: 'industrial_goggles_01',
    },
    {
      id: 'obj-supervisor',
      label: 'Связь с руководителем работ',
      description: 'Позволяет доложить о нарушениях, запросить замену СИЗ и согласовать безопасный доступ.',
      meshAnchorId: 'industrial_terminal_01',
    },
  ],
  actions: [
    { id: 'act-inspect-zone', label: 'Осмотреть рабочую зону и ограждения', objectId: 'obj-barrier' },
    { id: 'act-inspect-ppe', label: 'Проверить каску и защитные очки', objectId: 'obj-helmet' },
    { id: 'act-enter-now', label: 'Сразу пройти к узлу и начать работу без задержек' },
    {
      id: 'act-report-and-replace',
      label: 'Сообщить руководителю о сдвинутом ограждении и запросить замену каски',
      objectId: 'obj-supervisor',
    },
    {
      id: 'act-put-on-damaged',
      label: 'Надеть треснувшую каску с очками и войти в зону',
      objectId: 'obj-helmet',
    },
    {
      id: 'act-confirm-safe-start',
      label: 'Проверить выданную исправную каску, надеть очки и приступить к работе после согласования доступа',
      objectId: 'obj-goggles',
    },
  ],
  states: [
    {
      id: 'st-arrival',
      title: 'Этап 1. Прибытие на участок',
      situationText:
        'Вы подошли к техническому участку для планового осмотра оборудования. Выше по галерее слышен шум монтажных работ. На входе стоят стойки ограждения и стенд с дежурными СИЗ.',
      isTerminal: false,
      availableActionIds: ['act-inspect-zone', 'act-inspect-ppe', 'act-enter-now'],
    },
    {
      id: 'st-zone-checked',
      title: 'Этап 2. Обнаружено нарушение ограждения',
      situationText:
        'Осмотр показал: ограждение опасной зоны под монтажом сдвинуто, предупреждающий знак развёрнут к стене. Необходимо также проверить состояние СИЗ перед принятием решения.',
      isTerminal: false,
      availableActionIds: ['act-inspect-ppe', 'act-report-and-replace', 'act-enter-now'],
    },
    {
      id: 'st-ppe-checked',
      title: 'Этап 2. Выявлено повреждение каски',
      situationText:
        'Вы осмотрели СИЗ: защитные очки исправны, но на корпусе каски видна глубокая трещина. Вы ещё не осмотрели саму рабочую зону — лучше оценить обстановку целиком.',
      isTerminal: false,
      availableActionIds: ['act-inspect-zone', 'act-report-and-replace', 'act-put-on-damaged'],
    },
    {
      id: 'st-both-checked',
      title: 'Этап 3. Полная картина рисков',
      situationText:
        'Оба фактора выявлены: ограждение опасной зоны нарушено, а каска имеет трещину корпуса (защитные очки исправны). Примите решение о дальнейших действиях.',
      isTerminal: false,
      availableActionIds: ['act-report-and-replace', 'act-put-on-damaged'],
    },
    {
      id: 'st-cleared',
      title: 'Этап 4. Нарушения устранены',
      situationText:
        'Руководитель работ приостановил монтажные операции над проходом, ограждение восстановлено, вам выдана исправная каска с актуальным сроком годности.',
      isTerminal: false,
      availableActionIds: ['act-confirm-safe-start'],
    },
    {
      id: 'st-success',
      title: 'Сценарий успешно завершён',
      situationText:
        'Вы выявили риски до входа в опасную зону, не использовали неисправные СИЗ и приступили к работе только после устранения нарушений.',
      isTerminal: true,
      outcome: 'success',
      availableActionIds: [],
    },
    {
      id: 'st-critical-fail',
      title: 'Критическая ошибка безопасности',
      situationText:
        'Вход в опасную зону без устранения нарушений или в повреждённых СИЗ создаёт непосредственную угрозу жизни и здоровью. Тренажёр остановлен для разбора ошибки.',
      isTerminal: true,
      outcome: 'critical_failure',
      availableActionIds: [],
    },
  ],
  transitions: [
    {
      id: 'tr-1',
      fromStateId: 'st-arrival',
      actionId: 'act-inspect-zone',
      toStateId: 'st-zone-checked',
      setFlags: ['zone_checked'],
      scoreDelta: 30,
      feedback: 'Верно: вы оценили обстановку до входа и заметили сдвинутое ограждение.',
    },
    {
      id: 'tr-2',
      fromStateId: 'st-arrival',
      actionId: 'act-inspect-ppe',
      toStateId: 'st-ppe-checked',
      setFlags: ['ppe_checked'],
      scoreDelta: 30,
      feedback: 'Верно: предсменный осмотр СИЗ позволил сразу выявить трещину в каске.',
    },
    {
      id: 'tr-3',
      fromStateId: 'st-arrival',
      actionId: 'act-enter-now',
      toStateId: 'st-critical-fail',
      scoreDelta: 0,
      feedback: 'Критическая ошибка: вы вошли в зону работ без осмотра опасностей и без проверки СИЗ.',
      isCriticalError: true,
      criticalErrorReason: 'Допуск себя в опасную зону без оценки обстановки и проверки СИЗ.',
    },
    {
      id: 'tr-4',
      fromStateId: 'st-zone-checked',
      actionId: 'act-inspect-ppe',
      toStateId: 'st-both-checked',
      setFlags: ['ppe_checked'],
      scoreDelta: 30,
      feedback: 'Отлично: помимо нарушения ограждения вы вовремя обнаружили повреждённую каску.',
    },
    {
      id: 'tr-5',
      fromStateId: 'st-zone-checked',
      actionId: 'act-report-and-replace',
      toStateId: 'st-cleared',
      setFlags: ['reported'],
      scoreDelta: 20,
      feedback:
        'Вы сообщили о нарушении ограждения, но пропустили самостоятельный осмотр СИЗ до звонка — руководитель проверил каску и заменил её.',
    },
    {
      id: 'tr-6',
      fromStateId: 'st-zone-checked',
      actionId: 'act-enter-now',
      toStateId: 'st-critical-fail',
      scoreDelta: 0,
      feedback: 'Критическая ошибка: вы проигнорировали выявленное нарушение ограждения опасной зоны.',
      isCriticalError: true,
      criticalErrorReason: 'Вход в зону монтажа при нарушенном ограждении.',
    },
    {
      id: 'tr-7',
      fromStateId: 'st-ppe-checked',
      actionId: 'act-inspect-zone',
      toStateId: 'st-both-checked',
      setFlags: ['zone_checked'],
      scoreDelta: 30,
      feedback: 'Отлично: теперь выявлены оба фактора — и повреждённая каска, и сдвинутое ограждение.',
    },
    {
      id: 'tr-8',
      fromStateId: 'st-ppe-checked',
      actionId: 'act-report-and-replace',
      toStateId: 'st-cleared',
      setFlags: ['reported'],
      scoreDelta: 20,
      feedback:
        'Вы запросили замену каски, но не осмотрели ограждение заранее. Руководитель устранил оба нарушения перед допуском.',
    },
    {
      id: 'tr-9',
      fromStateId: 'st-ppe-checked',
      actionId: 'act-put-on-damaged',
      toStateId: 'st-critical-fail',
      scoreDelta: 0,
      feedback:
        'Критическая ошибка: каска с трещиной корпуса не защищает от удара и подлежит немедленному выводу из эксплуатации.',
      isCriticalError: true,
      criticalErrorReason: 'Применение заведомо неисправного СИЗ (треснувшая каска).',
    },
    {
      id: 'tr-10',
      fromStateId: 'st-both-checked',
      actionId: 'act-report-and-replace',
      toStateId: 'st-cleared',
      setFlags: ['reported'],
      scoreDelta: 25,
      feedback: 'Правильное решение: работы приостановлены до восстановления ограждения и замены каски.',
    },
    {
      id: 'tr-11',
      fromStateId: 'st-both-checked',
      actionId: 'act-put-on-damaged',
      toStateId: 'st-critical-fail',
      scoreDelta: 0,
      feedback: 'Критическая ошибка: нельзя компенсировать неисправную каску осторожностью.',
      isCriticalError: true,
      criticalErrorReason: 'Вход в зону риска в повреждённой каске и без устранения нарушения ограждения.',
    },
    {
      id: 'tr-12',
      fromStateId: 'st-cleared',
      actionId: 'act-confirm-safe-start',
      toStateId: 'st-success',
      scoreDelta: 15,
      feedback: 'Безопасный допуск подтверждён: зона ограждена, исправные СИЗ надеты.',
    },
  ],
  explanation:
    'Безопасный допуск складывается из комплексной проверки рабочей зоны и СИЗ до начала задачи. При выявлении любого критического дефекта работу не начинают до его устранения.',
  relatedLessonIds: ['lesson-ot-inspection-ppe'],
  normativeRefIds: ['pp-rf-2464', 'mintrud-766n'],
  reviewStatus: 'needs_review',
  requiresOfflinePracticeNote: true,
};

export const OT_DEMO_ASSESSMENT: AssessmentSpec = {
  id: 'test-ot-risks-ppe',
  assessmentVersion: '0.1.0-demo',
  courseId: 'course-ot-risks-ppe',
  title: 'Проверка знаний: предсменный осмотр и применение СИЗ',
  passingScorePercent: 75,
  failOnCriticalError: true,
  shuffleQuestions: true,
  questions: [
    {
      id: 'q-ot-1',
      questionVersion: '1.0',
      kind: 'single',
      prompt: 'Как следует поступить при обнаружении трещины на корпусе защитной каски перед началом работ?',
      isCriticalSafety: true,
      allowOptionShuffle: true,
      options: [
        {
          id: 'a',
          text: 'Не использовать каску, сообщить руководителю и получить исправную замену до входа в опасную зону',
        },
        { id: 'b', text: 'Заклеить трещину прочной лентой и работать с повышенной осторожностью' },
        { id: 'c', text: 'Отложить замену до конца смены, если задача занимает менее 10 минут' },
      ],
      correctOptionIds: ['a'],
      explanation:
        'Это критический вопрос безопасности: повреждённое СИЗ нельзя эксплуатировать и ремонтировать подручными средствами.',
      normativeRefIds: ['mintrud-766n'],
    },
    {
      id: 'q-ot-2',
      questionVersion: '1.0',
      kind: 'multiple',
      prompt: 'Выберите ВСЕ элементы, которые необходимо проверить до начала работы на производственном участке:',
      isCriticalSafety: false,
      allowOptionShuffle: true,
      options: [
        { id: 'a', text: 'Наличие и целостность защитных ограждений и предупреждающих знаков' },
        { id: 'b', text: 'Исправность инструмента и защитных кожухов оборудования' },
        { id: 'c', text: 'Целостность и срок годности применяемых СИЗ' },
        { id: 'd', text: 'Наличие декоративной подсветки стенда инструктажей' },
      ],
      correctOptionIds: ['a', 'b', 'c'],
      explanation:
        'Проверяются условия рабочей зоны, техническое состояние инструмента/ограждений и пригодность СИЗ.',
      normativeRefIds: ['pp-rf-2464', 'mintrud-766n'],
    },
    {
      id: 'q-ot-3',
      questionVersion: '1.0',
      kind: 'sequence',
      prompt: 'Восстановите правильную последовательность действий при подготовке к работе:',
      isCriticalSafety: false,
      allowOptionShuffle: false,
      options: [
        { id: 'step-1', text: 'Оценить обстановку, проходы и ограждения опасной зоны' },
        { id: 'step-2', text: 'Проверить исправность инструмента и защитных кожухов' },
        { id: 'step-3', text: 'Осмотреть и надеть исправные СИЗ' },
        { id: 'step-4', text: 'Приступить к работе только при отсутствии неустранённых нарушений' },
      ],
      correctOptionIds: ['step-1', 'step-2', 'step-3', 'step-4'],
      explanation:
        'Последовательность снижает риск входа в неподготовленную зону или начала работы с неисправной защитой.',
      normativeRefIds: ['pp-rf-2464'],
    },
    {
      id: 'q-ot-4',
      questionVersion: '1.0',
      kind: 'single',
      prompt: 'Заменяет ли прохождение онлайн-тренажёра обязательное практическое обучение применению отдельных СИЗ?',
      isCriticalSafety: false,
      allowOptionShuffle: true,
      options: [
        {
          id: 'a',
          text: 'Нет, цифровой тренажёр помогает закрепить алгоритм, но не заменяет установленную практику',
        },
        { id: 'b', text: 'Да, при результате теста выше 90% очная практика не требуется' },
        { id: 'c', text: 'Да, если тест пройден в режиме 3D' },
      ],
      correctOptionIds: ['a'],
      explanation:
        'Онлайн-симулятор служит вспомогательным учебным инструментом и не заменяет очную практическую отработку там, где она обязательна.',
      normativeRefIds: ['pp-rf-2464'],
    },
  ],
};
