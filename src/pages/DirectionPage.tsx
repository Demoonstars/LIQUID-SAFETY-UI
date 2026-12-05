import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { voiceNarrator } from '@/audio/voiceNarrator';
import { VoiceReadButton } from '@/components/VoiceReadButton';
import { useAppState } from '@/core/state/AppStateContext';
import { experienceBus } from '@/core/state/experienceBus';
import { getCoursesByDirection, getDirectionBySlug, getNormativeRefs } from '@/courses/catalog';

type RoleFilterId = 'all' | 'manager' | 'worker' | 'high-risk' | 'newcomer' | 'office';

interface RoleFilterOption {
  readonly id: RoleFilterId;
  readonly label: string;
  readonly hint: string;
}

interface OtProgramSpec {
  readonly id: string;
  readonly code: string;
  readonly legalBasis: string;
  readonly title: string;
  readonly purpose: string;
  readonly whoMustTake: string;
  readonly keyNote: string;
  readonly hours: string;
  readonly periodicity: string;
  readonly practice: string;
  readonly roles: readonly RoleFilterId[];
  readonly availability: 'active' | 'planned';
  readonly availabilityLabel: string;
  readonly courseSlug?: string;
  readonly simulatorId?: string;
  readonly testId?: string;
}

const ROLE_FILTERS: readonly RoleFilterOption[] = [
  {
    id: 'all',
    label: 'Все программы',
    hint: 'Полный состав обязательного обучения по охране труда в соответствии с Постановлением Правительства РФ № 2464 (в ред. ПП РФ № 805).',
  },
  {
    id: 'newcomer',
    label: 'Вновь принятые сотрудники',
    hint: 'Вводный и первичный инструктажи проводятся до начала работы. Обучение по профильным программам и СИЗ — не позднее 60 календарных дней со дня трудоустройства.',
  },
  {
    id: 'worker',
    label: 'Рабочие и исполнители',
    hint: 'Обязательны инструктажи, стажировка (по перечню работодателя), Программа Б, обучение по СИЗ (при применении СИЗ, требующих практических навыков) и первая помощь.',
  },
  {
    id: 'high-risk',
    label: 'Работы повышенной опасности',
    hint: 'К стандартной подготовке добавляются Программа В и усиленные требования для новичков в первый год работы: стажировка от 5 смен и повторный инструктаж раз в 3 месяца.',
  },
  {
    id: 'manager',
    label: 'Руководители и специалисты по ОТ',
    hint: 'Руководителям организаций и подразделений, специалистам по ОТ и членам комиссий по проверке знаний обязательна Программа А, а при руководстве работами — также Программы Б и В.',
  },
  {
    id: 'office',
    label: 'Офисные сотрудники',
    hint: 'Вводный инструктаж обязателен для всех. От первичного, повторного инструктажа и Программы Б работник может быть освобождён приказом работодателя, если по СОУТ установлен 1-й или 2-й класс условий труда и работа связана только с ПК и оргтехникой.',
  },
];

const OT_PROGRAMS: readonly OtProgramSpec[] = [
  {
    id: 'ot-briefings',
    code: 'Разделы II–III ПП № 2464',
    legalBasis: 'Инструктажи и стажировка на рабочем месте',
    title: 'Инструктажи по охране труда и стажировка',
    purpose:
      'Допуск к самостоятельной работе на конкретном участке. Вводный инструктаж знакомит с общими правилами организации, первичный и повторный — с опасностями конкретного рабочего места и локальными инструкциями, а стажировка позволяет отработать безопасные приёмы под контролем опытного наставника.',
    whoMustTake:
      'Вводный инструктаж — все вновь принятые работники, командированные и практиканты до начала работы. Первичный и повторный — все работники, кроме освобождённых офисных должностей. Стажировка — работники, выполняющие работы с вредными факторами и работы повышенной опасности (по утверждённому перечню работодателя).',
    keyNote:
      'Повторный инструктаж проводится не реже 1 раза в 6 месяцев. По редакции 2026 года (ПП № 805) для вновь принятых работников на работах повышенной опасности в первый год работы повторный инструктаж проводится раз в 3 месяца, а стажировка длится не менее 5 смен. Стажировку нельзя совмещать с практическими занятиями по программам обучения.',
    hours: 'От 2 смен (новичкам на РПО — от 5 смен)',
    periodicity: 'Повторный: 1 раз в 6 мес. (РПО в 1-й год — 1 раз в 3 мес.)',
    practice: 'Очно на рабочем месте под руководством наставника',
    roles: ['all', 'newcomer', 'worker', 'high-risk', 'manager', 'office'],
    availability: 'active',
    availabilityLabel: 'Открыт полный курс · 4 урока',
    courseSlug: 'ot-briefings-and-internship',
    testId: 'test-ot-briefings-internship',
  },
  {
    id: 'ot-program-a',
    code: 'Программа А · п. 46 «а»',
    legalBasis: 'ПП РФ № 2464, п. 46 «а», п. 53',
    title: 'Общие вопросы охраны труда и функционирования СУОТ',
    purpose:
      'Формирует понимание того, как устроена система управления охраной труда (СУОТ) в организации: требования трудового законодательства, распределение обязанностей и ответственности должностных лиц, организация медосмотров, СОУТ, оценки профессиональных рисков и расследования несчастных случаев.',
    whoMustTake:
      'Руководитель организации и руководители филиалов; заместители руководителя, на которых приказом возложены обязанности по охране труда; руководители структурных подразделений и их заместители; специалисты по охране труда; члены комиссий по проверке знаний и комитетов по ОТ; уполномоченные (доверенные) лица по охране труда.',
    keyNote:
      'При внутреннем совместительстве или переводе на другую должность повторное обучение не требуется, если сохраняются прежние условия труда и выявленные опасности не изменились.',
    hours: 'Не менее 16 часов',
    periodicity: 'Не реже 1 раза в 3 года (новичкам — до 60 дней)',
    practice: 'Разбор управленческих процедур и кейсов СУОТ',
    roles: ['all', 'manager', 'newcomer'],
    availability: 'planned',
    availabilityLabel: 'Готовится отдельный курс',
  },
  {
    id: 'ot-program-b',
    code: 'Программа Б · п. 46 «б»',
    legalBasis: 'ПП РФ № 2464, п. 46 «б», п. 49',
    title: 'Безопасные методы и приёмы работ при воздействии вредных и опасных факторов',
    purpose:
      'Обучает конкретным мерам защиты от производственных рисков, выявленных на рабочем месте по результатам СОУТ и оценки профрисков: предсменный осмотр участка, работа с ограждениями и блокировками, безопасная эксплуатация оборудования, порядок остановки работ и доклада при обнаружении угрозы.',
    whoMustTake:
      'Руководители структурных подразделений и их заместители; специалисты и инженерно-технические работники; работники рабочих профессий; специалисты по охране труда; члены комиссий по проверке знаний; лица, проводящие инструктажи и обучение по охране труда.',
    keyNote:
      'Теоретическая часть и самопроверка алгоритмов могут изучаться дистанционно, но отработка практических умений и навыков (не менее 25% часов) проводится очно. Офисные работники с классом 1 или 2, работающие только за ПК и оргтехникой, могут быть освобождены решением работодателя.',
    hours: 'Не менее 16 часов',
    periodicity: 'Не реже 1 раза в 3 года (новичкам — до 60 дней)',
    practice: 'Не менее 25% времени — очная практика',
    roles: ['all', 'worker', 'high-risk', 'manager', 'newcomer'],
    availability: 'active',
    availabilityLabel: 'Открыт базовый модуль',
    courseSlug: 'workplace-risks-and-ppe',
    simulatorId: 'sim-ot-zone-check',
    testId: 'test-ot-risks-ppe',
  },
  {
    id: 'ot-program-v',
    code: 'Программа В · п. 46 «в»',
    legalBasis: 'ПП РФ № 2464, п. 46 «в», п. 60',
    title: 'Безопасные методы и приёмы выполнения работ повышенной опасности',
    purpose:
      'Специальная подготовка к выполнению работ с дополнительными требованиями безопасности: работы на высоте, в ограниченных и замкнутых пространствах (ОЗП), огневые, газоопасные, земляные работы, обслуживание объектов под давлением и другие виды работ из перечня работодателя. Включает порядок оформления нарядов-допусков.',
    whoMustTake:
      'Работники, непосредственно выполняющие работы повышенной опасности, а также лица, ответственные за их организацию, выполнение и контроль (выдающие наряды-допуски, руководители и производители работ, допускающие, члены специализированных комиссий).',
    keyNote:
      'С 31 августа 2026 года (ПП РФ № 805) периодичность обучения по Программе В по умолчанию составляет не реже 1 раза в 3 года, если отраслевыми Правилами по охране труда (ПОТ) для конкретного вида работ не установлен более короткий срок. Программа объединяет общие требования № 2464 и профильные ПОТ.',
    hours: 'По программе и отраслевым ПОТ',
    periodicity: '1 раз в 3 года (если ПОТ не требуют чаще)',
    practice: 'Не менее 25% времени — очная практика на полигоне',
    roles: ['all', 'high-risk', 'manager', 'newcomer'],
    availability: 'planned',
    availabilityLabel: 'Готовится отдельный курс',
  },
  {
    id: 'ot-program-ppe',
    code: 'Программа СИЗ · Раздел V',
    legalBasis: 'ПП РФ № 2464, пп. 38–42; Приказ Минтруда № 766н',
    title: 'Использование и применение средств индивидуальной защиты (СИЗ)',
    purpose:
      'Учит правильно подбирать, осматривать до и после применения, надевать, подгонять и своевременно отбраковывать средства индивидуальной защиты. Показывает, почему СИЗ — последний защитный барьер и какие дефекты запрещают их дальнейшую эксплуатацию.',
    whoMustTake:
      'Работники, применяющие СИЗ, использование которых требует практических навыков (страховочные привязи, респираторы и противогазы, диэлектрические и изолирующие средства, защитные каски со спецэлементами и др. по перечню работодателя), а также председатели, заместители и члены комиссий по проверке знаний по СИЗ.',
    keyNote:
      'Если работник использует только простые СИЗ, не требующие специальных навыков (например, обычную спецодежду или базовые перчатки), способы проверки их исправности доводятся в рамках инструктажа на рабочем месте. Для остальных обязательно очное обучение с демонстрацией и тренировкой навыков — не менее 50% часов.',
    hours: 'По программе работодателя',
    periodicity: 'Не реже 1 раза в 3 года (новичкам — до 60 дней)',
    practice: 'Не менее 50% времени — очная тренировка с СИЗ',
    roles: ['all', 'worker', 'high-risk', 'manager', 'newcomer'],
    availability: 'active',
    availabilityLabel: 'Открыт базовый модуль',
    courseSlug: 'workplace-risks-and-ppe',
    simulatorId: 'sim-ot-zone-check',
    testId: 'test-ot-risks-ppe',
  },
];

const LEARNING_ROUTE_STEPS = [
  {
    num: '01',
    title: 'Определение обязательных программ',
    desc: 'Сотрудник выбирает свою категорию и видит перечень программ, требуемых по ПП РФ № 2464.',
  },
  {
    num: '02',
    title: 'Изучение теории и алгоритмов',
    desc: 'Структурированный урок с разбором требований, частых нарушений и реальной производственной ситуации.',
  },
  {
    num: '03',
    title: 'Отработка решений в тренажёре',
    desc: 'Пошаговый осмотр участка, проверка СИЗ и принятие безопасного решения до допуска к работе.',
  },
  {
    num: '04',
    title: 'Самопроверка знаний',
    desc: 'Тестирование с контролем критических вопросов безопасности и разбором каждой ошибки.',
  },
  {
    num: '05',
    title: 'Очная практика на предприятии',
    desc: 'Обязательное закрепление навыков с реальными СИЗ, оборудованием и стажировка у наставника.',
  },
  {
    num: '06',
    title: 'Официальная проверка знаний',
    desc: 'Прохождение проверки в комиссии организации или учебном центре с оформлением протокола.',
  },
] as const;

const FIRST_AID_BRIDGE_TEXT =
  'Обучение оказанию первой помощи пострадавшим. Обучение первой помощи входит в систему подготовки по ПП РФ № 2464 (объём не менее 8 часов, не менее 50% — очная практика на тренажёрах, периодичность 1 раз в 3 года), а также регулируется ст. 31 ФЗ № 323-ФЗ и Приказом Минздрава РФ № 220н. Обязательно для работников рабочих профессий, водителей, лиц, проводящих инструктажи, членов комиссий по ОТ и вновь принятых сотрудников без стажа. На платформе оно вынесено в отдельное направление, чтобы не смешивать медицинские алгоритмы с регламентами СУОТ.';

const LEGAL_SCOPE_TEXT =
  'Важно: дистанционная подготовка и обязательная очная практика по пункту 66 Правил № 2464. Платформа предназначена для изучения теоретических требований, разбора типовых ошибок, отработки последовательности действий в тренажёре и самопроверки знаний. В соответствии с Постановлением Правительства РФ № 2464 в редакции ПП РФ № 805 от 30.06.2026 практические занятия по применению СИЗ, отработке безопасных приёмов работ, оказанию первой помощи и стажировка на рабочем месте проводятся исключительно очно с использованием реальных средств защиты и оборудования. Конкретный перечень программ для вашей должности утверждается локальными актами работодателя.';

function buildProgramSpeechText(program: OtProgramSpec): string {
  return [
    `${program.title}.`,
    `Для чего нужна программа: ${program.purpose}`,
    `Кто обязан проходить: ${program.whoMustTake}`,
    `Важные требования и исключения: ${program.keyNote}`,
    `Объём: ${program.hours}. Периодичность: ${program.periodicity}. Практическая часть: ${program.practice}.`,
  ].join(' ');
}

export function DirectionPage() {
  const { directionSlug = '' } = useParams();
  const direction = getDirectionBySlug(directionSlug);
  const firstAidDirection = getDirectionBySlug('first-aid');
  const { effective } = useAppState();
  const [selectedRole, setSelectedRole] = useState<RoleFilterId>('all');

  useEffect(() => {
    return () => {
      voiceNarrator.stop();
    };
  }, [directionSlug]);

  if (!direction || !direction.isEnabled) {
    return (
      <section className="reading-surface stack-md">
        <h1>Направление не найдено или находится в разработке</h1>
        <p className="muted">
          Первым полностью проработанным направлением платформы является «Охрана труда».
        </p>
        <div>
          <Link to="/directions/occupational-safety" className="btn btn-primary">
            Перейти в «Охрану труда»
          </Link>
        </div>
      </section>
    );
  }

  const courses = getCoursesByDirection(direction.id);
  const primaryCourse = courses[0];
  const normativeRefs = getNormativeRefs(['tk-rf-ot', 'pp-rf-2464', 'mintrud-766n']);
  const activeRoleMeta = ROLE_FILTERS.find((item) => item.id === selectedRole) ?? ROLE_FILTERS[0];
  const visiblePrograms =
    selectedRole === 'all'
      ? OT_PROGRAMS
      : OT_PROGRAMS.filter((program) => program.roles.includes(selectedRole));

  const directionIntroSpeech = `${direction.title}. ${direction.summary} Обучение по охране труда в Российской Федерации строится по модульному принципу: набор программ зависит от должности, результатов СОУТ, оценки профессиональных рисков и выполняемых работ повышенной опасности.`;

  return (
    <div className="stack-lg">
      {effective.webglEnabled && (
        <div
          className="stage-viewport-window no-print"
          aria-label={`Интерактивная сцена направления ${direction.title}`}
        >
          <span className="stage-viewport-badge">Кабинет ОТ · 3D</span>
        </div>
      )}

      <section
        className="reading-surface stack-md"
        style={{ ['--world-accent' as string]: direction.accentToken }}
      >
        <div className="direction-card-head">
          <span className="badge badge-world">
            <span className="badge-beacon" aria-hidden="true" />
            <span className="badge-label">{direction.worldTitle}</span>
          </span>
          <span className="badge">ПП РФ № 2464 (ред. № 805 от 30.06.2026)</span>
        </div>
        <div className="section-voice-head">
          <h1 style={{ margin: 0 }}>{direction.title}</h1>
          <VoiceReadButton
            clipId={`dir__${direction.id}__intro`}
            text={directionIntroSpeech}
            label="Озвучить обзор"
            ariaLabel={`Озвучить обзор направления ${direction.title}`}
            compact
          />
        </div>
        <p className="muted reading-prose" style={{ margin: 0 }}>
          {direction.summary} Обучение по охране труда в Российской Федерации строится по модульному
          принципу: набор программ зависит от должности, результатов СОУТ, оценки профессиональных
          рисков и выполняемых работ повышенной опасности.
        </p>
        <div className="btn-row">
          {primaryCourse && (
            <Link
              to={`/courses/${primaryCourse.slug}`}
              className="btn btn-primary"
              onClick={() => experienceBus.emit('uiSound', 'click')}
            >
              Начать обучение по маршруту
            </Link>
          )}
          <Link
            to="/simulators/sim-ot-zone-check"
            className="btn"
            onClick={() => experienceBus.emit('uiSound', 'click')}
          >
            Открыть 3D-тренажёр участка
          </Link>
          <Link
            to="/tests/test-ot-risks-ppe"
            className="btn btn-ghost"
            onClick={() => experienceBus.emit('uiSound', 'click')}
          >
            Быстрая диагностика знаний
          </Link>
        </div>
      </section>

      <section
        aria-labelledby="ot-programs-heading"
        className="stack-md"
        style={{ ['--world-accent' as string]: direction.accentToken }}
      >
        <div className="section-bar">
          <div className="section-bar-heading">
            <span className="section-kicker">Структура обучения по ПП РФ № 2464</span>
            <h2 id="ot-programs-heading" className="section-bar-title">
              Программы подготовки по охране труда
            </h2>
          </div>
          <span className="section-status-pill">
            <span className="status-beacon" aria-hidden="true" />
            Показано программ: {visiblePrograms.length} из {OT_PROGRAMS.length}
          </span>
        </div>

        <div className="panel stack-md">
          <div className="role-filter-head">
            <strong>Подбор программ по вашей категории</strong>
            <span className="muted" style={{ fontSize: '0.88rem' }}>
              Нажмите на роль, чтобы оставить только те виды обучения, которые касаются вашей работы.
            </span>
          </div>
          <div
            className="role-filter-row"
            role="group"
            aria-label="Фильтр программ по категории сотрудника"
          >
            {ROLE_FILTERS.map((role) => {
              const isSelected = selectedRole === role.id;
              return (
                <button
                  key={role.id}
                  type="button"
                  className={
                    isSelected ? 'btn role-filter-btn is-active' : 'btn btn-ghost role-filter-btn'
                  }
                  aria-pressed={isSelected}
                  onClick={() => {
                    experienceBus.emit('uiSound', 'click');
                    setSelectedRole(role.id);
                  }}
                >
                  {role.label}
                </button>
              );
            })}
          </div>
          {activeRoleMeta && (
            <p className="muted role-filter-hint" style={{ margin: 0 }}>
              {activeRoleMeta.hint}
            </p>
          )}
        </div>

        <div className="programs-grid">
          {visiblePrograms.map((program) => (
            <article
              key={program.id}
              className="panel panel-accent panel-interactive program-card"
              style={{ ['--world-accent' as string]: direction.accentToken }}
            >
              <div className="direction-card-head">
                <span className="badge badge-world">
                  <span className="badge-beacon" aria-hidden="true" />
                  <span className="badge-label">{program.code}</span>
                </span>
                <span className={program.availability === 'active' ? 'badge badge-ok' : 'badge'}>
                  {program.availabilityLabel}
                </span>
              </div>

              <div className="program-card-title-block">
                <div className="section-voice-head">
                  <h3 className="direction-card-title">{program.title}</h3>
                  <VoiceReadButton
                    clipId={`ot-program__${program.id}`}
                    text={buildProgramSpeechText(program)}
                    ariaLabel={`Озвучить описание программы: ${program.title}`}
                    compact
                  />
                </div>
                <span className="program-legal-ref">{program.legalBasis}</span>
              </div>

              <div className="program-detail-list">
                <div className="program-detail-item">
                  <span className="program-detail-label">Для чего нужна программа</span>
                  <p className="program-detail-text">{program.purpose}</p>
                </div>
                <div className="program-detail-item">
                  <span className="program-detail-label">Кто обязан проходить</span>
                  <p className="program-detail-text">{program.whoMustTake}</p>
                </div>
                <div className="program-detail-item program-detail-note">
                  <span className="program-detail-label">Важные требования и исключения</span>
                  <p className="program-detail-text">{program.keyNote}</p>
                </div>
              </div>

              <dl className="program-meta-grid">
                <div className="program-meta-cell">
                  <dt>Объём</dt>
                  <dd>{program.hours}</dd>
                </div>
                <div className="program-meta-cell">
                  <dt>Периодичность</dt>
                  <dd>{program.periodicity}</dd>
                </div>
                <div className="program-meta-cell">
                  <dt>Практическая часть</dt>
                  <dd>{program.practice}</dd>
                </div>
              </dl>

              <div className="program-card-actions">
                {program.availability === 'active' && program.courseSlug ? (
                  <div className="btn-row">
                    <Link
                      to={`/courses/${program.courseSlug}`}
                      className="btn btn-primary"
                      onClick={() => experienceBus.emit('uiSound', 'click')}
                    >
                      Открыть учебный курс
                    </Link>
                    {program.simulatorId && (
                      <Link
                        to={`/simulators/${program.simulatorId}`}
                        className="btn btn-ghost"
                        onClick={() => experienceBus.emit('uiSound', 'click')}
                      >
                        Тренажёр
                      </Link>
                    )}
                    {program.testId && (
                      <Link
                        to={`/tests/${program.testId}`}
                        className="btn btn-ghost"
                        onClick={() => experienceBus.emit('uiSound', 'click')}
                      >
                        Тест
                      </Link>
                    )}
                  </div>
                ) : (
                  <span className="muted" style={{ fontSize: '0.86rem' }}>
                    Контент программы готовится к публикации. Базовый предсменный осмотр, проверку
                    СИЗ и курс по инструктажам можно пройти уже сейчас.
                  </span>
                )}
              </div>
            </article>
          ))}
        </div>

        <article
          className="panel panel-accent bridge-card"
          style={{ ['--world-accent' as string]: 'var(--world-life)' }}
        >
          <div className="bridge-card-body">
            <div className="direction-card-head">
              <span className="badge badge-world">
                <span className="badge-beacon" aria-hidden="true" />
                <span className="badge-label">Связанный раздел · ПП РФ № 2464 (раздел IV)</span>
              </span>
              <span className="badge">
                {firstAidDirection?.isEnabled ? 'Открыто' : 'Отдельное направление · Скоро'}
              </span>
            </div>
            <div className="section-voice-head">
              <h3 className="direction-card-title">
                Обучение оказанию первой помощи пострадавшим
              </h3>
              <VoiceReadButton
                clipId="ot-bridge__first-aid"
                text={FIRST_AID_BRIDGE_TEXT}
                ariaLabel="Озвучить блок: Обучение оказанию первой помощи пострадавшим"
                compact
              />
            </div>
            <p className="muted" style={{ margin: 0, lineHeight: 1.6 }}>
              Обучение первой помощи входит в систему подготовки по ПП РФ № 2464 (объём не менее 8
              часов, не менее 50% — очная практика на тренажёрах, периодичность 1 раз в 3 года), а
              также регулируется ст. 31 ФЗ № 323-ФЗ и Приказом Минздрава РФ № 220н. Обязательно для
              работников рабочих профессий, водителей, лиц, проводящих инструктажи, членов комиссий
              по ОТ и вновь принятых сотрудников без стажа. На платформе оно вынесено в отдельное
              направление, чтобы не смешивать медицинские алгоритмы с регламентами СУОТ.
            </p>
          </div>
          <div className="bridge-card-action">
            {firstAidDirection?.isEnabled ? (
              <Link
                to={`/directions/${firstAidDirection.slug}`}
                className="btn btn-primary"
                onClick={() => experienceBus.emit('uiSound', 'click')}
              >
                Перейти в «Первую помощь»
              </Link>
            ) : (
              <Link
                to="/"
                className="btn btn-ghost"
                onClick={() => experienceBus.emit('uiSound', 'click')}
              >
                К каталогу 6 направлений
              </Link>
            )}
          </div>
        </article>
      </section>

      <section aria-labelledby="dir-courses-heading" className="stack-md">
        <div className="section-bar">
          <div className="section-bar-heading">
            <span className="section-kicker">Готово к прохождению сейчас</span>
            <h2 id="dir-courses-heading" className="section-bar-title">
              Открытые учебные модули направления
            </h2>
          </div>
          <span className="section-status-pill">Доступно курсов: {courses.length}</span>
        </div>
        <div className="grid-cards">
          {courses.map((course) => {
            const isDemo = course.courseVersion.includes('demo');
            const lessonCount = course.modules.reduce((acc, mod) => acc + mod.lessonIds.length, 0);
            return (
              <article
                key={course.id}
                className="panel panel-accent"
                style={{ ['--world-accent' as string]: direction.accentToken }}
              >
                <span className={isDemo ? 'badge badge-warn' : 'badge badge-ok'}>
                  {isDemo ? 'Ознакомительный модуль' : 'Учебный курс'} · v{course.courseVersion}
                </span>
                <h3 style={{ margin: 0 }}>{course.title}</h3>
                <p className="muted" style={{ margin: 0 }}>
                  {course.summary}
                </p>
                <p className="muted" style={{ margin: 0, fontSize: '0.9rem' }}>
                  Уроков: {lessonCount} · Длительность: ~{course.durationMinutes} мин · Обновлено:{' '}
                  {course.updatedAt}
                </p>
                <div style={{ marginTop: 'auto' }}>
                  <Link
                    to={`/courses/${course.slug}`}
                    className="btn btn-primary"
                    onClick={() => experienceBus.emit('uiSound', 'click')}
                  >
                    Открыть программу курса
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="reading-surface stack-md" aria-labelledby="route-heading">
        <h2 id="route-heading" style={{ margin: 0 }}>
          Как устроен маршрут подготовки
        </h2>
        <ol className="route-grid">
          {LEARNING_ROUTE_STEPS.map((step) => (
            <li key={step.num} className="route-step">
              <span className="route-num">{step.num}</span>
              <strong>{step.title}</strong>
              <span className="muted" style={{ fontSize: '0.9rem' }}>
                {step.desc}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section className="reading-surface stack-md" aria-labelledby="legal-scope-heading">
        <div className="org-scope-callout">
          <div className="section-voice-head">
            <strong id="legal-scope-heading">
              Важно: дистанционная подготовка и обязательная очная практика (п. 66 Правил № 2464)
            </strong>
            <VoiceReadButton
              clipId="ot-legal__pp2464"
              text={LEGAL_SCOPE_TEXT}
              ariaLabel="Озвучить разъяснение о дистанционной подготовке и очной практике"
              compact
            />
          </div>
          <p className="muted" style={{ margin: 0, lineHeight: 1.6 }}>
            Платформа предназначена для изучения теоретических требований, разбора типовых ошибок,
            отработки последовательности действий в тренажёре и самопроверки знаний. В соответствии с
            Постановлением Правительства РФ № 2464 (в редакции ПП РФ № 805 от 30.06.2026)
            практические занятия по применению СИЗ, отработке безопасных приёмов работ, оказанию
            первой помощи и стажировка на рабочем месте проводятся исключительно очно с
            использованием реальных средств защиты и оборудования. Конкретный перечень программ для
            вашей должности утверждается локальными актами работодателя.
          </p>
        </div>

        {normativeRefs.length > 0 && (
          <div className="stack-md">
            <h3 style={{ margin: 0 }}>Нормативная база раздела</h3>
            <ul className="normative-ref-list">
              {normativeRefs.map((ref) => (
                <li key={ref.documentId} className="normative-ref-item">
                  <div className="normative-ref-head">
                    <strong>
                      {ref.title} ({ref.documentNumber} от {ref.documentDate})
                    </strong>
                    <span className="badge badge-ok">
                      Действует до {ref.effectiveTo ?? 'бессрочно'}
                    </span>
                  </div>
                  <p className="muted" style={{ margin: 0, fontSize: '0.9rem' }}>
                    {ref.referencePoint}. Применение: {ref.applicability}.
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
