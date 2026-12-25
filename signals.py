"""Opt-in short tasks. Pure summaries and one optional check-in per run of changes."""
from statistics import median


WINDOW = 28
MIN_QUIET = 10
_FIELDS = {"reaction_ms", "context", "speech_ms", "pause_ms"}


def _number(value, low, high, label):
    # The bounded comparison also rejects NaN and infinity. bool is not a time.
    if type(value) not in (int, float) or not low <= value <= high:
        raise ValueError(f"{label}应在 {low} 到 {high} 之间。")
    return value


def _context(item):
    if not isinstance(item, dict) or item.get("context") not in ("quiet", "noisy"):
        raise ValueError("请标明测试环境为 quiet 或 noisy。")
    return item["context"]


def summarize(payload: dict) -> dict:
    """speech_ms spans the entire task, including pauses. No audio is accepted."""
    context = _context(payload)
    if payload.keys() - _FIELDS:
        raise ValueError("只接受反应时间、语音总时长、停顿时长和环境。")
    taps = payload.get("reaction_ms")
    if not isinstance(taps, list) or len(taps) != 5:
        raise ValueError("请完成五次按键反应测试。")
    reaction = round(median(_number(v, 80, 10_000, "按键反应时间（毫秒）") for v in taps))
    duration, pauses = payload.get("speech_ms"), payload.get("pause_ms")
    if (duration is None) != (pauses is None):
        raise ValueError("语音总时长和停顿时长需一起提供，或同时留空。")
    ratio = None
    if duration is not None:
        _number(duration, 1_000, 120_000, "语音总时长（毫秒）")
        _number(pauses, 0, duration, "停顿时长（毫秒）")
        ratio = pauses / duration
    return {"reaction": reaction, "pause": ratio, "context": context}


def _validate(item):
    _context(item)
    _number(item.get("reaction"), 80, 10_000, "反应时中位数（毫秒）")
    if "pause" not in item:
        raise ValueError("缺少停顿比例，未测量时请填 null。")
    if item["pause"] is not None:
        _number(item["pause"], 0, 1, "停顿比例")


def _increase(value, samples, floor, relative=0):
    """One-sided engineering heuristic, never an estimate of clinical risk."""
    if len(samples) < MIN_QUIET:
        return False
    center = median(samples)
    mad = median(abs(v - center) for v in samples)
    margin = max(3 * 1.4826 * mad, floor, relative * center)
    return mad > 0 and value - center > margin


def _changes(current, quiet):
    changes = []
    if _increase(current["reaction"], [s["reaction"] for s in quiet], 100, .25):
        changes.append("按键用时比近期长")
    # A silent task cannot tell us how the person spoke.
    pause = current["pause"]
    if pause is not None and pause < 1:
        samples = [s["pause"] for s in quiet if s["pause"] is not None and s["pause"] < 1]
        if _increase(pause, samples, .15):
            changes.append("停顿占比高于近期水平")
    return changes


def compare(current: dict, history: list[dict]) -> dict:
    """History is chronological, device/task/person matched and excludes current.

    changed is a one-shot invitation. Its absence does not indicate wellbeing.
    """
    _validate(current)
    if not isinstance(history, list):
        raise ValueError("历史摘要应按时间顺序组成列表。")
    # Read at most two windows, so even a long noisy gap has bounded cost.
    recent = history[-2 * WINDOW:]
    for item in recent:
        _validate(item)
    quiet = [s for s in recent[-WINDOW:] if s["context"] == "quiet"]
    count = len(quiet)
    baseline = None
    changed = False
    if current["context"] != "quiet":
        message = "本次环境有干扰，仅记录，不做比较。"
    elif count < MIN_QUIET:
        message = f"本次之前有 {count} 次可用的安静环境记录，至少需要 {MIN_QUIET} 次才能比较。"
    else:
        baseline = median(s["reaction"] for s in quiet)
        shifts = _changes(current, quiet)
        message = "已记录本次任务。结果仅供个人回顾，不能判断健康状况。"
        if shifts:
            # Recreate the previous quiet session's decision without leaking
            # the current measurement into its baseline or counting noise.
            i = max(j for j, s in enumerate(recent) if s["context"] == "quiet")
            before = [s for s in recent[max(0, i - WINDOW):i] if s["context"] == "quiet"]
            if not _changes(recent[i], before):
                changed = True
                message = "这次" + "，".join(shifts) + "。你现在感觉怎么样？可以跳过。"
    return {"message": message, "changed": changed, "count": count, "baseline": baseline}
