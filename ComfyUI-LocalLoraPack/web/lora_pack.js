import { app } from "../../../scripts/app.js";
import { api } from "../../../scripts/api.js";
import { infoButton, closeInfoEditor } from "./pack_info.js";

let closeLoraMenu;

function element(tag, style = {}) {
    const result = document.createElement(tag);
    Object.assign(result.style, style);
    return result;
}

function searchableSelector(value, choices, onSelect) {
    const trigger = element("button", { width: "100%", minWidth: "0", height: "28px", display: "flex", alignItems: "center", gap: "8px", background: "#242830", color: "#eee", border: "1px solid #555", borderRadius: "4px", cursor: "pointer", textAlign: "left" });
    trigger.type = "button";
    trigger.setAttribute("aria-haspopup", "listbox");
    const label = element("span", { flex: "1", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" });
    label.textContent = value || "Select LoRA";
    const arrow = element("span"); arrow.textContent = "⌄";
    trigger.append(label, arrow);
    trigger.onclick = () => {
        closeLoraMenu?.();
        const rect = trigger.getBoundingClientRect();
        const width = Math.min(Math.max(rect.width, 320), window.innerWidth - 16);
        const height = Math.min(380, Math.max(150, window.innerHeight - 16));
        const below = window.innerHeight - rect.bottom - 8;
        const panel = element("div", { position: "fixed", zIndex: "100000", left: `${Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))}px`, top: `${below >= height ? rect.bottom + 4 : Math.max(8, rect.top - height - 4)}px`, width: `${width}px`, height: `${height}px`, display: "flex", flexDirection: "column", padding: "6px", boxSizing: "border-box", background: "#181818", border: "1px solid #555", borderRadius: "6px", boxShadow: "0 6px 24px #0008", color: "#eee", font: "14px sans-serif" });
        const search = element("input", { width: "100%", height: "34px", flexShrink: "0", boxSizing: "border-box", background: "#181818", color: "#eee", border: "1px solid #279fe8", borderRadius: "4px", padding: "0 10px", marginBottom: "6px" });
        search.type = "search"; search.placeholder = "Search LoRA"; search.value = "";
        search.setAttribute("aria-label", "Search LoRA");
        const results = element("div", { overflowY: "auto", flex: "1", minHeight: "0" });
        results.setAttribute("role", "listbox");
        panel.append(search, results); document.body.append(panel);
        trigger.setAttribute("aria-expanded", "true");
        let filtered = [], active = 0;
        const outside = (event) => { if (!panel.contains(event.target) && !trigger.contains(event.target)) close(); };
        const close = () => {
            panel.remove(); document.removeEventListener("pointerdown", outside, true);
            window.removeEventListener("resize", close);
            trigger.setAttribute("aria-expanded", "false");
            if (closeLoraMenu === close) closeLoraMenu = null;
        };
        closeLoraMenu = close;
        document.addEventListener("pointerdown", outside, true); window.addEventListener("resize", close);
        function choose(name) { label.textContent = name || "Select LoRA"; value = name; onSelect(name); close(); trigger.focus(); }
        function draw() {
            results.replaceChildren();
            filtered = choices.filter((name) => name.toLowerCase().includes(search.value.toLowerCase().trim()));
            active = Math.max(0, Math.min(active, filtered.length - 1));
            filtered.forEach((name, index) => {
                const option = element("button", { display: "flex", width: "100%", minHeight: "34px", alignItems: "center", padding: "7px 8px", gap: "10px", border: "0", borderRadius: "4px", textAlign: "left", color: "#eee", cursor: "pointer", background: name === value ? "#173042" : index === active ? "#303030" : "transparent" });
                option.type = "button"; option.setAttribute("role", "option"); option.setAttribute("aria-selected", String(name === value));
                const text = element("span", { flex: "1", overflowWrap: "anywhere" }); text.textContent = name || "None (disable)";
                const mark = element("span"); mark.textContent = name === value ? "✓" : "";
                option.append(text, mark); option.onclick = () => choose(name); results.append(option);
                if (index === active) option.scrollIntoView?.({ block: "nearest" });
            });
            if (!filtered.length) { const empty = element("div", { padding: "12px", color: "#999" }); empty.textContent = "No matching LoRA"; results.append(empty); }
        }
        search.oninput = () => { active = 0; draw(); };
        search.onkeydown = (event) => {
            if (event.key === "Escape") { event.preventDefault(); close(); trigger.focus(); }
            else if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); active += event.key === "ArrowDown" ? 1 : -1; draw(); }
            else if (event.key === "Enter" && filtered.length) { event.preventDefault(); choose(filtered[active]); }
        };
        draw(); search.focus();
    };
    return trigger;
}

function mountPack(node) {
    const config = node.widgets.find((w) => w.name === "entries_json");
    if (!config) return;
    function hideConfig() {
        config.type = "hidden";
        config.hidden = true;
        config.options ||= {};
        config.options.hidden = true;
        config.computeSize = () => [0, -4];
        // Multiline widgets also own a DOM element; changing type alone leaves it visible.
        for (const el of [config.element, config.inputEl]) {
            if (!el) continue;
            el.hidden = true;
            el.style.display = "none";
        }
    }
    hideConfig();
    let entries = [];
    let names = [];
    let catalogLoaded = false;
    const normPath = (value) => String(value || "").replace(/\\/g, "/");
    const hasLora = (name) => !catalogLoaded || (Boolean(name) && names.some((n) => normPath(n) === normPath(name)));
    const root = element("div", { padding: "10px", font: "13px sans-serif", boxSizing: "border-box", color: "var(--fg-color, #ddd)", width: "100%", display: "flex", flexDirection: "column", minHeight: "0", overflow: "hidden" });
    root.className = "local-lora-pack";
    const header = element("div", { display: "flex", gap: "8px", alignItems: "center", marginBottom: "10px", flexShrink: "0" });
    const count = element("span", { flex: "1" });
    const list = element("div", { flex: "1 1 0", minHeight: "0", overflowY: "auto", overflowX: "hidden" });
    function button(text, title, action) {
        const b = element("button", { minWidth: "28px", height: "28px", cursor: "pointer", borderRadius: "4px", border: "1px solid #555", background: "#30343b", color: "#eee" });
        b.textContent = text;
        b.title = title;
        b.setAttribute("aria-label", title);
        b.onclick = action;
        return b;
    }
    const toggleAll = button("Enable All", "Toggle all LoRAs", () => {
        const enabled = !entries.length || !entries.every((entry) => entry.enabled !== false);
        for (const entry of entries) entry.enabled = enabled;
        commit(); render();
    });
    const refreshBtn = button("\u21bb", "Refresh LoRA list", () => refreshCatalog());
    header.append(count, button("+", "Add LoRA", () => {
        entries.push({ name: "", enabled: true, strength: 1, prompt: "" });
        commit(); render();
    }), button("Clear", "Remove all LoRAs", () => { entries = []; commit(); render(); }), toggleAll, refreshBtn);
    root.append(header, list);
    const packHeight = () => Math.max(120, (node.size?.[1] || 400) - 100);
    const dom = node.addDOMWidget("lora_pack", "lora_pack", root, {
        serialize: false,
        getMinHeight: () => 120,
        getHeight: packHeight,
    });
    dom.serialize = false;
    dom.computeSize = () => [520, 120];
    node._resizeLoraPack = () => { root.style.height = `${packHeight()}px`; };
    node._resizeLoraPack();
    function commit() {
        config.value = JSON.stringify(entries);
        updateToggleAll();
        node.graph?.change?.();
        node.setDirtyCanvas?.(true, true);
    }
    function updateToggleAll() {
        const allEnabled = entries.length > 0 && entries.every((entry) => entry.enabled !== false);
        toggleAll.textContent = allEnabled ? "Disable All" : "Enable All";
        toggleAll.disabled = entries.length === 0;
        toggleAll.setAttribute("aria-pressed", String(allEnabled));
    }
    function render() {
        closeInfoEditor(root);
        closeLoraMenu?.();
        list.replaceChildren();
        let missingCount = 0;
        updateToggleAll();
        for (let index = 0; index < entries.length; index++) {
            const entry = entries[index];
            const isMissing = catalogLoaded && Boolean(entry.name) && !hasLora(entry.name);
            if (isMissing) missingCount++;
            const row = element("div", {
                padding: "8px 0 8px 6px",
                borderBottom: "1px solid #444",
                borderLeft: isMissing ? "3px solid #f28b82" : "3px solid transparent",
                background: isMissing ? "rgba(242, 139, 130, 0.08)" : "transparent",
            });
            const top = element("div", { display: "grid", gridTemplateColumns: "24px minmax(0, 1fr) 28px 24px 28px", gap: "6px", alignItems: "center" });
            const number = element("span"); number.textContent = String(index + 1);
            const choices = [...new Set(["", ...names, ...(entry.name ? [entry.name] : [])])];
            const select = searchableSelector(entry.name || "", choices, (name) => { entry.name = name; commit(); render(); });
            select.setAttribute("aria-label", `LoRA ${index + 1} model`);
            if (isMissing) {
                select.style.borderColor = "#f28b82";
                select.style.color = "#ffaba5";
                select.title = `Not found in models/loras: ${entry.name}`;
            }
            const enabled = element("input"); enabled.type = "checkbox"; enabled.checked = entry.enabled !== false;
            enabled.title = "Enable this LoRA"; enabled.setAttribute("aria-label", `Enable LoRA ${index + 1}`);
            enabled.onchange = () => { entry.enabled = enabled.checked; commit(); row.style.opacity = enabled.checked ? "1" : "0.55"; };
            row.style.opacity = enabled.checked ? "1" : "0.55";
            top.append(number, select, infoButton(root, entry, `LoRA ${index + 1} info`, commit), enabled, button("×", "Remove this LoRA", () => { entries.splice(index, 1); commit(); render(); }));
            row.append(top);
            if (isMissing) {
                const warn = element("div", { marginTop: "4px", marginLeft: "30px", color: "#ffaba5", fontSize: "12px", overflowWrap: "anywhere" });
                warn.textContent = `⚠️ LoRA file not found: ${entry.name}`;
                row.append(warn);
            }
            const bottom = element("div", { display: "grid", gridTemplateColumns: "minmax(0, 1fr) 74px", gap: "8px", marginTop: "7px", marginLeft: "30px", alignItems: "center" });
            const range = element("input", { width: "100%", minWidth: "0" }); range.type = "range"; range.min = "-2"; range.max = String(Math.max(2, Number(entry.strength))); range.step = "0.01"; range.value = entry.strength;
            range.setAttribute("aria-label", `LoRA ${index + 1} strength slider`);
            const strength = element("input", { width: "100%", height: "26px", boxSizing: "border-box", background: "#242830", color: "#eee", border: "1px solid #555", borderRadius: "4px" });
            strength.type = "number"; strength.step = "0.01"; strength.value = entry.strength;
            strength.setAttribute("aria-label", `LoRA ${index + 1} strength`);
            range.oninput = () => { entry.strength = Number(range.value); strength.value = range.value; commit(); };
            strength.onchange = () => {
                const value = Number(strength.value);
                if (!Number.isFinite(value)) { strength.value = entry.strength; return; }
                entry.strength = value; range.min = String(Math.min(-2, value)); range.max = String(Math.max(2, value)); range.value = value; commit();
            };
            const promptLabel = element("label", {display:"flex", flexDirection:"column", gap:"5px", marginTop:"8px", marginLeft:"30px"});
            const promptTitle = element("span"); promptTitle.textContent = "Prompt";
            const prompt = element("textarea", {width:"100%", minHeight:"66px", height:"72px", boxSizing:"border-box", resize:"vertical", padding:"6px", border:"1px solid #555", borderRadius:"4px", background:"#242830", color:"#eee", font:"13px/1.5 sans-serif", overflowWrap:"anywhere"});
            prompt.setAttribute("aria-label", `LoRA ${index + 1} prompt`);
            prompt.value = entry.prompt ?? "";
            prompt.oninput = () => { entry.prompt = prompt.value; commit(); };
            promptLabel.append(promptTitle, prompt);
            bottom.append(range, strength); row.append(bottom, promptLabel); list.append(row);
        }
        count.textContent = missingCount > 0 ? `LoRA · ${entries.length} (${missingCount} missing)` : `LoRA · ${entries.length}`;
        count.style.color = missingCount > 0 ? "#ffaba5" : "";
        node._resizeLoraPack();
    }
    function restore(info) {
        hideConfig();
        const value = info?.widgets_values_named?.entries_json ?? config.value;
        try {
            const parsed = JSON.parse(value || "[]");
            if (!Array.isArray(parsed)) throw new Error("LoRA pack must be an array");
            entries = parsed;
            config.value = JSON.stringify(entries);
            render();
        } catch (error) {
            count.textContent = "Invalid LoRA config";
            console.error("[LoRA Pack]", error);
        }
    }
    async function refreshCatalog() {
        refreshBtn.disabled = true;
        try {
            const response = await api.fetchApi("/object_info/LoraLoader");
            if (!response.ok) throw new Error("Model list unavailable");
            const data = await response.json();
            names = data.LoraLoader?.input?.required?.lora_name?.[0] || [];
            catalogLoaded = true;
            render();
        } catch (error) {
            console.error("[LoRA Pack] Model list unavailable", error);
        } finally {
            refreshBtn.disabled = false;
        }
    }
    node._restoreLoraPack = restore;
    restore();
    refreshCatalog();
}

app.registerExtension({
    name: "Local.LoRAPack",
    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (!["LocalLoraPack", "LocalLoraPackModelOnly"].includes(nodeData.name)) return;
        const created = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function (...args) { const result = created?.apply(this, args); mountPack(this); return result; };
        const configure = nodeType.prototype.onConfigure;
        nodeType.prototype.onConfigure = function (info) {
            const result = configure?.call(this, info);
            if (!this.outputs?.some(output => output.name === "prompt")) this.addOutput("prompt", "STRING");
            this._restoreLoraPack?.(info); return result;
        };
        const resize = nodeType.prototype.onResize;
        nodeType.prototype.onResize = function (...args) {
            const result = resize?.apply(this, args);
            this._resizeLoraPack?.();
            return result;
        };
        const serialize = nodeType.prototype.onSerialize;
        nodeType.prototype.onSerialize = function (info) {
            serialize?.call(this, info);
            const widget = this.widgets.find((w) => w.name === "entries_json");
            info.widgets_values_named ||= {};
            info.widgets_values_named.entries_json = widget.value;
        };
    },
});
