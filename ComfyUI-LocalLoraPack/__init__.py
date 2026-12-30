"""Ordered LoRA packs using ComfyUI's standard loader."""
import json
import math


def selected_entries(entries_json):
    try:
        entries = json.loads(entries_json)
    except (TypeError, ValueError) as error:
        raise ValueError("LoRA pack configuration is not valid JSON") from error
    if not isinstance(entries, list):
        raise ValueError("LoRA pack must contain an array of entries")
    active = []
    for index, entry in enumerate(entries, 1):
        if not isinstance(entry, dict) or not isinstance(entry.get("enabled", True), bool):
            raise ValueError(f"LoRA entry {index} has an invalid enabled state")
        if not entry.get("enabled", True):
            continue
        strength = entry.get("strength", 1.0)
        if isinstance(strength, bool) or not isinstance(strength, (int, float)) or not math.isfinite(strength):
            raise ValueError(f"LoRA entry {index} strength must be a finite number")
        if strength <= 0:
            continue
        name = entry.get("name", "")
        if not name:
            continue
        if not isinstance(name, str):
            raise ValueError(f"LoRA entry {index} has an invalid filename")
        prompt = entry.get("prompt", "")
        if not isinstance(prompt, str):
            raise ValueError(f"LoRA entry {index} prompt must be text")
        active.append((name, float(strength), prompt.strip()))
    return active


def active_entries(entries_json):
    return [(name, strength) for name, strength, _ in selected_entries(entries_json)]


def pack_prompt(entries_json):
    return "\n".join(prompt for _, _, prompt in selected_entries(entries_json) if prompt)


def _resolve_lora_name(name, available):
    if name in available:
        return name
    norm = name.replace("\\", "/")
    by_norm = {item.replace("\\", "/"): item for item in available}
    return by_norm.get(norm)


def validate_entries(entries_json):
    entries = active_entries(entries_json)
    if not entries:
        return []
    import folder_paths
    available = folder_paths.get_filename_list("loras")
    resolved = []
    for name, strength in entries:
        matched = _resolve_lora_name(name, available)
        if matched is None:
            raise ValueError(f"Enabled LoRA not found in the model list: {name}")
        resolved.append((matched, strength))
    return resolved


class LoraPack:
    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"model": ("MODEL",), "clip": ("CLIP",),
                             "entries_json": ("STRING", {"default": "[]", "multiline": True})}}

    RETURN_TYPES = ("MODEL", "CLIP", "STRING")
    RETURN_NAMES = ("MODEL", "CLIP", "prompt")
    FUNCTION = "load_pack"
    CATEGORY = "Local/LoRA"
    DESCRIPTION = "Apply enabled positive-strength LoRAs in list order. One strength applies to both MODEL and CLIP."

    @classmethod
    def VALIDATE_INPUTS(cls, entries_json):
        try:
            validate_entries(entries_json)
            return True
        except ValueError as error:
            return str(error)

    def __init__(self):
        self._loader = None

    def apply(self, model, clip, entries_json, model_only=False):
        entries = validate_entries(entries_json)
        if not entries:
            self._loader = None
            return model, clip
        import nodes
        if self._loader is None:
            self._loader = nodes.LoraLoader()
        for name, strength in entries:
            model, clip = self._loader.load_lora(model, clip, name, strength,
                                                 0.0 if model_only else strength)
        return model, clip

    def load_pack(self, model, clip, entries_json):
        prompt = pack_prompt(entries_json)
        return (*self.apply(model, clip, entries_json), prompt)


class LoraPackModelOnly(LoraPack):
    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"model": ("MODEL",),
                             "entries_json": ("STRING", {"default": "[]", "multiline": True})}}

    RETURN_TYPES = ("MODEL", "STRING")
    RETURN_NAMES = ("MODEL", "prompt")
    FUNCTION = "load_pack_model_only"
    DESCRIPTION = "Apply enabled positive-strength LoRAs to MODEL only, in list order."

    def load_pack_model_only(self, model, entries_json):
        prompt = pack_prompt(entries_json)
        return (self.apply(model, None, entries_json, model_only=True)[0], prompt)


NODE_CLASS_MAPPINGS = {"LocalLoraPack": LoraPack, "LocalLoraPackModelOnly": LoraPackModelOnly}
NODE_DISPLAY_NAME_MAPPINGS = {"LocalLoraPack": "LoRA Pack", "LocalLoraPackModelOnly": "LoRA Pack (Model Only)"}
WEB_DIRECTORY = "./web"
