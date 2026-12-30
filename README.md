# ComfyUI Local Packs

Two lightweight, zero-dependency ComfyUI custom node packs for managing **ordered LoRA stacks** and **single-active diffusion model profiles** inside clean interactive node UIs.

Both packs rely strictly on ComfyUI's built-in loaders (`LoraLoader` and `UNETLoader`) and store all configuration in serialized node JSON, keeping workflows portable with no external Python packages required.

---

## Included Packs

### 1. `ComfyUI-LocalLoraPack`

Manage an ordered list of LoRAs with per-entry toggles, strength sliders, associated prompt snippets, and notes inside a single node.

- **Nodes:**
  - `LoRA Pack` (`LocalLoraPack`) — Applies enabled positive-strength LoRAs to both `MODEL` and `CLIP` in list order, and outputs combined `prompt` text (`\n`-joined).
  - `LoRA Pack (Model Only)` (`LocalLoraPackModelOnly`) — Applies enabled positive-strength LoRAs to `MODEL` only and outputs combined `prompt` text.
- **Category:** `Local/LoRA`
- **Features:**
  - Searchable LoRA selector dropdown populated from `/object_info/LoraLoader`
  - Enable/disable toggle per LoRA plus **Enable All / Disable All** button
  - Strength slider (`-2` to `2+`) paired with exact numeric input (`strength <= 0` skips loading)
  - Per-LoRA prompt box concatenated in list order on the `prompt` output
  - Per-entry notes modal (`ⓘ` button)
  - Missing-file validation and visual highlighting in both UI and `VALIDATE_INPUTS`

---

### 2. `ComfyUI-LocalModelPack`

Store up to 128 diffusion model presets in one node and load **only the currently active profile**, outputting the model together with its matching sampling parameters and prompt.

- **Node:** `Model Pack` (`LocalModelPack`)
- **Category:** `Local/Model`
- **Outputs:** `model` (`MODEL`), `sampler_name`, `scheduler`, `prompt` (`STRING`), `steps` (`INT`), `cfg` (`FLOAT`)
- **Features:**
  - Up to 128 saved profiles, with one active profile loaded via ComfyUI's standard `UNETLoader` (CLIP and VAE remain external)
  - Per-profile `model`, `sampler`, `scheduler`, `steps` (`1–10000`), `cfg` (`0–100`), `prompt`, and editable notes (`ⓘ` button)
  - Missing-model detection against `models/diffusion_models` in both UI and `VALIDATE_INPUTS`
  - Pure frontend + standard ComfyUI APIs (`/object_info/UNETLoader`, `/object_info/KSampler`)

---

## Installation

Clone this repository and copy either or both folders into your `ComfyUI/custom_nodes/` directory:

```bash
git clone https://github.com/mondewang-dev/comfyui-local-packs.git
cp -r comfyui-local-packs/ComfyUI-LocalLoraPack /path/to/ComfyUI/custom_nodes/
cp -r comfyui-local-packs/ComfyUI-LocalModelPack /path/to/ComfyUI/custom_nodes/
```

Restart ComfyUI afterwards. No extra `pip install` steps are needed.

---

## License

[MIT](LICENSE)
