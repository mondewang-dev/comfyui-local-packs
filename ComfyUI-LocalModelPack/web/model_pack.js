import { app } from "../../../scripts/app.js";
import { api } from "../../../scripts/api.js";
import { infoButton, closeInfoEditor } from "./pack_info.js";

const labels = {
    add: "Add profile", remove: "Remove profile", refresh: "Refresh model list",
    model: "Model", search: "Search models", alias: "Profile name", dtype: "Weight dtype",
    sampler: "Sampler", scheduler: "Scheduler", steps: "Steps",
    prompt: "Positive prompt",
};

function el(tag, text) {
    const result = document.createElement(tag);
    if (text !== undefined) result.textContent = text;
    return result;
}

function profileId() {
    return crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4)), value => value.toString(16).padStart(8, "0")).join("");
}

export function mountPack(node) {
    const config = node.widgets.find((widget) => widget.name === "profiles_json");
    if (!config) return;
    let state = { version: 1, active_id: null, entries: [] };
    let catalog = { models: [], samplers: [], schedulers: [], dtypes: ["default"] };
    let catalogLoaded = false;
    let disposed = false, requestId = 0;
    let editingId = null;
    const normPath = (value) => String(value || "").replace(/\\/g, "/");
    const hasModel = (name) => !catalogLoaded || (Boolean(name) && catalog.models.some((m) => normPath(m) === normPath(name)));
    const root = el("div"); root.className = "local-model-pack";
    const style = el("style", `
      .local-model-pack {font:13px sans-serif;letter-spacing:0;color:#ddd;width:100%;height:100%;min-width:0;box-sizing:border-box;padding:10px;overflow:auto;background:#242424}
      .local-model-pack * {box-sizing:border-box;min-width:0;letter-spacing:0}
      .local-model-pack .mp-toolbar,.local-model-pack .mp-row {display:flex;align-items:center;gap:8px}
      .local-model-pack .mp-toolbar {margin-bottom:8px}
      .local-model-pack .mp-count {flex:1}
      .local-model-pack button {width:30px;height:28px;flex:0 0 30px;border:1px solid #666;border-radius:4px;background:#333;color:#eee;cursor:pointer}
      .local-model-pack button:disabled {opacity:.4;cursor:default}
      .local-model-pack input:not([type=checkbox]),.local-model-pack select,.local-model-pack textarea {width:100%;border:1px solid #666;border-radius:4px;background:#1f1f1f;color:#eee;padding:5px;font:13px sans-serif}
      .local-model-pack input:not([type=checkbox]),.local-model-pack select {height:30px}
      .local-model-pack input[type=checkbox] {accent-color:#47c6a0;flex-shrink:0}
      .local-model-pack :focus-visible {outline:2px solid #47c6a0;outline-offset:1px}
      .local-model-pack .mp-list {max-height:150px;overflow:auto;border-bottom:1px solid #555;margin-bottom:10px}
      .local-model-pack .mp-row {height:38px;padding:4px;border-left:3px solid transparent}
      .local-model-pack .mp-row.active {border-left-color:#47c6a0;background:#303d38}
      .local-model-pack .mp-row.missing {border-left-color:#f28b82;background:#3b2424}
      .local-model-pack .mp-row.missing .mp-edit {color:#ffaba5;border-color:#a54844}
      .local-model-pack .mp-badge-missing {flex:0 0 auto;font-size:11px;padding:1px 6px;border-radius:3px;background:#5c2323;color:#ffaba5;border:1px solid #f28b82;white-space:nowrap}
      .local-model-pack .mp-missing-hint {color:#ffaba5;font-size:12px;margin-top:4px;overflow-wrap:anywhere}
      .local-model-pack .mp-row .mp-edit {flex:1;width:auto;text-align:left;overflow:hidden;padding:4px 6px}
      .local-model-pack .mp-row.editing .mp-edit {border-color:#aaa}
      .local-model-pack .mp-name {overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .local-model-pack .mp-grid {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
      .local-model-pack .mp-field {display:flex;flex-direction:column;gap:5px}
      .local-model-pack .mp-wide {grid-column:1 / -1}
      .local-model-pack textarea {resize:vertical;min-height:85px;height:110px;overflow:auto;line-height:1.5}
      .local-model-pack .mp-error {color:#ffbc84;overflow-wrap:anywhere;margin:6px 0}
    `);
    const toolbar = el("div"); toolbar.className = "mp-toolbar";
    const count = el("span"); count.className = "mp-count";
    const list = el("div"); list.className = "mp-list";
    const editor = el("div"); editor.className = "mp-grid";
    const status = el("div"); status.className = "mp-error"; status.setAttribute("role", "status");
    function button(symbol, title, action) {
        const result = el("button", symbol); result.type = "button";
        result.title = title; result.setAttribute("aria-label", title); result.onclick = action;
        return result;
    }
    const add = button("+", labels.add, () => {
        if (state.entries.length >= 128) return;
        const profile = { id: profileId(), model: "", sampler: "euler", scheduler: "simple", steps: 20, cfg: 1, prompt: "" };
        state.entries.push(profile);
        if (!state.active_id) state.active_id = profile.id;
        editingId = profile.id; commit(); render();
    });
    const refresh = button("\u21bb", labels.refresh, refreshCatalog);
    toolbar.append(count, add, refresh); root.append(style, toolbar, status, list, editor);
    for (const event of ["pointerdown", "keydown", "wheel"]) root.addEventListener(event, (e) => e.stopPropagation());

    function hideConfig() {
        config.type = "hidden";
        config.options = { ...config.options, hidden: true };
        config.hidden = true;
        config.computeSize = () => [0, -4];
        for (const element of [config.element, config.inputEl]) {
            if (element) { element.hidden = true; element.style.display = "none"; }
        }
    }
    function commit() {
        config.value = JSON.stringify(state);
        // Nodes 2.0 can construct widgets before attaching the node to a graph.
        node.graph?.change?.();
        node.setDirtyCanvas?.(true, true);
    }
    function renderList() {
        closeInfoEditor(root);
        list.replaceChildren();
        let missingCount = 0;
        add.disabled = state.entries.length >= 128;
        for (const [index, entry] of state.entries.entries()) {
            const isMissing = catalogLoaded && (!entry.model || !hasModel(entry.model));
            if (isMissing) missingCount++;
            const row = el("div"); row.className = `mp-row${entry.id === state.active_id ? " active" : ""}${entry.id === editingId ? " editing" : ""}${isMissing ? " missing" : ""}`;
            const toggle = el("input"); toggle.type = "checkbox";
            toggle.checked = entry.id === state.active_id;
            toggle.setAttribute("aria-label", `Activate profile ${index + 1}`);
            toggle.title = toggle.checked && state.entries.length === 1 ? "Keep at least one active profile" : "Activate / deactivate profile";
            toggle.onchange = () => {
                if (toggle.checked) state.active_id = entry.id;
                else state.active_id = state.entries.find(item => item.id !== entry.id)?.id ?? entry.id;
                commit(); render();
            };
            const edit = button(entry.model || `${labels.model} ${index + 1}`, `Edit profile ${index + 1}`, () => { editingId = entry.id; render(); });
            edit.className = "mp-edit mp-name"; edit.title = isMissing ? `File missing: ${entry.model || "None selected"}` : (entry.model || labels.model);
            row.append(edit);
            if (isMissing) {
                const badge = el("span", entry.model ? "Missing" : "Unset");
                badge.className = "mp-badge-missing";
                badge.title = entry.model ? `Not found in models/diffusion_models: ${entry.model}` : "No model selected";
                row.append(badge);
            }
            row.append(infoButton(root, entry, `Model ${index + 1} info`, commit), toggle, button("\u00d7", labels.remove, () => {
                const index = state.entries.indexOf(entry); state.entries.splice(index, 1);
                if (state.active_id === entry.id) state.active_id = state.entries[Math.min(index, state.entries.length - 1)]?.id ?? null;
                if (editingId === entry.id) editingId = state.active_id;
                commit(); render();
            })); list.append(row);
        }
        count.textContent = missingCount > 0 ? `Model Pack (${state.entries.length} · ${missingCount} missing)` : `Model Pack (${state.entries.length})`;
        count.style.color = missingCount > 0 ? "#ffaba5" : "";
    }
    function field(title, control, wide = false) {
        const wrapper = el("label"); wrapper.className = `mp-field${wide ? " mp-wide" : ""}`;
        control.setAttribute("aria-label", title); wrapper.append(el("span", title), control); editor.append(wrapper);
    }
    function select(value, choices, change) {
        const control = el("select");
        for (const choice of [...new Set([value, ...choices])]) {
            const option = el("option", choice || "--"); option.value = choice; control.append(option);
        }
        control.value = value; control.onchange = () => change(control.value); return control;
    }
    function renderEditor() {
        editor.replaceChildren();
        const entry = state.entries.find((item) => item.id === editingId);
        if (!entry) return;
        const model = select(entry.model, catalog.models, (value) => { entry.model = value; commit(); render(); });
        field(labels.model, model, true);
        if (catalogLoaded && (!entry.model || !hasModel(entry.model))) {
            model.style.borderColor = "#f28b82";
            const warn = el("div", entry.model ? `⚠️ Not found in models/diffusion_models: ${entry.model}` : "⚠️ Please select a model");
            warn.className = "mp-missing-hint mp-wide";
            editor.append(warn);
        }
        for (const [key, title, choices] of [["sampler", labels.sampler, catalog.samplers], ["scheduler", labels.scheduler, catalog.schedulers]]) {
            field(title, select(entry[key], choices, (value) => { entry[key] = value; commit(); }));
        }
        for (const [key, title, min, max, step] of [["steps", labels.steps, 1, 10000, 1], ["cfg", "CFG", 0, 100, 0.1]]) {
            const input = el("input"); input.type = "number"; input.min = min; input.max = max; input.step = step; input.value = entry[key];
            input.onchange = () => {
                const value = input.valueAsNumber;
                if (!Number.isFinite(value) || value < min || value > max || (key === "steps" && !Number.isInteger(value))) { input.value = entry[key]; return; }
                entry[key] = value; commit();
            }; field(title, input);
        }
        for (const [key, title] of [["prompt", labels.prompt]]) {
            const input = el("textarea"); input.value = entry[key]; input.oninput = () => { entry[key] = input.value; commit(); }; field(title, input, true);
        }
    }
    function render() { renderList(); renderEditor(); }
    async function refreshCatalog() {
        const request = ++requestId; refresh.disabled = true;
        try {
            const loaderResponse = await api.fetchApi("/object_info/UNETLoader");
            const samplerResponse = await api.fetchApi("/object_info/KSampler");
            if (!loaderResponse.ok || !samplerResponse.ok) throw new Error("Model list unavailable");
            const loader = (await loaderResponse.json()).UNETLoader.input.required;
            const sampler = (await samplerResponse.json()).KSampler.input.required;
            if (disposed || request !== requestId) return;
            const choices = (schema) => Array.isArray(schema?.[0]) ? schema[0] : schema?.[1]?.options || [];
            catalog = { models: choices(loader.unet_name), dtypes: choices(loader.weight_dtype), samplers: choices(sampler.sampler_name), schedulers: choices(sampler.scheduler) };
            catalogLoaded = true;
            status.textContent = ""; render();
        } catch (error) { if (!disposed && request === requestId) status.textContent = String(error.message); }
        finally { if (!disposed && request === requestId) refresh.disabled = false; }
    }
    hideConfig();
    const dom = node.addDOMWidget("model_pack", "model_pack", root, { serialize: false, getMinHeight: () => 420, getHeight: () => Math.max(420, (node.size?.[1] || 650) - 190) });
    dom.serialize = false; dom.computeSize = () => [420, 420];
    node._restoreModelPack = (info) => {
        hideConfig();
        try {
            const raw = info?.widgets_values_named?.profiles_json ?? config.value;
            const parsed = JSON.parse(raw);
            if (parsed.version !== 1 || !Array.isArray(parsed.entries) || parsed.entries.some((entry) => !entry || typeof entry.id !== "string")) throw new Error("Invalid Model Pack configuration");
            state = parsed;
            if (!state.entries.some(entry => entry.id === state.active_id)) state.active_id = state.entries[0]?.id ?? null;
            if (!state.entries.some(entry => entry.id === editingId)) editingId = state.active_id;
            config.value = JSON.stringify(state); status.textContent = ""; render();
        } catch (error) { status.textContent = String(error.message); }
    };
    node._disposeModelPack = () => { disposed = true; requestId++; root.remove(); };
    node._restoreModelPack(); refreshCatalog();
    return root;
}

app.registerExtension({
    name: "Local.ModelPack",
    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== "LocalModelPack") return;
        const created = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function (...args) {
            const result = created?.apply(this, args); mountPack(this);
            this.setSize?.([Math.max(this.size?.[0] || 0, 460), Math.max(this.size?.[1] || 0, 650)]); return result;
        };
        const configured = nodeType.prototype.onConfigure;
        nodeType.prototype.onConfigure = function (info) {
            const result = configured?.call(this, info);
            // Removing from the end keeps remaining links aligned by their named outputs.
            for (let i = (this.outputs?.length || 0) - 1; i >= 0; i--) {
                if (["negative_prompt", "denoise"].includes(this.outputs[i].name)) this.removeOutput(i);
            }
            this._restoreModelPack?.(info); return result;
        };
        const serialized = nodeType.prototype.onSerialize;
        nodeType.prototype.onSerialize = function (info) {
            serialized?.call(this, info); info.widgets_values_named ||= {};
            info.widgets_values_named.profiles_json = this.widgets.find((widget) => widget.name === "profiles_json").value;
        };
        const removed = nodeType.prototype.onRemoved;
        nodeType.prototype.onRemoved = function (...args) { this._disposeModelPack?.(); return removed?.apply(this, args); };
    },
});
