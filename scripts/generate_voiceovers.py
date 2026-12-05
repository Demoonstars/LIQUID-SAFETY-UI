#!/usr/bin/env python3
"""
Генератор студийной нейро-озвучки для SAFETY UNIVERSE (LIQUID-SAFETY-UI).
Использует Microsoft Neural TTS (edge-tts) и автоматически обновляет src/audio/voiceManifest.ts.

Установка зависимостей (один раз):
    pip install edge-tts

Запуск из корня репозитория:
    python scripts/generate_voiceovers.py
    python scripts/generate_voiceovers.py --voice ru-RU-SvetlanaNeural --rate -3%
    python scripts/generate_voiceovers.py --force
"""

from __future__ import annotations

import argparse
import asyncio
import json
import re
import subprocess
import sys
from pathlib import Path

try:
    import edge_tts
except ImportError:
    print("Ошибка: пакет edge-tts не установлен. Выполните: pip install edge-tts", file=sys.stderr)
    sys.exit(1)

REPO_ROOT = Path(__file__).resolve().parent.parent
VOICE_DIR = REPO_ROOT / "public" / "assets" / "voice"
MANIFEST_PATH = REPO_ROOT / "src" / "audio" / "voiceManifest.ts"

SPEECH_REPLACEMENTS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"ПП\s*РФ\s*№\s*"), "Постановление Правительства Российской Федерации номер "),
    (re.compile(r"ПП\s*№\s*"), "Постановление Правительства номер "),
    (re.compile(r"(?<!\w)ТК\s*РФ(?!\w)"), "Трудовой кодекс Российской Федерации"),
    (re.compile(r"(?<!\w)ГК\s*РФ(?!\w)"), "Гражданский кодекс Российской Федерации"),
    (re.compile(r"ФЗ\s*№\s*"), "Федеральный закон номер "),
    (re.compile(r"125-ФЗ"), "125-й Федеральный закон"),
    (re.compile(r"426-ФЗ"), "426-й Федеральный закон"),
    (re.compile(r"323-ФЗ"), "323-й Федеральный закон"),
    (re.compile(r"116-ФЗ"), "116-й Федеральный закон"),
    (re.compile(r"197-ФЗ"), "197-й Федеральный закон"),
    (re.compile(r"(?<!\w)СУОТ(?!\w)"), "система управления охраной труда"),
    (re.compile(r"(?<!\w)СОУТ(?!\w)"), "специальная оценка условий труда"),
    (re.compile(r"(?<!\w)СИЗ(?!\w)"), "средства индивидуальной защиты"),
    (re.compile(r"(?<!\w)ОПР(?!\w)"), "оценка профессиональных рисков"),
    (re.compile(r"(?<!\w)ИОТ(?!\w)"), "инструкция по охране труда"),
    (re.compile(r"(?<!\w)ПВТР(?!\w)"), "правила внутреннего трудового распорядка"),
    (re.compile(r"(?<!\w)ГПХ(?!\w)"), "гражданско-правового характера"),
    (re.compile(r"(?<!\w)ГИТ(?!\w)"), "Государственная инспекция труда"),
    (re.compile(r"(?<!\w)НПА(?!\w)"), "нормативные правовые акты"),
    (re.compile(r"(?<!\w)ЛНА(?!\w)"), "локальные нормативные акты"),
    (re.compile(r"(?<!\w)РПО(?!\w)"), "работы повышенной опасности"),
    (re.compile(r"(?<!\w)ОЗП(?!\w)"), "ограниченные и замкнутые пространства"),
    (re.compile(r"(?<!\w)ПОТ(?!\w)"), "правила по охране труда"),
    (re.compile(r"(?<!\w)ЛПП(?!\w)"), "лечебно-профилактическое питание"),
    (re.compile(r"(?<!\w)УЗО(?!\w)"), "устройство защитного отключения"),
    (re.compile(r"(?<!\w)МФУ(?!\w)"), "многофункциональные устройства"),
    (re.compile(r"(?<!\w)ПК(?!\w)"), "персональный компьютер"),
    (re.compile(r"(?<!\w)ЧС(?!\w)"), "чрезвычайные ситуации"),
    (re.compile(r"(?<!\w)НС(?!\w)"), "несчастный случай"),
    (re.compile(r"(?<!\w)ОТ(?!\w)"), "охрана труда"),
    (re.compile(r"(?<!\w)в\s*т\.ч\."), "в том числе"),
    (re.compile(r"(?<!\w)и\s*др\."), "и другие"),
    (re.compile(r"(?<!\w)ред\.\s*"), "редакция "),
    (re.compile(r"(?<!\w)ст\.\s*"), "статья "),
    (re.compile(r"(?<!\w)ч\.\s*"), "часть "),
    (re.compile(r"(?<!\w)пп\.\s*"), "пункты "),
    (re.compile(r"(?<!\w)п\.\s*"), "пункт "),
    (re.compile(r"(?<!\w)к\.д\."), "календарных дней"),
    (re.compile(r"(?<!\w)мес\."), "месяцев"),
    (re.compile(r"(?<!\w)vs(?!\w)", re.IGNORECASE), "против"),
    (re.compile(r"№\s*"), "номер "),
    (re.compile(r"[·•→]"), ", "),
    (re.compile(r"\s*/\s*"), ", "),
]

STATIC_DIRECTION_CLIPS: dict[str, str] = {
    "dir__occupational-safety__intro": (
        "Охрана труда. Идентификация производственных опасностей, оценка профессиональных рисков, "
        "применение СИЗ и безопасные алгоритмы работ. Обучение по охране труда в Российской Федерации "
        "строится по модульному принципу: набор программ зависит от должности, результатов СОУТ, "
        "оценки профессиональных рисков и выполняемых работ повышенной опасности."
    ),
    "ot-bridge__first-aid": (
        "Обучение оказанию первой помощи пострадавшим. Обучение первой помощи входит в систему "
        "подготовки по ПП РФ № 2464: объём не менее 8 часов, не менее 50 процентов — очная практика "
        "на тренажёрах, периодичность 1 раз в 3 года, а также регулируется ст. 31 ФЗ № 323-ФЗ и "
        "Приказом Минздрава РФ № 220н. Обязательно для работников рабочих профессий, водителей, лиц, "
        "проводящих инструктажи, членов комиссий по ОТ и вновь принятых сотрудников без стажа. На "
        "платформе оно вынесено в отдельное направление, чтобы не смешивать медицинские алгоритмы "
        "с регламентами СУОТ."
    ),
    "ot-legal__pp2464": (
        "Важно: дистанционная подготовка и обязательная очная практика по пункту 66 Правил № 2464. "
        "Платформа предназначена для изучения теоретических требований, разбора типовых ошибок, "
        "отработки последовательности действий в тренажёре и самопроверки знаний. В соответствии с "
        "ПП РФ № 2464 в редакции ПП РФ № 805 от 30 июня 2026 года практические занятия по применению "
        "СИЗ, отработке безопасных приёмов работ, оказанию первой помощи и стажировка на рабочем месте "
        "проводятся исключительно очно с использованием реальных средств защиты и оборудования. "
        "Конкретный перечень программ для вашей должности утверждается локальными актами работодателя."
    ),
}


def normalize_text(raw: str) -> str:
    text = re.sub(r"\s+", " ", raw).strip()
    for pattern, repl in SPEECH_REPLACEMENTS:
        text = pattern.sub(repl, text)
    text = re.sub(r"\s+([,.;:!?])", r"\1", text)
    text = re.sub(r",\s*,+", ", ", text)
    return text.strip()


def load_ts_lessons() -> list[dict]:
    """Читает уроки из content/occupational-safety/*.ts через esbuild, встроенный в Vite."""
    node_code = r"""
const esbuild = require('esbuild');
const path = require('path');

function loadModule(relPath) {
  const res = esbuild.buildSync({
    entryPoints: [path.resolve(relPath)],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false,
  });
  const mod = { exports: {} };
  const fn = new Function('exports', 'require', 'module', res.outputFiles[0].text);
  fn(mod.exports, require, mod);
  return mod.exports;
}

const demo = loadModule('content/occupational-safety/demoData.ts');
const briefings = loadModule('content/occupational-safety/briefingsData.ts');
const lessons = [demo.OT_DEMO_LESSON, ...(briefings.OT_BRIEFINGS_LESSONS || [])];
process.stdout.write(JSON.stringify(lessons));
"""
    proc = subprocess.run(
        ["node", "-e", node_code],
        cwd=str(REPO_ROOT),
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=False,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"Не удалось прочитать TS-уроки через Node/esbuild:\n{proc.stderr}")
    return json.loads(proc.stdout)


def extract_ot_program_clips() -> dict[str, str]:
    """Извлекает карточки программ из DirectionPage.tsx, чтобы тексты 100% совпадали с интерфейсом."""
    node_code = r"""
const fs = require('fs');
const esbuild = require('esbuild');
const src = fs.readFileSync('src/pages/DirectionPage.tsx', 'utf-8');
const match = src.match(/const OT_PROGRAMS:\s*readonly OtProgramSpec\[\]\s*=\s*(\[[\s\S]*?\n\]);/);
if (!match) {
  process.stdout.write('[]');
  process.exit(0);
}
const js = esbuild.transformSync('module.exports = ' + match[1], { loader: 'ts' }).code;
const mod = { exports: [] };
new Function('module', 'exports', js)(mod, mod.exports);
process.stdout.write(JSON.stringify(mod.exports));
"""
    proc = subprocess.run(
        ["node", "-e", node_code],
        cwd=str(REPO_ROOT),
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=False,
    )
    if proc.returncode != 0:
        return {}
    programs = json.loads(proc.stdout)
    clips: dict[str, str] = {}
    for prog in programs:
        clip_id = f"ot-program__{prog['id']}"
        clips[clip_id] = " ".join(
            [
                f"{prog['title']}.",
                f"Для чего нужна программа: {prog['purpose']}",
                f"Кто обязан проходить: {prog['whoMustTake']}",
                f"Важные требования и исключения: {prog['keyNote']}",
                f"Объём: {prog['hours']}. Периодичность: {prog['periodicity']}. Практическая часть: {prog['practice']}.",
            ]
        )
    return clips


def build_deep_dive_text(block: dict) -> str:
    parts = [block["title"]]
    parts.extend(block.get("paragraphs") or [])
    parts.extend(block.get("bullets") or [])
    tbl = block.get("comparisonTable")
    if tbl:
        parts.append(tbl["title"])
        cols = tbl.get("columns") or []
        for row in tbl.get("rows") or []:
            cells = [
                f"{cols[i]}: {cell}" if i < len(cols) and cols[i] else cell
                for i, cell in enumerate(row)
            ]
            parts.append(". ".join(cells))
        if tbl.get("footnote"):
            parts.append(tbl["footnote"])
    if block.get("legalNote"):
        parts.append(f"Правовая основа: {block['legalNote']}")
    return ". ".join(parts)


def collect_all_clips() -> dict[str, str]:
    clips: dict[str, str] = {}
    clips.update(STATIC_DIRECTION_CLIPS)
    clips.update(extract_ot_program_clips())

    for lesson in load_ts_lessons():
        lid = lesson["id"]
        goal = f"Учебная цель. {lesson['learningObjective']}"
        explain = " ".join(
            f"{b['heading']}. {' '.join(b['paragraphs'])}" for b in lesson.get("explanation", [])
        )
        demo_obj = lesson["demonstration"]
        demo = (
            f"{demo_obj['title']}. "
            + " ".join(f"Шаг {i + 1}. {step}" for i, step in enumerate(demo_obj["steps"]))
            + f" {demo_obj['visualCaption']}"
        )
        m = lesson["commonMistake"]
        mistake = (
            f"Типичная ошибка. Заблуждение: {m['myth']} Риск: {m['risk']} "
            f"Правильное действие: {m['correctAction']}"
        )
        c = lesson["practicalCase"]
        case = (
            f"Разбор производственной ситуации. Ситуация: {c['situation']} "
            f"Анализ: {c['analysis']} Вывод: {c['takeaway']}"
        )
        org = (
            f"Особенности вашей организации и рабочего места. {lesson['organizationScopeNote']}"
            if lesson.get("organizationScopeNote")
            else ""
        )
        summary = f"Краткая памятка. {' '.join(lesson.get('keyTakeaways', []))}"
        full = " ".join(
            p for p in [lesson["title"], goal, explain, demo, mistake, case, org, summary] if p
        )

        clips[f"{lid}__full"] = full
        clips[f"{lid}__goal"] = goal
        clips[f"{lid}__explain"] = explain
        clips[f"{lid}__demo"] = demo
        clips[f"{lid}__mistake"] = mistake
        clips[f"{lid}__case"] = case
        if org:
            clips[f"{lid}__org"] = org
        clips[f"{lid}__summary"] = summary

        for dd in lesson.get("deepDives") or []:
            clips[f"{lid}__dd__{dd['id']}"] = build_deep_dive_text(dd)

    return clips


def write_manifest(clip_ids: list[str]) -> None:
    sorted_ids = sorted(clip_ids)
    lines = [
        "/**",
        " * Список предсгенерированных студийных нейро-аудиофайлов из public/assets/voice/<clipId>.mp3.",
        " * Автоматически обновляется скриптом scripts/generate_voiceovers.py.",
        " */",
        "export const AVAILABLE_VOICE_CLIPS: ReadonlySet<string> = new Set<string>([",
    ]
    for cid in sorted_ids:
        lines.append(f"  '{cid}',")
    lines.append("]);")
    lines.append("")
    MANIFEST_PATH.write_text("\n".join(lines), encoding="utf-8")


async def synthesize_all(voice: str, rate: str, force: bool, only: str | None) -> None:
    VOICE_DIR.mkdir(parents=True, exist_ok=True)
    clips = collect_all_clips()

    items = [
        (cid, text)
        for cid, text in clips.items()
        if not only or only in cid
    ]
    print(f"Найдено аудиоклипов: {len(items)} (голос: {voice}, темп: {rate})")

    for idx, (clip_id, raw_text) in enumerate(items, start=1):
        out_path = VOICE_DIR / f"{clip_id}.mp3"
        if out_path.exists() and not force:
            print(f"[{idx}/{len(items)}] Пропуск (уже есть): {clip_id}.mp3")
            continue

        clean_text = normalize_text(raw_text)
        print(f"[{idx}/{len(items)}] Генерация: {clip_id}.mp3 ({len(clean_text)} симв.)")
        communicator = edge_tts.Communicate(clean_text, voice=voice, rate=rate)
        await communicator.save(str(out_path))

    existing_ids = [p.stem for p in VOICE_DIR.glob("*.mp3")]
    write_manifest(existing_ids)
    print(f"Готово! Обновлён {MANIFEST_PATH.relative_to(REPO_ROOT)} ({len(existing_ids)} клипов).")


def main() -> None:
    parser = argparse.ArgumentParser(description="Генерация нейро-озвучки для SAFETY UNIVERSE")
    parser.add_argument(
        "--voice",
        default="ru-RU-DmitryNeural",
        help="Голос Microsoft Neural TTS (например: ru-RU-DmitryNeural или ru-RU-SvetlanaNeural)",
    )
    parser.add_argument(
        "--rate",
        default="-2%",
        help="Скорость речи (например: -4%, +0%, +5%)",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Перезаписать уже существующие MP3-файлы",
    )
    parser.add_argument(
        "--only",
        default=None,
        help="Сгенерировать только клипы, содержащие указанную подстроку в clipId",
    )
    args = parser.parse_args()
    asyncio.run(synthesize_all(args.voice, args.rate, args.force, args.only))


if __name__ == "__main__":
    main()
