"""Project filament sync shared by U1 Control and Kobra Control: the printer's loaded slots into the project's
filament list, without OrcaSlicer's printer-agent mode.

Standard library and filmatch only, no `orca` import: `apply` takes the `orca` module as an argument, so tests pass a
fake. It ships in @orca-plugins/ui-foundation as python/projectsync.py next to filmatch.py; each plugin's build copies
both into its own package. Edit it here, release a tag, then bump the plugins.

What the host offers decides what is synced (feature-detected on every call):
- preset per slot: always, through orca.host.preset.filament.begin_update(slot, name).commit() (OrcaSlicer 2.5).
- colour: orca.host.tools "filament_set_colour" (OrcaSlicer with plugin tools, needs the tools permission), else
  orca.host.preset.filament.set_slot_color (OrcaSlicer#17114), else filament_colour inside the preset transaction
  (OrcaSlicer#17780, and OrcaSlicer before 2.5); none of them -> one "set them by hand" note.
- slot count: orca.host.tools "filament_add", else one "add N slots" note. Extra project slots are never deleted.
A slot that fails never stops the others. Problems are [code, value] pairs; `text` words them in the page's language.
"""

import filmatch

# --- Planning (pure) -----------------------------------------------------------------------------


def generic_preset(material, available=None):
    """'Generic <family>' for a material, or one of `available` that is that preset ('Generic PLA @System'), or None."""
    family = filmatch.generic_family(material)
    if not family:
        return None
    name = "Generic " + family
    if available is None or name in available:
        return name
    return next((n for n in available if n.startswith(name + " @")), None)


def plan(printer, project, available=None, keep_positions=False):
    """What syncing the printer's slots into the project changes.

    printer: the printer's slots in its order, each {"type", "colour", "preset" (matched name or ""), "loaded"}.
    project: the project's filaments now, slot 1 first, each {"preset", "colour"}.
    available: preset names the slot selector offers, or None to take the matched names as they are.
    keep_positions: a printer that prints by tool number (U1): empty slot n leaves project slot n alone. Otherwise
      empty slots are skipped and project slot i is the i-th loaded slot (Kobra, matching its no-mapping print).
    Returns {"steps": [{"slot", "type", "preset", "colour", "current"}], "count": project slots, "add": slots to add}.
    In a step, preset and colour are None when there is nothing to change; a preset the selector doesn't offer, or
    none at all, falls back to Generic <type>, else the slot keeps its preset."""
    steps = []
    for index, slot in enumerate(printer):
        if not slot.get("loaded", True):
            continue
        number = index + 1 if keep_positions else len(steps) + 1
        now = project[number - 1] if number <= len(project) else {}
        wanted = slot.get("preset") or ""
        if not wanted or (available is not None and wanted not in available):
            wanted = generic_preset(slot.get("type"), available)
        colour = filmatch.norm_colour(slot.get("colour"))
        steps.append({
            "slot": number, "type": slot.get("type") or "", "current": now.get("preset") or "",
            "preset": wanted if wanted and wanted != now.get("preset") else None,
            "colour": colour if colour and colour != filmatch.norm_colour(now.get("colour")) else None,
        })
    needed = max((s["slot"] for s in steps), default=0)
    return {"steps": steps, "count": len(project), "add": max(0, needed - len(project))}


# --- Applying (host calls) -----------------------------------------------------------------------


def _colour_route(host):
    """A function (slot, '#RRGGBB') that sets a slot's colour on this host, or None (try the transaction)."""
    tools = getattr(host, "tools", None)
    if tools is not None and hasattr(tools, "call"):
        return lambda n, c: tools.call("filament_set_colour", {"filament_slot": n, "colour": c})
    api = getattr(getattr(getattr(host, "preset", None), "filament", None), "set_slot_color", None)
    return (lambda n, c: api(n, [c])) if api else None


def _set_preset(host, slot, name, colour):
    tx = host.preset.filament.begin_update(slot, name)
    if colour:
        tx.set("filament_colour", colour)
    tx.commit()


def _add_slots(host, wanted, log):
    """Slots added through orca.host.tools (0 without it, or when OrcaSlicer refuses)."""
    tools = getattr(host, "tools", None)
    added = 0
    if tools is not None and hasattr(tools, "call"):
        try:
            for _ in range(wanted):
                tools.call("filament_add")
                added += 1
        except Exception as e:
            log("projectsync: filament_add refused: %s" % e)
    return added


def apply(planned, orca, log=print):
    """Apply a plan through `orca` (the module, or a fake with .host). Call it on a plugin worker thread, never the UI
    thread. Returns (done, problems): done = [[slot, preset name]] of the slots changed, problems = [code, value] pairs
    for `text`. Raw host errors go to `log` only."""
    host = orca.host
    done, problems = [], []
    added = _add_slots(host, planned["add"], log)
    if added < planned["add"]:
        problems.append(["add_slots", planned["add"] - added])
    count = planned["count"] + added
    route, tx_colour, missed = _colour_route(host), True, False
    for step in (s for s in planned["steps"] if s["slot"] <= count):
        n, preset, colour = step["slot"], step["preset"], step["colour"]
        name = preset or step["current"]
        try:
            if route is None and colour and tx_colour and name:
                try:
                    _set_preset(host, n, name, colour)
                except Exception as e:
                    if "filament_colour" not in str(e):
                        raise
                    log("projectsync: filament_colour refused in a transaction: %s" % e)
                    tx_colour, colour = False, None
                    if preset:
                        _set_preset(host, n, preset, None)
            else:
                if preset:
                    _set_preset(host, n, preset, None)
                if colour and route is not None:
                    try:
                        route(n, colour)
                    except Exception as e:
                        log("projectsync: colour of filament %d refused: %s" % (n, e))
                        route, colour = None, None
                        tx_colour = False   # a host with a colour route refuses filament_colour in transactions
                elif colour:
                    colour = None
            missed = missed or bool(step["colour"] and not colour)
            if preset or colour:
                done.append([n, name or step["type"]])
        except Exception as e:
            log("projectsync: filament %d (%r): %s" % (n, preset, e))
            problems.append(["slot_failed", n])
    if missed:
        problems.append(["colour_by_hand", None])
    return done, problems


# --- Text ----------------------------------------------------------------------------------------

LANGUAGES = {"en": "en", "pt": "pt-BR", "es": "es", "de": "de", "zh": "zh-CN", "pl": "pl", "cs": "cs"}

TEXT = {
    "en": {
        "done": "Project filaments set: {list}.",
        "same": "Project filaments already match the printer.",
        "add_slots": "Add {value} filament slot(s) with + above the filament list, then sync again.",
        "colour_by_hand": "This OrcaSlicer doesn't let plugins set filament colours; set them by hand.",
        "slot_failed": "Filament {value} wasn't changed.",
    },
    "pt-BR": {
        "done": "Filamentos do projeto definidos: {list}.",
        "same": "Os filamentos do projeto já correspondem à impressora.",
        "add_slots": "Adicione {value} slot(s) de filamento com + acima da lista de filamentos e sincronize de novo.",
        "colour_by_hand": "Este OrcaSlicer não deixa plugins definirem cores de filamento; defina-as à mão.",
        "slot_failed": "O filamento {value} não foi alterado.",
    },
    "es": {
        "done": "Filamentos del proyecto definidos: {list}.",
        "same": "Los filamentos del proyecto ya coinciden con la impresora.",
        "add_slots": "Añade {value} ranura(s) de filamento con + sobre la lista de filamentos y sincroniza de nuevo.",
        "colour_by_hand": "Este OrcaSlicer no deja que los plugins cambien los colores de filamento; cámbialos a mano.",
        "slot_failed": "El filamento {value} no se cambió.",
    },
    "de": {
        "done": "Projektfilamente gesetzt: {list}.",
        "same": "Die Projektfilamente passen schon zum Drucker.",
        "add_slots": "Füge mit + über der Filamentliste {value} Filamentplatz/-plätze hinzu und synchronisiere erneut.",
        "colour_by_hand": "Dieses OrcaSlicer lässt Plugins keine Filamentfarben setzen; setze sie von Hand.",
        "slot_failed": "Filament {value} wurde nicht geändert.",
    },
    "zh-CN": {
        "done": "已设置项目耗材：{list}。",
        "same": "项目耗材已与打印机一致。",
        "add_slots": "请用耗材列表上方的 + 添加 {value} 个耗材槽，然后再次同步。",
        "colour_by_hand": "此版本的 OrcaSlicer 不允许插件设置耗材颜色，请手动设置。",
        "slot_failed": "耗材 {value} 未更改。",
    },
    "pl": {
        "done": "Ustawiono filamenty projektu: {list}.",
        "same": "Filamenty projektu już pasują do drukarki.",
        "add_slots": "Dodaj {value} miejsc(a) na filament przyciskiem + nad listą filamentów i zsynchronizuj ponownie.",
        "colour_by_hand": "Ten OrcaSlicer nie pozwala wtyczkom ustawiać kolorów filamentu; ustaw je ręcznie.",
        "slot_failed": "Filament {value} nie został zmieniony.",
    },
    "cs": {
        "done": "Filamenty projektu nastaveny: {list}.",
        "same": "Filamenty projektu už odpovídají tiskárně.",
        "add_slots": "Přidejte {value} pozic(e) filamentu tlačítkem + nad seznamem filamentů a synchronizujte znovu.",
        "colour_by_hand": "Tento OrcaSlicer nedovoluje pluginům nastavit barvy filamentu; nastavte je ručně.",
        "slot_failed": "Filament {value} nebyl změněn.",
    },
}


def language(tag):
    """The family language a tag names ('pt_BR' -> 'pt-BR', 'de-AT' -> 'de'), else 'en'."""
    return LANGUAGES.get(str(tag or "").strip().lower().replace("_", "-").split("-")[0], "en")


def problem_text(problem, lang="en"):
    """One [code, value] problem in the language `lang` (a loose tag)."""
    code, value = problem
    return TEXT[language(lang)][code].format(value=value)


def text(done, problems, lang="en"):
    """One line for a notification or the tab: what was set, then each problem once."""
    words = TEXT[language(lang)]
    first = words["done"].format(list=", ".join("%d: %s" % (n, name) for n, name in done)) if done else words["same"]
    seen = []
    for p in problems:
        if p not in seen:
            seen.append(p)
    return " ".join([first] + [problem_text(p, lang) for p in seen])
