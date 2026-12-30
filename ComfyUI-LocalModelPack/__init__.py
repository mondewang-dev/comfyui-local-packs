"""Single-active diffusion model profiles; loading uses ComfyUI's UNETLoader."""
import json
import math

import comfy.samplers
import folder_paths
import nodes


def _resolve_model_name(name, available):
    if name in available:
        return name
    norm = name.replace("\\", "/")
    by_norm = {item.replace("\\", "/"): item for item in available}
    return by_norm.get(norm)


def selected_profile(config_json):
    try:
        config = json.loads(config_json)
    except (TypeError, ValueError) as exc:
        raise ValueError("Model Pack configuration is not valid JSON") from exc
    if not isinstance(config, dict) or config.get("version") != 1:
        raise ValueError("Unsupported Model Pack configuration")
    entries = config.get("entries")
    if not isinstance(entries, list) or not 1 <= len(entries) <= 128:
        raise ValueError("Model Pack requires 1 to 128 profiles")
    ids = [entry.get("id") if isinstance(entry, dict) else None for entry in entries]
    if any(not isinstance(id_, str) or not id_ for id_ in ids) or len(set(ids)) != len(ids):
        raise ValueError("Model Pack profile IDs must be unique non-empty strings")
    active = config.get("active_id")
    if active not in ids:
        raise ValueError("Select one active Model Pack profile")
    profile = dict(entries[ids.index(active)])
    profile.setdefault("weight_dtype", "default")
    if not isinstance(profile.get("model"), str) or not profile["model"]:
        raise ValueError("Select a diffusion model for the active profile")
    resolved_model = _resolve_model_name(profile["model"], folder_paths.get_filename_list("diffusion_models"))
    if resolved_model is None:
        raise ValueError(f"Diffusion model not found: {profile['model']}")
    profile["model"] = resolved_model
    for key, choices in (
        ("sampler", comfy.samplers.KSampler.SAMPLERS),
        ("scheduler", comfy.samplers.KSampler.SCHEDULERS),
        ("weight_dtype", nodes.UNETLoader.INPUT_TYPES()["required"]["weight_dtype"][0]),
    ):
        if profile.get(key) not in choices:
            raise ValueError(f"Invalid active profile {key}: {profile.get(key)}")
    steps = profile.get("steps")
    if isinstance(steps, bool) or not isinstance(steps, int) or not 1 <= steps <= 10000:
        raise ValueError("Steps must be an integer between 1 and 10000")
    for key, minimum, maximum in (("cfg", 0, 100),):
        value = profile.get(key)
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or not minimum <= value <= maximum:
            raise ValueError(f"{key} must be a finite number between {minimum} and {maximum}")
    for key in ("prompt",):
        if not isinstance(profile.get(key), str):
            raise ValueError(f"{key} must be text")
    return profile


class ModelPack:
    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"profiles_json": ("STRING", {
            "default": '{"version":1,"active_id":null,"entries":[]}', "multiline": True,
        })}}

    RETURN_TYPES = ("MODEL", comfy.samplers.KSampler.SAMPLERS,
                    comfy.samplers.KSampler.SCHEDULERS, "STRING", "INT", "FLOAT")
    RETURN_NAMES = ("model", "sampler_name", "scheduler", "prompt", "steps", "cfg")
    FUNCTION = "load_profile"
    CATEGORY = "Local/Model"
    DESCRIPTION = "Load only the active diffusion model and output its saved sampling parameters and prompts. CLIP and VAE remain external."

    @classmethod
    def VALIDATE_INPUTS(cls, profiles_json):
        try:
            selected_profile(profiles_json)
            return True
        except ValueError as exc:
            return str(exc)

    def load_profile(self, profiles_json):
        profile = selected_profile(profiles_json)
        model = nodes.UNETLoader().load_unet(profile["model"], profile["weight_dtype"])[0]
        return (model, profile["sampler"], profile["scheduler"], profile["prompt"],
                profile["steps"], float(profile["cfg"]))


NODE_CLASS_MAPPINGS = {"LocalModelPack": ModelPack}
NODE_DISPLAY_NAME_MAPPINGS = {"LocalModelPack": "Model Pack"}
WEB_DIRECTORY = "./web"
