#!/usr/bin/env python3
"""
Генератор студийной нейро-озвучки для SAFETY UNIVERSE (LIQUID-SAFETY-UI).
Поддерживает два движка:
  - silero (по умолчанию): локальная нейросеть Silero TTS v4 RU (стабильно работает в GitHub Actions без блокировок IP)
  - edge: Microsoft Edge Neural TTS (для запуска с домашнего ПК)

Автоматически обновляет src/audio/voiceManifest.ts.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import wave
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
VOICE_DIR = REPO_ROOT / "public" / "assets" / "voice"
MANIFEST_PATH = REPO_ROOT / "src" / "audio" / "voiceManifest.ts"
SILERO_MODEL_URL = "https://models.silero.ai/models/tts/ru/v4_ru.pt"
SILERO_MODEL_CACHE = Path(tempfile.gettempdir()) / "silero_v4_ru.pt"

MONTHS_GENITIVE = {
    1: "января",
    2: "февраля",
    3: "марта",
    4: "апреля",
    5: "мая",
    6: "июня",
    7: "июля",
    8: "августа",
    9: "сентября",
    10: "октября",
    11: "ноября",
    12: "декабря",
}

SPEECH_REPLACEMENTS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"SAFETY\s+UNIVERSE", re.IGNORECASE), "Сэйфти Юниверс"),
    (re.compile(r"ПП\s*РФ\s*№\s*"), "Постановление Правительства Российской Федерации номер "),
    (re.compile(r"ПП\s*№\s*"), "Постановление Правительства номер "),
    (re.compile(r"(?<!\w)ТК\s*РФ(?!\w)"), "Трудовой кодекс Российской Федерации"),
    (re.compile(r"(?<!\w)ГК\s*РФ(?!\w)"), "Гражданский кодекс Российской Федерации"),
    (re.compile(r"ФЗ\s*№\s*"), "Федеральный закон номер "),
    (re.compile(r"125-ФЗ"), "сто двадцать пятый Федеральный закон"),
    (re.compile(r"426-ФЗ"), "четыреста двадцать шестой Федеральный закон"),
    (re.compile(r"323-ФЗ"), "триста двадцать третий Федеральный закон"),
    (re.compile(r"116-ФЗ"), "сто шестнадцатый Федеральный закон"),
    (re.compile(r"197-ФЗ"), "сто девяносто седьмой Федеральный закон"),
    (re.compile(r"Н-1(?!\w)"), "эн один"),
    (re.compile(r"103\s*/\s*112"), "сто три или сто двенадцать"),
    (re.compile(r"Разделы\s+II[–—-]III", re.IGNORECASE), "разделы второй и третий"),
    (re.compile(r"раздел\s+III(?!\w)", re.IGNORECASE), "раздел третий"),
    (re.compile(r"раздел\s+II(?!\w)", re.IGNORECASE), "раздел второй"),
    (re.compile(r"раздел\s+IV(?!\w)", re.IGNORECASE), "раздел четвёртый"),
    (re.compile(r"раздел\s+V(?!\w)", re.IGNORECASE), "раздел пятый"),
    (re.compile(r"раздел\s+X(?!\w)", re.IGNORECASE), "раздел десятый"),
    (re.compile(r"(?<!\w)I\s+группы", re.IGNORECASE), "первой группы"),
    (re.compile(r"(?<!\w)1-й(?!\w)"), "первый"),
    (re.compile(r"(?<!\w)2-й(?!\w)"), "второй"),
    (re.compile(r"(?<!\w)3-й(?!\w)"), "третий"),
    (re.compile(r"(?<!\w)4-й(?!\w)"), "четвёртый"),
    (re.compile(r"3–4-й"), "третьей и четвёртой"),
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
        "подготовки по ПП РФ № 2464: объём не менее 8 часов, не менее 50% — очная практика "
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
        "ПП РФ № 2464 в редакции ПП РФ № 805 от 30.06.2026 практические занятия по применению "
        "СИЗ, отработке безопасных приёмов работ, оказанию первой помощи и стажировка на рабочем месте "
        "проводятся исключительно очно с использованием реальных средств защиты и оборудования. "
        "Конкретный перечень программ для вашей должности утверждается локальными актами работодателя."
    ),
}

LATIN_TO_CYR = str.maketrans(
    {
        "a": "а", "b": "б", "c": "к", "d": "д", "e": "е", "f": "ф", "g": "г",
        "h": "х", "i": "и", "j": "дж", "k": "к", "l": "л", "m": "м", "n": "н",
        "o": "о", "p": "п", "q": "к", "r": "р", "s": "с", "t": "т", "u": "у",
        "v": "в", "w": "в", "x": "кс", "y": "и", "z": "з",
    }
)


def num_ru(n: int) -> str:
    try:
        from num2words import num2words  # type: ignore

        return str(num2words(n, lang="ru"))
    except Exception:
        return str(n)


def percent_word(n: int) -> str:
    mod100 = abs(n) % 100
    mod10 = abs(n) % 10
    if 11 <= mod100 <= 14:
        return "процентов"
    if mod10 == 1:
        return "процент"
    if 2 <= mod10 <= 4:
        return "процента"
    return "процентов"


def normalize_base_text(raw: str) -> str:
    text = re.sub(r"\s+", " ", raw).strip()
    for pattern, repl in SPEECH_REPLACEMENTS:
        text = pattern.sub(repl, text)
    text = re.sub(r"\s+([,.;:!?])", r"\1", text)
    text = re.sub(r",\s*,+", ", ", text)
    return text.strip()


def normalize_for_silero(raw: str) -> str:
    """Silero TTS v4 RU требует кириллицу без цифр и латиницы — раскрываем все числа и даты словами."""
    text = normalize_base_text(raw)

    # Даты формата ДД.ММ.ГГГГ
    def repl_date(m: re.Match[str]) -> str:
        day, month, year = int(m.group(1)), int(m.group(2)), int(m.group(3))
        month_name = MONTHS_GENITIVE.get(month, num_ru(month))
        return f"{num_ru(day)} {month_name} {num_ru(year)} года"

    text = re.sub(r"\b(\d{2})\.(\d{2})\.(\d{4})\b", repl_date, text)

    # Приказы с буквой «н» (766н, 632н, 220н)
    text = re.sub(r"\b(\d+)н\b", lambda m: f"{num_ru(int(m.group(1)))} эн", text)

    # Проценты (+4%, 25%, 50%, 100%)
    def repl_percent(m: re.Match[str]) -> str:
        sign = "плюс " if m.group(1) == "+" else ""
        val = int(m.group(2))
        return f"{sign}{num_ru(val)} {percent_word(val)}"

    text = re.sub(r"(\+)?(\d+)\s*%", repl_percent, text)

    # Плюс после числа (3.1+)
    text = re.sub(r"(\d+\.\d+)\+", r"\1 и выше", text)

    # Десятичные и подклассы (3.1, 216.1, 214.1)
    text = re.sub(
        r"\b(\d+)\.(\d+)\b",
        lambda m: f"{num_ru(int(m.group(1)))} точка {num_ru(int(m.group(2)))}",
        text,
    )

    # Диапазоны чисел (214–216, 86–90, 1–2)
    text = re.sub(
        r"\b(\d+)\s*[–—-]\s*(\d+)\b",
        lambda m: f"{num_ru(int(m.group(1)))} тире {num_ru(int(m.group(2)))}",
        text,
    )

    # Знаки сравнения
    text = text.replace(">", " более ").replace("<", " менее ").replace("+", " плюс ")

    # Все оставшиеся целые числа
    text = re.sub(r"\b\d+\b", lambda m: num_ru(int(m.group(0))), text)

    # Оставшиеся латинские слова -> кириллица
    text = re.sub(r"[A-Za-z]+", lambda m: m.group(0).lower().translate(LATIN_TO_CYR), text)

    # Оставляем только кириллицу, пробелы и базовую пунктуацию
    text = text.replace("«", "").replace("»", "").replace('"', "").replace("(", ", ").replace(")", ", ")
    text = text.replace("—", ", ").replace("–", ", ")
    text = re.sub(r"[^А-Яа-яЁё\s.,!?;:\-]", " ", text)
    text = re.sub(r"\s+([,.;:!?])", r"\1", text)
    text = re.sub(r"([,.;:!?])\s*([,.;:!?])+", r"\1 ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def split_chunks(text: str, max_len: int = 720) -> list[str]:
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", text) if s.strip()]
    chunks: list[str] = []
    buf = ""

    def flush() -> None:
        nonlocal buf
        cleaned = buf.strip()
        if cleaned and re.search(r"[А-Яа-яЁё]", cleaned):
            chunks.append(cleaned)
        buf = ""

    for sent in sentences:
        if len(sent) > max_len:
            flush()
            for clause in re.split(r"(?<=[,;:])\s+", sent):
                clause = clause.strip()
                if not clause:
                    continue
                if len(buf) + len(clause) + 1 <= max_len:
                    buf = f"{buf} {clause}".strip()
                else:
                    flush()
                    if len(clause) > max_len:
                        words = clause.split()
                        for w in words:
                            if len(buf) + len(w) + 1 <= max_len:
                                buf = f"{buf} {w}".strip()
                            else:
                                flush()
                                buf = w
                    else:
                        buf = clause
            flush()
        elif len(buf) + len(sent) + 1 <= max_len:
            buf = f"{buf} {sent}".strip()
        else:
            flush()
            buf = sent
    flush()
    return chunks


def load_ts_lessons() -> list[dict]:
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


def ensure_silero_model() -> Path:
    if not SILERO_MODEL_CACHE.exists() or SILERO_MODEL_CACHE.stat().st_size < 10_000_000:
        print(f"Скачивание модели Silero TTS v4 RU ({SILERO_MODEL_URL})...", flush=True)
        urllib.request.urlretrieve(SILERO_MODEL_URL, SILERO_MODEL_CACHE)
    return SILERO_MODEL_CACHE


def synthesize_with_silero(items: list[tuple[str, str]], speaker: str, force: bool) -> None:
    import torch  # type: ignore

    ffmpeg_bin = shutil.which("ffmpeg")
    if not ffmpeg_bin:
        raise RuntimeError("Не найден ffmpeg в PATH. Установите ffmpeg для кодирования MP3.")

    torch.set_num_threads(4)
    model_path = ensure_silero_model()
    importer = torch.package.PackageImporter(str(model_path))
    model = importer.load_pickle("tts_models", "model")
    model.to(torch.device("cpu"))

    sample_rate = 48000
    pause_tensor = torch.zeros(int(sample_rate * 0.24), dtype=torch.float32)

    print(f"Движок: Silero TTS v4 RU | Голос: {speaker} | Клипов: {len(items)}", flush=True)

    with tempfile.TemporaryDirectory() as tmp_dir:
        tmp_wav = Path(tmp_dir) / "clip.wav"

        for idx, (clip_id, raw_text) in enumerate(items, start=1):
            out_path = VOICE_DIR / f"{clip_id}.mp3"
            if out_path.exists() and not force:
                print(f"[{idx}/{len(items)}] Пропуск (уже есть): {clip_id}.mp3", flush=True)
                continue

            prepared = normalize_for_silero(raw_text)
            chunks = split_chunks(prepared, max_len=720)
            print(
                f"[{idx}/{len(items)}] Генерация: {clip_id}.mp3 ({len(prepared)} симв., {len(chunks)} фрагм.)",
                flush=True,
            )

            parts: list[torch.Tensor] = []
            with torch.no_grad():
                for chunk in chunks:
                    try:
                        wav_tensor = model.apply_tts(
                            text=chunk,
                            speaker=speaker,
                            sample_rate=sample_rate,
                            put_accent=True,
                            put_yo=True,
                        )
                    except Exception:
                        fallback_chunk = re.sub(r"[^А-Яа-яЁё\s.,!?]", " ", chunk)
                        fallback_chunk = re.sub(r"\s+", " ", fallback_chunk).strip()
                        if not fallback_chunk:
                            continue
                        wav_tensor = model.apply_tts(
                            text=fallback_chunk,
                            speaker=speaker,
                            sample_rate=sample_rate,
                            put_accent=True,
                            put_yo=True,
                        )
                    parts.append(wav_tensor.to(torch.float32))
                    parts.append(pause_tensor)

            if not parts:
                continue

            full_wave = torch.cat(parts[:-1], dim=0)
            peak = float(full_wave.abs().max().item())
            if peak > 0.001:
                full_wave = (full_wave / peak) * 0.92
            pcm_bytes = (full_wave.clamp(-1.0, 1.0) * 32767.0).to(torch.int16).cpu().numpy().tobytes()

            with wave.open(str(tmp_wav), "wb") as wf:
                wf.setnchannels(1)
                wf.setsampwidth(2)
                wf.setframerate(sample_rate)
                wf.writeframes(pcm_bytes)

            subprocess.run(
                [
                    ffmpeg_bin,
                    "-y",
                    "-loglevel",
                    "error",
                    "-i",
                    str(tmp_wav),
                    "-ac",
                    "1",
                    "-ar",
                    "24000",
                    "-codec:a",
                    "libmp3lame",
                    "-b:a",
                    "48k",
                    str(out_path),
                ],
                check=True,
            )


async def synthesize_with_edge(
    items: list[tuple[str, str]], voice: str, rate: str, force: bool
) -> None:
    import edge_tts  # type: ignore

    print(f"Движок: Edge Neural TTS | Голос: {voice} | Темп: {rate} | Клипов: {len(items)}", flush=True)
    for idx, (clip_id, raw_text) in enumerate(items, start=1):
        out_path = VOICE_DIR / f"{clip_id}.mp3"
        if out_path.exists() and not force:
            print(f"[{idx}/{len(items)}] Пропуск (уже есть): {clip_id}.mp3", flush=True)
            continue

        clean_text = normalize_base_text(raw_text)
        print(f"[{idx}/{len(items)}] Генерация: {clip_id}.mp3 ({len(clean_text)} симв.)", flush=True)
        communicator = edge_tts.Communicate(clean_text, voice=voice, rate=rate)
        await communicator.save(str(out_path))


def main() -> None:
    parser = argparse.ArgumentParser(description="Генерация нейро-озвучки для SAFETY UNIVERSE")
    parser.add_argument(
        "--engine",
        choices=["silero", "edge"],
        default="silero",
        help="Движок синтеза: silero (локальный, для GitHub Actions) или edge (домашний ПК)",
    )
    parser.add_argument(
        "--voice",
        default="eugene",
        help="Голос: для silero — eugene, aidar, xenia, baya; для edge — ru-RU-DmitryNeural, ru-RU-SvetlanaNeural",
    )
    parser.add_argument(
        "--rate",
        default="-2%",
        help="Скорость речи (используется в режиме edge)",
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

    VOICE_DIR.mkdir(parents=True, exist_ok=True)
    clips = collect_all_clips()
    items = [(cid, text) for cid, text in clips.items() if not args.only or args.only in cid]

    if args.engine == "silero":
        synthesize_with_silero(items, args.voice, args.force)
    else:
        asyncio.run(synthesize_with_edge(items, args.voice, args.rate, args.force))

    existing_ids = [p.stem for p in VOICE_DIR.glob("*.mp3")]
    write_manifest(existing_ids)
    print(
        f"Готово! Обновлён {MANIFEST_PATH.relative_to(REPO_ROOT)} ({len(existing_ids)} клипов).",
        flush=True,
    )


if __name__ == "__main__":
    main()
