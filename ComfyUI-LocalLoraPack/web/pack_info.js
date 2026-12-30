export function closeInfoEditor(root) {
    for (const dialog of root.querySelectorAll("dialog.pack-info-editor")) {
        dialog.close();
        dialog.remove();
    }
}

export function infoButton(root, entry, label, commit) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "pack-info-button";
    button.textContent = "\u24d8";
    button.setAttribute("aria-label", label);
    Object.assign(button.style, {width:"28px", height:"28px", minWidth:"28px", flex:"0 0 28px", padding:"0", border:"1px solid #666", borderRadius:"4px", background:"#30343b", color:"#ddd", cursor:"pointer", font:"17px sans-serif"});
    const updateTitle = () => {
        button.title = typeof entry.info === "string" && entry.info ? entry.info : "Click to edit notes";
        button.dataset.hasInfo = String(typeof entry.info === "string" && !!entry.info);
    };
    updateTitle();
    button.onclick = (event) => {
        event.stopPropagation();
        closeInfoEditor(root);
        const dialog = document.createElement("dialog");
        dialog.className = "pack-info-editor";
        dialog.setAttribute("aria-label", label);
        Object.assign(dialog.style, {width:"420px", maxWidth:"calc(100vw - 32px)", maxHeight:"calc(100vh - 32px)", margin:"auto", padding:"16px", boxSizing:"border-box", overflow:"auto", border:"1px solid #666", borderRadius:"6px", background:"#242830", color:"#eee", font:"14px sans-serif", letterSpacing:"0"});
        const heading = document.createElement("div");
        heading.textContent = label;
        heading.style.marginBottom = "12px";
        const input = document.createElement("textarea");
        input.setAttribute("aria-label", "Notes");
        input.value = typeof entry.info === "string" ? entry.info : "";
        Object.assign(input.style, {display:"block", width:"100%", height:"180px", minHeight:"90px", maxHeight:"50vh", boxSizing:"border-box", resize:"vertical", padding:"8px", border:"1px solid #666", borderRadius:"4px", background:"#181b20", color:"#eee", font:"14px/1.5 sans-serif", overflowWrap:"anywhere"});
        const actions = document.createElement("div");
        Object.assign(actions.style, {display:"flex", justifyContent:"flex-end", gap:"8px", marginTop:"12px"});
        for (const [text, save] of [["Cancel", false], ["Save", true]]) {
            const action = document.createElement("button");
            action.type = "button";
            action.textContent = text;
            Object.assign(action.style, {width:"auto", flex:"0 0 auto", height:"32px", padding:"0 14px", border:"1px solid #666", borderRadius:"4px", background:save ? "#24584c" : "#30343b", color:"#fff", cursor:"pointer"});
            action.onclick = () => {
                if (save) { entry.info = input.value; commit(); updateTitle(); }
                dialog.close();
            };
            actions.append(action);
        }
        for (const name of ["pointerdown", "keydown", "wheel"]) dialog.addEventListener(name, e => e.stopPropagation());
        dialog.addEventListener("close", () => { dialog.remove(); if (button.isConnected) button.focus(); }, {once:true});
        // Keeping the dialog under its node also removes it when the node is deleted.
        dialog.append(heading, input, actions);
        root.append(dialog);
        dialog.showModal();
        input.focus();
    };
    return button;
}
