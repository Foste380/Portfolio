(() => {
    const DEFAULT_GIST_ID = '720adaabc2d1754840039bd6059abdfc';
    const STORAGE_GIST_ID = 'portfolio_admin_gist_id';
    const STORAGE_TOKEN = 'portfolio_admin_gh_token';

    const state = {
        gistId: localStorage.getItem(STORAGE_GIST_ID) || DEFAULT_GIST_ID,
        token: localStorage.getItem(STORAGE_TOKEN) || '',
        indexData: { sections: [{ nom: 'Etudiant', projet: [] }] },
        gistFiles: {},
        currentSectionIdx: 0,
        currentProjectIdx: null,
        originalId: null,
        isNew: false,
        imageDirHandle: null,
        gistSynced: false
    };

    const $ = (id) => document.getElementById(id);

    // Elements
    const elSectionSelect = $('section-select');
    const elProjectList = $('project-list');
    const elSyncStatus = $('sync-status');
    const elSyncBadge = $('gist-sync-badge');
    const elEmptyState = $('empty-state');
    const elForm = $('editor-form');
    const elEditorTitleInput = $('editor-title-input');
    const elEditorSubtitle = $('editor-subtitle');
    const elDirStatus = $('dir-status');

    const DEFAULT_STATES = [
        {
            id: 'Maintenance',
            label: 'Maintenance',
            logo: '../Image/State/Maintenance.png',
            color: 'rgb(172, 0, 255)',
            bg: 'rgba(172, 0, 255, 0.4)',
            stroke: 'rgb(59, 0, 87)'
        }
    ];

    function getStatesList() {
        if (Array.isArray(state.indexData.states) && state.indexData.states.length > 0) {
            return state.indexData.states;
        }
        return DEFAULT_STATES;
    }

    function getStateDef(stateId) {
        const list = getStatesList();
        return list.find(s => s.id.toLowerCase() === String(stateId || '').toLowerCase()) || list[0];
    }

    async function persistStatesToGist(prevStates, prevState, successMsg) {
        try {
            setStatus('Mise à jour de l’état...');
            await patchGist({
                'IndexContent.json': {
                    content: JSON.stringify(state.indexData, null, 4)
                }
            });
            toast(successMsg, 'success');
        } catch (err) {
            if (prevStates === undefined) delete state.indexData.states;
            else state.indexData.states = prevStates;
            if (prevState === undefined) delete state.indexData.state;
            else state.indexData.state = prevState;
            renderStateSelector();
            setStatus('Échec de la mise à jour de l’état.');
            toast(err.message, 'error');
        }
    }

    const STATE_LOGO_OPTIONS = [
        { name: 'Maintenance.png', path: '../Image/State/Maintenance.png' },
        { name: 'Dev.png', path: '../Image/State/Dev.png' }
    ];

    let stateAddFormOpen = false;

    function renderStateSelector() {
        const list = getStatesList();
        const current = getStateDef(state.indexData.state || list[0].id);
        const btn = $('state-current-btn');
        const logo = $('state-current-logo');
        const text = $('state-current-text');
        const menu = $('state-menu');
        if (!btn || !menu) return;

        btn.style.setProperty('--state-color', current.color);
        btn.style.setProperty('--state-bg', current.bg);
        btn.style.setProperty('--state-stroke', current.stroke);
        logo.src = current.logo;
        logo.alt = current.label;
        text.textContent = current.label;

        menu.innerHTML = '';
        list.forEach(st => {
            const opt = document.createElement('button');
            opt.type = 'button';
            opt.className = 'state-option-btn' + (st.id === current.id ? ' selected' : '');
            opt.setAttribute('role', 'option');
            opt.setAttribute('aria-selected', st.id === current.id ? 'true' : 'false');
            opt.style.setProperty('--state-color', st.color);
            opt.style.setProperty('--state-bg', st.bg);
            opt.style.setProperty('--state-stroke', st.stroke);
            opt.innerHTML = `<img class="state-box-logo" src="${st.logo}" alt="${st.label}"><span class="state-box-text">${st.label}</span>`;
            opt.addEventListener('click', async (e) => {
                e.stopPropagation();
                stateAddFormOpen = false;
                menu.classList.add('hidden');
                btn.setAttribute('aria-expanded', 'false');
                if (current.id === st.id) return;

                const prevStates = state.indexData.states ? [...state.indexData.states] : undefined;
                const prevState = state.indexData.state;
                state.indexData.state = st.id;
                renderStateSelector();
                await persistStatesToGist(prevStates, prevState, `État du portfolio passé sur "${st.label}".`);
            });
            menu.appendChild(opt);
        });

        // Two subtle mini-buttons: Add & Delete state
        const actions = document.createElement('div');
        actions.className = 'state-menu-actions';

        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'state-mini-btn';
        addBtn.textContent = stateAddFormOpen ? 'Fermer' : '+ Ajouter';
        addBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            stateAddFormOpen = !stateAddFormOpen;
            renderStateSelector();
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'state-mini-btn state-mini-btn-danger';
        delBtn.textContent = 'Supprimer';
        delBtn.disabled = list.length <= 1;
        delBtn.title = list.length <= 1 ? 'Impossible de supprimer le dernier état' : `Supprimer l’état "${current.label}"`;
        delBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            if (list.length <= 1) return;
            if (!confirm(`Supprimer l’état "${current.label}" ?`)) return;

            const prevStates = state.indexData.states ? [...state.indexData.states] : undefined;
            const prevState = state.indexData.state;
            const nextList = list.filter(s => s.id !== current.id);
            state.indexData.states = nextList;
            state.indexData.state = nextList[0].id;
            stateAddFormOpen = false;
            menu.classList.add('hidden');
            btn.setAttribute('aria-expanded', 'false');
            renderStateSelector();
            await persistStatesToGist(prevStates, prevState, `État "${current.label}" supprimé.`);
        });

        actions.appendChild(addBtn);
        actions.appendChild(delBtn);
        menu.appendChild(actions);

        // Inline add-state form directly inside the dropdown
        if (stateAddFormOpen) {
            let selectedLogo = STATE_LOGO_OPTIONS[0].path;

            const form = document.createElement('div');
            form.className = 'state-add-form';
            form.addEventListener('click', (e) => e.stopPropagation());

            const nameRow = document.createElement('div');
            nameRow.className = 'state-add-row';
            const nameInput = document.createElement('input');
            nameInput.type = 'text';
            nameInput.placeholder = 'Nom de l’état...';
            const colorInput = document.createElement('input');
            colorInput.type = 'color';
            colorInput.value = '#009dff';
            colorInput.title = 'Couleur de l’état';
            nameRow.appendChild(nameInput);
            nameRow.appendChild(colorInput);
            form.appendChild(nameRow);

            const logosRow = document.createElement('div');
            logosRow.className = 'state-logo-choices';
            STATE_LOGO_OPTIONS.forEach(optLogo => {
                const lBtn = document.createElement('button');
                lBtn.type = 'button';
                lBtn.className = 'state-logo-choice' + (selectedLogo === optLogo.path ? ' active' : '');
                lBtn.title = optLogo.name;
                lBtn.innerHTML = `<img src="${optLogo.path}" alt="${optLogo.name}">`;
                lBtn.addEventListener('click', () => {
                    selectedLogo = optLogo.path;
                    logosRow.querySelectorAll('.state-logo-choice').forEach(b => b.classList.remove('active'));
                    lBtn.classList.add('active');
                });
                logosRow.appendChild(lBtn);
            });
            form.appendChild(logosRow);

            const submitRow = document.createElement('div');
            submitRow.className = 'state-add-row';
            const cancelBtn = document.createElement('button');
            cancelBtn.type = 'button';
            cancelBtn.className = 'state-mini-btn';
            cancelBtn.textContent = 'Annuler';
            cancelBtn.addEventListener('click', () => {
                stateAddFormOpen = false;
                renderStateSelector();
            });
            const createBtn = document.createElement('button');
            createBtn.type = 'button';
            createBtn.className = 'state-mini-btn';
            createBtn.style.borderColor = 'var(--primary)';
            createBtn.style.color = '#fff';
            createBtn.textContent = 'Créer';
            createBtn.addEventListener('click', async () => {
                const label = nameInput.value.trim();
                if (!label) {
                    nameInput.focus();
                    return;
                }
                const hex = colorInput.value || '#009dff';
                const r = parseInt(hex.slice(1, 3), 16);
                const g = parseInt(hex.slice(3, 5), 16);
                const b = parseInt(hex.slice(5, 7), 16);
                const newSt = {
                    id: label,
                    label,
                    logo: selectedLogo,
                    color: `rgb(${r}, ${g}, ${b})`,
                    bg: `rgba(${r}, ${g}, ${b}, 0.4)`,
                    stroke: `rgb(${Math.round(r * 0.35)}, ${Math.round(g * 0.35)}, ${Math.round(b * 0.35)})`
                };

                const prevStates = state.indexData.states ? [...state.indexData.states] : undefined;
                const prevState = state.indexData.state;
                state.indexData.states = [...getStatesList(), newSt];
                state.indexData.state = newSt.id;
                stateAddFormOpen = false;
                menu.classList.add('hidden');
                btn.setAttribute('aria-expanded', 'false');
                renderStateSelector();
                await persistStatesToGist(prevStates, prevState, `État "${newSt.label}" ajouté.`);
            });

            submitRow.appendChild(cancelBtn);
            submitRow.appendChild(createBtn);
            form.appendChild(submitRow);

            menu.appendChild(form);
            setTimeout(() => nameInput.focus(), 0);
        }
    }

    // Visual Block Builders (Context Description, Challenge, Analyse Description)
    const ctxDescBuilder = window.createBlockBuilder({
        container: $('ctx-Description-builder'),
        textarea: $('ctx-Description'),
        saveLocalImage: saveImageToLocalFolder,
        toast
    });
    const ctxChalBuilder = window.createBlockBuilder({
        container: $('ctx-Challenge-builder'),
        textarea: $('ctx-Challenge'),
        saveLocalImage: saveImageToLocalFolder,
        toast
    });
    const anaDescBuilder = window.createBlockBuilder({
        container: $('ana-Description-builder'),
        textarea: $('ana-Description'),
        saveLocalImage: saveImageToLocalFolder,
        toast
    });

    // Toast
    function toast(msg, type = 'info') {
        const div = document.createElement('div');
        div.className = `toast ${type}`;
        div.textContent = msg;
        $('toast-container').appendChild(div);
        setTimeout(() => div.remove(), 4200);
    }

    function setStatus(text) {
        elSyncStatus.textContent = text;
    }

    function updateSyncBadge() {
        if (!elSyncBadge) return;
        const hasToken = Boolean(state.token && state.token.trim());
        const isSynced = Boolean(state.gistSynced);

        elSyncBadge.classList.remove('badge-ok', 'badge-partial', 'badge-none');

        if (hasToken && isSynced) {
            elSyncBadge.classList.add('badge-ok');
            elSyncBadge.textContent = 'Gist Sync';
            elSyncBadge.title = 'Token GitHub configuré et Gist synchronisé.';
        } else if (isSynced && !hasToken) {
            elSyncBadge.classList.add('badge-partial');
            elSyncBadge.textContent = 'Sync OK · Token manquant';
            elSyncBadge.title = 'Gist synchronisé en lecture seule, mais le token GitHub n’est pas configuré.';
        } else if (!isSynced && hasToken) {
            elSyncBadge.classList.add('badge-partial');
            elSyncBadge.textContent = 'Token OK · Non sync';
            elSyncBadge.title = 'Token GitHub configuré, mais le Gist n’est pas synchronisé.';
        } else {
            elSyncBadge.classList.add('badge-none');
            elSyncBadge.textContent = 'Non config · Non sync';
            elSyncBadge.title = 'Aucun Gist synchronisé et token GitHub non configuré.';
        }
    }

    // Color helpers
    function normalizeFontName(raw) {
        const clean = String(raw || '').replace(/['"]/g, '').trim().toLowerCase();
        if (clean === 'commputerist') return 'computerist';
        if (clean === 'static' || clean === 'bebas' || clean === 'computerist') return clean;
        return '';
    }

    function applyTitleFont(fontName) {
        const norm = normalizeFontName(fontName);
        elEditorTitleInput.style.fontFamily = norm ? `'${norm}', Arial, sans-serif` : '';
    }

    function rgbToHex(rgbStr) {
        if (!rgbStr) return '#b76ce8';
        const parts = rgbStr.split(',').map(s => parseInt(s.trim(), 10));
        if (parts.length !== 3 || parts.some(n => Number.isNaN(n))) return '#b76ce8';
        return '#' + parts.map(n => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0')).join('');
    }

    function hexToRgb(hex) {
        const clean = hex.replace('#', '');
        const r = parseInt(clean.substring(0, 2), 16);
        const g = parseInt(clean.substring(2, 4), 16);
        const b = parseInt(clean.substring(4, 6), 16);
        return `${r},${g},${b}`;
    }

    // GitHub Gist API
    function gistHeaders(withAuth = true) {
        const h = { 'Accept': 'application/vnd.github+json' };
        if (withAuth && state.token) {
            h['Authorization'] = `Bearer ${state.token}`;
        }
        return h;
    }

    async function loadGist() {
        setStatus('Chargement du Gist...');
        try {
            const res = await fetch(`https://api.github.com/gists/${state.gistId}`, {
                headers: gistHeaders(Boolean(state.token))
            });
            if (!res.ok) {
                throw new Error(`Erreur GitHub (${res.status}) : impossible de lire le Gist.`);
            }
            const data = await res.json();
            state.gistFiles = data.files || {};

            if (state.gistFiles['IndexContent.json']?.content) {
                state.indexData = JSON.parse(state.gistFiles['IndexContent.json'].content);
                if (!Array.isArray(state.indexData.sections) || state.indexData.sections.length === 0) {
                    state.indexData = { sections: [{ nom: 'Etudiant', projet: [] }] };
                }
            } else {
                state.indexData = { sections: [{ nom: 'Etudiant', projet: [] }] };
                toast('IndexContent.json introuvable sur le Gist, structure vide créée.', 'warning');
            }

            state.currentSectionIdx = Math.min(state.currentSectionIdx, state.indexData.sections.length - 1);
            state.gistSynced = true;
            renderStateSelector();
            renderSections();
            renderProjectList();
            updateSyncBadge();
            setStatus(`Synchronisé (${Object.keys(state.gistFiles).length} fichiers sur le Gist)`);
            toast('Gist chargé avec succès.', 'success');
        } catch (err) {
            console.error(err);
            state.gistSynced = false;
            updateSyncBadge();
            setStatus('Erreur de chargement.');
            toast(err.message, 'error');
        }
    }

    async function patchGist(filesPayload) {
        if (!state.token) {
            openModal('modal-settings');
            throw new Error('Veuillez renseigner votre Token GitHub (scope: gist) pour enregistrer.');
        }
        const res = await fetch(`https://api.github.com/gists/${state.gistId}`, {
            method: 'PATCH',
            headers: {
                ...gistHeaders(true),
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ files: filesPayload })
        });
        if (!res.ok) {
            const txt = await res.text();
            throw new Error(`Erreur GitHub (${res.status}) : ${txt}`);
        }
        const updated = await res.json();
        state.gistFiles = updated.files || {};
        state.gistSynced = true;
        updateSyncBadge();
        setStatus(`Synchronisé (${Object.keys(state.gistFiles).length} fichiers sur le Gist)`);
    }

    // Default detail structure matching Details/Factice.json & Details/ScriptProject.js
    function defaultDetail(nom = '', color = '255,255,255') {
        return {
            Place: 1,
            Nom: nom,
            Color: color,
            Section: [
                {
                    Nom: 'Overview',
                    Content: {
                        Trailer: '',
                        Logo: '',
                        Description: '',
                        Genre: '',
                        Tags: '',
                        Cible: '',
                        Moteur: '',
                        Pegi: ''
                    }
                },
                {
                    Nom: 'Context',
                    Content: {
                        Description: '<p></p>',
                        Challenge: '<p></p>',
                        Illustration: ''
                    }
                },
                {
                    Nom: 'Analyse',
                    Content: {
                        Illustration: '',
                        Description: '<p></p>'
                    }
                }
            ]
        };
    }

    function readDetailForId(id) {
        const filename = `${id}.json`;
        const file = state.gistFiles[filename];
        if (!file || !file.content) return defaultDetail();
        try {
            return JSON.parse(file.content);
        } catch {
            toast(`Le fichier ${filename} contient du JSON invalide.`, 'warning');
            return defaultDetail();
        }
    }

    // Rendering
    function renderSections() {
        elSectionSelect.innerHTML = '';
        state.indexData.sections.forEach((sec, idx) => {
            const opt = document.createElement('option');
            opt.value = idx;
            const label = sec.nom || `Section ${idx + 1}`;
            opt.textContent = sec.Highlight ? `★ ${label}` : label;
            if (idx === state.currentSectionIdx) opt.selected = true;
            elSectionSelect.appendChild(opt);
        });
        const currentSec = state.indexData.sections[state.currentSectionIdx];
        $('section-highlight').checked = Boolean(currentSec?.Highlight);
    }

    function getFeaturedRanking(projects) {
        const manual = projects.filter(p => p.Featured);
        if (manual.length > 0) {
            return new Map(manual.slice(0, 3).map((p, i) => [p.Id, { rank: i + 1, manual: true }]));
        }
        const ranked = projects.map((p, idx) => {
            const detail = readDetailForId(p.Id);
            const place = Number(detail.Place);
            return {
                id: p.Id,
                place: Number.isFinite(place) ? place : -Infinity,
                idx
            };
        });
        ranked.sort((a, b) => (b.place - a.place) || (b.idx - a.idx));
        return new Map(ranked.slice(0, 3).map((r, i) => [r.id, { rank: i + 1, manual: false }]));
    }

    let dragSrcIdx = null;

    function renderProjectList() {
        elProjectList.innerHTML = '';
        const section = state.indexData.sections[state.currentSectionIdx];
        const projects = section?.projet || [];

        if (projects.length === 0) {
            const li = document.createElement('li');
            li.className = 'muted';
            li.style.padding = '1rem';
            li.textContent = 'Aucun projet dans cette section.';
            elProjectList.appendChild(li);
            return;
        }

        const ranking = getFeaturedRanking(projects);

        projects.forEach((proj, idx) => {
            const li = document.createElement('li');
            li.className = 'project-item' + (!state.isNew && state.currentProjectIdx === idx ? ' active' : '');
            li.draggable = Boolean(proj.Featured);
            const rgbColor = proj.Color ? proj.Color.trim() : '0,157,255';
            li.style.setProperty('--item-color', rgbColor);
            const swatchColor = `rgb(${rgbColor})`;

            const info = ranking.get(proj.Id);
            let badge = '';
            if (proj.Featured && info) {
                badge = `<span class="rank-badge" title="Place #${info.rank} (sélection manuelle)"><span class="rank-num">${info.rank}</span><span class="featured-star">★</span></span>`;
            } else if (proj.Featured) {
                badge = '<span class="featured-star" title="Sélectionné manuellement">★</span>';
            } else if (info) {
                badge = `<span class="rank-badge" title="Place #${info.rank} (par défaut)"><span class="rank-num">${info.rank}</span><span class="default-dot"></span></span>`;
            }

            const fontName = normalizeFontName(proj.Font);
            const fontStyle = fontName ? ` style="font-family: '${fontName}', Arial, sans-serif;"` : '';
            li.innerHTML = `
                <div class="project-item-title">
                    <span class="color-swatch" style="background:${swatchColor}"></span>
                    <span${fontStyle}>${proj.Titre || proj.Id || 'Sans titre'}</span>
                    ${badge}
                </div>
                <div class="project-item-meta">${proj.Id || '—'} · ${proj.Genre || ''}</div>
            `;
            li.addEventListener('click', () => selectProject(idx));

            if (proj.Featured) {
                li.classList.add('draggable-featured');
                li.addEventListener('dragstart', () => {
                    dragSrcIdx = idx;
                    li.classList.add('dragging');
                });
                li.addEventListener('dragend', () => {
                    li.classList.remove('dragging');
                    dragSrcIdx = null;
                });
                li.addEventListener('dragover', (e) => {
                    if (dragSrcIdx === null || !projects[dragSrcIdx]?.Featured) return;
                    e.preventDefault();
                    li.classList.add('drag-over');
                });
                li.addEventListener('dragleave', () => {
                    li.classList.remove('drag-over');
                });
                li.addEventListener('drop', async (e) => {
                    e.preventDefault();
                    li.classList.remove('drag-over');
                    if (dragSrcIdx === null || dragSrcIdx === idx || !projects[dragSrcIdx]?.Featured) return;
                    const previousProjects = [...projects];
                    const previousCurrentIdx = state.currentProjectIdx;
                    const [moved] = projects.splice(dragSrcIdx, 1);
                    projects.splice(idx, 0, moved);
                    if (!state.isNew && state.currentProjectIdx !== null) {
                        if (state.currentProjectIdx === dragSrcIdx) {
                            state.currentProjectIdx = idx;
                        } else if (dragSrcIdx < state.currentProjectIdx && idx >= state.currentProjectIdx) {
                            state.currentProjectIdx--;
                        } else if (dragSrcIdx > state.currentProjectIdx && idx <= state.currentProjectIdx) {
                            state.currentProjectIdx++;
                        }
                    }
                    renderProjectList();
                    try {
                        setStatus('Mise à jour de IndexContent.json...');
                        await patchGist({
                            'IndexContent.json': {
                                content: JSON.stringify(state.indexData, null, 4)
                            }
                        });
                        toast('Ordre mis à jour sur IndexContent.json !', 'success');
                    } catch (err) {
                        projects.splice(0, projects.length, ...previousProjects);
                        state.currentProjectIdx = previousCurrentIdx;
                        renderProjectList();
                        setStatus('Échec de la mise à jour de l’ordre.');
                        toast(err.message, 'error');
                    }
                });
            }

            elProjectList.appendChild(li);
        });
    }

    function selectProject(idx) {
        const proj = state.indexData.sections[state.currentSectionIdx].projet[idx];
        state.currentProjectIdx = idx;
        state.originalId = proj.Id;
        state.isNew = false;

        const detail = readDetailForId(proj.Id);
        populateForm(proj, detail);

        elEmptyState.classList.add('hidden');
        elForm.classList.remove('hidden');
        $('btn-delete-project').classList.remove('hidden');
        elEditorTitleInput.value = proj.Titre || proj.Id;
        elEditorSubtitle.textContent = `Fichier Gist : ${proj.Id}.json`;
        renderProjectList();
    }

    function computeNextPlace() {
        const section = state.indexData.sections[state.currentSectionIdx];
        const projects = section?.projet || [];
        return projects.length + 1;
    }

    function computePrevNextForPlace(place) {
        const section = state.indexData.sections[state.currentSectionIdx];
        const projects = section?.projet || [];
        const withPlace = projects.map(p => {
            const d = readDetailForId(p.Id);
            return { Id: p.Id, Nom: d.Nom || p.Titre || p.Id, Place: Number(d.Place) };
        }).filter(x => Number.isFinite(x.Place));

        const lower = withPlace.filter(x => x.Place < place).sort((a, b) => b.Place - a.Place)[0] || null;
        const higher = withPlace.filter(x => x.Place > place).sort((a, b) => a.Place - b.Place)[0] || null;
        return {
            pre: lower ? { Nom: lower.Nom, Id: lower.Id } : null,
            post: higher ? { Nom: higher.Nom, Id: higher.Id } : null
        };
    }

    function syncAutoDetails() {
        const name = elEditorTitleInput.value.trim();
        const color = $('idx-Color').value.trim();
        const place = state.currentPlace || computeNextPlace();
        state.currentPlace = place;
        state.currentName = name;
        state.currentColor = color;
    }

    function startNewProject() {
        state.currentProjectIdx = null;
        state.originalId = null;
        state.isNew = true;

        const nextPlace = computeNextPlace();
        const blankProj = {
            Id: '',
            Illustration: 'Image/Project/',
            Entreprise: 'Image/ISART_logo_square.png',
            Titre: '',
            Color: '0,157,255',
            Font: "'static'",
            Size: '',
            Role: '',
            Genre: '',
            Moteur: 'Unity',
            Etudiant: 1,
            Corp: ''
        };
        const blankDetail = defaultDetail('', '0,157,255');
        blankDetail.Place = nextPlace;
        populateForm(blankProj, blankDetail);

        elEmptyState.classList.add('hidden');
        elForm.classList.remove('hidden');
        $('btn-delete-project').classList.add('hidden');
        elEditorTitleInput.value = '';
        elEditorSubtitle.textContent = `Nouveau projet — Place #${nextPlace} (auto)`;
        syncAutoDetails();
        renderProjectList();
    }

    function extractFirstImagePath(html) {
        const match = String(html || '').match(/<img[^>]+src=["']([^"']+)["']/i);
        if (!match) return '';
        return match[1].replace(/^\.\.\/Image\//i, '').replace(/^Image\//i, '');
    }

    function updateIllustrationPreview(inputId, blobUrl = null) {
        const input = $(inputId);
        const img = $(`${inputId}-preview`);
        if (!input || !img) return;
        const val = input.value.trim();
        if (blobUrl) {
            img.src = blobUrl;
            img.classList.remove('hidden');
        } else if (val) {
            const clean = val.replace(/^\.\.\/Image\//i, '').replace(/^Image\//i, '');
            img.src = /^(https?:|data:|blob:)/i.test(val) ? val : `../Image/${clean}`;
            img.classList.remove('hidden');
        } else {
            img.removeAttribute('src');
            img.classList.add('hidden');
        }
    }

    function populateForm(proj, detail) {
        // IndexContent
        $('idx-Id').value = proj.Id || '';
        elEditorTitleInput.value = proj.Titre || detail.Nom || '';
        $('idx-Role').value = proj.Role || '';
        $('idx-Genre').value = proj.Genre || '';
        $('idx-Moteur').value = proj.Moteur || '';
        $('idx-Color').value = proj.Color || '';
        $('idx-ColorPicker').value = rgbToHex(proj.Color);
        $('idx-Font').value = normalizeFontName(proj.Font);
        applyTitleFont(proj.Font);
        $('idx-Size').value = proj.Size ?? '';
        $('idx-Etudiant').value = proj.Etudiant ?? '';
        $('idx-Corp').value = proj.Corp || '';
        $('idx-Featured').checked = Boolean(proj.Featured);
        $('idx-Illustration').value = proj.Illustration || '';
        $('idx-Entreprise').value = proj.Entreprise || '';

        // Details (auto-computed in state)
        state.currentPlace = Number(detail.Place || computeNextPlace());
        state.currentName = proj.Titre || detail.Nom || '';
        state.currentColor = proj.Color || detail.Color || '';

        const sections = Array.isArray(detail.Section) ? detail.Section : [];
        const ov = sections.find(s => s.Nom === 'Overview')?.Content || sections[0]?.Content || {};
        const ctx = sections.find(s => s.Nom === 'Context')?.Content || sections[1]?.Content || {};
        const ana = sections.find(s => s.Nom === 'Analyse')?.Content || sections[2]?.Content || {};

        $('ov-Trailer').value = ov.Trailer || '';
        $('ov-Logo').value = ov.Logo || '';
        $('ov-Description').value = ov.Description || '';
        $('ov-Genre').value = ov.Genre || '';
        $('ov-Tags').value = ov.Tags || '';
        $('ov-Cible').value = ov.Cible || '';
        $('ov-Moteur').value = (ov.Moteur || '').trim();
        $('ov-Pegi').value = (ov.Pegi || '').trim();

        $('ctx-Illustration').value = ctx.Illustration || '';
        ctxDescBuilder.setHtml(ctx.Description || '');
        const ctxChalRaw = ctx.Challenge || '';
        const ctxIllClean = (ctx.Illustration || '').trim().replace(/^\.\.\/Image\//i, '').replace(/^Image\//i, '');
        const ctxChalCombined = (ctxIllClean && !ctxChalRaw.includes(ctxIllClean))
            ? `<div class="gridBox" style="grid-template-columns: 2fr 1fr; align-items: center;"><div>${ctxChalRaw}</div><img src="../Image/${ctxIllClean}" alt="illustration"></div>`
            : ctxChalRaw;
        ctxChalBuilder.setHtml(ctxChalCombined);

        $('ana-Illustration').value = ana.Illustration || '';
        const anaDescRaw = ana.Description || '';
        const anaIllClean = (ana.Illustration || '').trim().replace(/^\.\.\/Image\//i, '').replace(/^Image\//i, '');
        const anaDescCombined = (anaIllClean && !anaDescRaw.includes(anaIllClean))
            ? `<div class="gridBox" style="grid-template-columns: 1fr 2fr; align-items: center;"><img src="../Image/${anaIllClean}" alt="illustration"><div>${anaDescRaw}</div></div>`
            : anaDescRaw;
        anaDescBuilder.setHtml(anaDescCombined);
    }

    function collectFormData() {
        const id = $('idx-Id').value.trim();
        const title = elEditorTitleInput.value.trim();
        const proj = {
            Id: id,
            Illustration: $('idx-Illustration').value.trim(),
            Entreprise: $('idx-Entreprise').value.trim(),
            Titre: title,
            Color: $('idx-Color').value.trim()
        };

        const fontVal = normalizeFontName($('idx-Font').value);
        if (fontVal) proj.Font = fontVal;

        const sizeVal = $('idx-Size').value.trim();
        if (sizeVal !== '') proj.Size = Number(sizeVal);

        proj.Role = $('idx-Role').value.trim();
        proj.Genre = $('idx-Genre').value.trim();
        proj.Moteur = $('idx-Moteur').value.trim();

        const etuVal = $('idx-Etudiant').value.trim();
        proj.Etudiant = etuVal !== '' ? Number(etuVal) : 1;

        const corpVal = $('idx-Corp').value.trim();
        if (corpVal !== '') proj.Corp = corpVal;

        if ($('idx-Featured').checked) {
            proj.Featured = true;
        } else {
            delete proj.Featured;
        }

        const place = Number(state.currentPlace || computeNextPlace());
        const { pre, post } = computePrevNextForPlace(place);

        const detail = {
            Place: place,
            Nom: title,
            Color: proj.Color
        };

        if (pre) detail.PreSelection = pre;
        if (post) detail.PostSelection = post;

        detail.Section = [
            {
                Nom: 'Overview',
                Content: {
                    Trailer: $('ov-Trailer').value.trim(),
                    Logo: $('ov-Logo').value.trim(),
                    Description: $('ov-Description').value.trim(),
                    Genre: $('ov-Genre').value.trim(),
                    Tags: $('ov-Tags').value.trim(),
                    Cible: $('ov-Cible').value.trim(),
                    Moteur: $('ov-Moteur').value.trim(),
                    Pegi: $('ov-Pegi').value.trim()
                }
            },
            {
                Nom: 'Context',
                Content: {
                    Description: ctxDescBuilder.getHtml(),
                    Challenge: ctxChalBuilder.getHtml(),
                    Illustration: extractFirstImagePath(ctxChalBuilder.getHtml()) || $('ctx-Illustration').value.trim()
                }
            },
            {
                Nom: 'Analyse',
                Content: {
                    Illustration: extractFirstImagePath(anaDescBuilder.getHtml()) || $('ana-Illustration').value.trim(),
                    Description: anaDescBuilder.getHtml()
                }
            }
        ];

        return { proj, detail };
    }

    // Save project to Gist
    async function saveProject(e) {
        e.preventDefault();
        const { proj, detail } = collectFormData();

        if (!proj.Id) {
            toast('L’ID du projet est obligatoire.', 'error');
            return;
        }

        const section = state.indexData.sections[state.currentSectionIdx];
        if (!Array.isArray(section.projet)) section.projet = [];

        if (proj.Featured) {
            const featuredCount = section.projet.filter((p, i) => p.Featured && i !== (state.isNew ? -1 : state.currentProjectIdx)).length;
            if (featuredCount >= 3) {
                toast('Attention : maximum 3 projets à l’affiche par section. Décochez-en un d’abord.', 'warning');
                return;
            }
        }

        if (state.isNew) {
            section.projet.push(proj);
            state.currentProjectIdx = section.projet.length - 1;
        } else {
            section.projet[state.currentProjectIdx] = proj;
        }

        const filesPayload = {
            'IndexContent.json': {
                content: JSON.stringify(state.indexData, null, 4)
            },
            [`${proj.Id}.json`]: {
                content: JSON.stringify(detail, null, 4)
            }
        };

        // If renamed ID, delete old file on Gist
        if (!state.isNew && state.originalId && state.originalId !== proj.Id) {
            filesPayload[`${state.originalId}.json`] = null;
        }

        try {
            setStatus('Enregistrement sur le Gist...');
            await patchGist(filesPayload);
            state.originalId = proj.Id;
            state.isNew = false;
            elEditorTitleInput.value = proj.Titre || proj.Id;
            elEditorSubtitle.textContent = `Fichier Gist : ${proj.Id}.json`;
            $('btn-delete-project').classList.remove('hidden');
            renderProjectList();
            toast(`Projet "${proj.Titre || proj.Id}" enregistré sur le Gist !`, 'success');
        } catch (err) {
            toast(err.message, 'error');
            setStatus('Échec de l’enregistrement.');
        }
    }

    // Delete project from Gist
    async function deleteProject() {
        if (state.isNew || state.currentProjectIdx === null) return;
        const proj = state.indexData.sections[state.currentSectionIdx].projet[state.currentProjectIdx];
        const ok = confirm(`Supprimer définitivement "${proj.Titre || proj.Id}" et le fichier ${proj.Id}.json sur le Gist ?`);
        if (!ok) return;

        const section = state.indexData.sections[state.currentSectionIdx];
        section.projet.splice(state.currentProjectIdx, 1);

        const filesPayload = {
            'IndexContent.json': {
                content: JSON.stringify(state.indexData, null, 4)
            },
            [`${proj.Id}.json`]: null
        };

        try {
            setStatus('Suppression sur le Gist...');
            await patchGist(filesPayload);
            state.currentProjectIdx = null;
            state.originalId = null;
            elForm.classList.add('hidden');
            elEmptyState.classList.remove('hidden');
            renderProjectList();
            toast(`Projet "${proj.Id}" supprimé du Gist.`, 'success');
        } catch (err) {
            toast(err.message, 'error');
            setStatus('Échec de la suppression.');
        }
    }

    // Local Image/ folder via File System Access API
    async function pickImageDirectory() {
        if (!window.showDirectoryPicker) {
            toast('Votre navigateur ne supporte pas l’enregistrement direct dans un dossier (utilisez Chrome ou Edge).', 'warning');
            return;
        }
        try {
            state.imageDirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
            elDirStatus.textContent = state.imageDirHandle.name;
            toast(`Dossier "${state.imageDirHandle.name}" lié ! Les images choisies y seront enregistrées.`, 'success');
        } catch (err) {
            if (err.name !== 'AbortError') {
                toast('Impossible d’ouvrir le dossier : ' + err.message, 'error');
            }
        }
    }

    async function saveImageToLocalFolder(file, subfolder) {
        if (!state.imageDirHandle) {
            toast('Dossier Image/ non lié — téléchargement de secours ou liez-le en haut.', 'warning');
            return false;
        }
        let dir = state.imageDirHandle;
        if (subfolder) {
            const parts = subfolder.split('/').filter(Boolean);
            for (const part of parts) {
                dir = await dir.getDirectoryHandle(part, { create: true });
            }
        }
        const fileHandle = await dir.getFileHandle(file.name, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(file);
        await writable.close();
        return true;
    }

    // Modals
    function openModal(id) {
        $(id).classList.remove('hidden');
    }

    function closeModal(id) {
        $(id).classList.add('hidden');
    }

    // Wire events
    document.querySelectorAll('.tab').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
            document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
            btn.classList.add('active');
            $(btn.dataset.tab).classList.add('active');
        });
    });

    document.querySelectorAll('[data-close]').forEach(btn => {
        btn.addEventListener('click', () => closeModal(btn.dataset.close));
    });

    $('idx-ColorPicker').addEventListener('input', (e) => {
        $('idx-Color').value = hexToRgb(e.target.value);
        syncAutoDetails();
    });

    $('idx-Color').addEventListener('input', (e) => {
        $('idx-ColorPicker').value = rgbToHex(e.target.value);
        syncAutoDetails();
    });

    elEditorTitleInput.addEventListener('input', syncAutoDetails);

    $('idx-Font').addEventListener('change', (e) => {
        const fontVal = normalizeFontName(e.target.value);
        applyTitleFont(fontVal);
        const activeTitleSpan = elProjectList.querySelector('.project-item.active .project-item-title > span:nth-child(2)');
        if (activeTitleSpan) {
            activeTitleSpan.style.fontFamily = fontVal ? `'${fontVal}', Arial, sans-serif` : '';
        }
    });

    ['ctx-Illustration', 'ana-Illustration'].forEach(id => {
        $(id).addEventListener('input', () => updateIllustrationPreview(id));
    });

    $('btn-pick-dir').addEventListener('click', pickImageDirectory);
    $('btn-settings').addEventListener('click', () => {
        $('cfg-gist-id').value = state.gistId;
        $('cfg-token').value = state.token;
        openModal('modal-settings');
    });

    $('btn-save-settings').addEventListener('click', () => {
        const nextGistId = $('cfg-gist-id').value.trim() || DEFAULT_GIST_ID;
        if (nextGistId !== state.gistId) {
            state.gistSynced = false;
        }
        state.gistId = nextGistId;
        state.token = $('cfg-token').value.trim();
        localStorage.setItem(STORAGE_GIST_ID, state.gistId);
        localStorage.setItem(STORAGE_TOKEN, state.token);
        updateSyncBadge();
        closeModal('modal-settings');
        loadGist();
    });

    $('btn-reload').addEventListener('click', loadGist);
    $('btn-add-project').addEventListener('click', startNewProject);
    $('btn-delete-project').addEventListener('click', deleteProject);
    elForm.addEventListener('submit', saveProject);

    $('btn-add-section').addEventListener('click', () => {
        const nom = prompt('Nom de la nouvelle section (ex: Pro, Perso, Etudiant) :');
        if (!nom) return;
        state.indexData.sections.unshift({ nom: nom.trim(), projet: [] });
        state.currentSectionIdx = 0;
        renderSections();
        renderProjectList();
        toast(`Section "${nom.trim()}" ajoutée en haut (pensez à enregistrer un projet pour pousser sur le Gist).`, 'info');
    });

    elSectionSelect.addEventListener('change', (e) => {
        state.currentSectionIdx = Number(e.target.value);
        state.currentProjectIdx = null;
        elForm.classList.add('hidden');
        elEmptyState.classList.remove('hidden');
        renderSections();
        renderProjectList();
    });

    $('section-highlight').addEventListener('change', async (e) => {
        const isChecked = e.target.checked;
        const previousOrder = [...state.indexData.sections];
        const previousFlags = state.indexData.sections.map(sec => Boolean(sec.Highlight));
        const previousIdx = state.currentSectionIdx;
        const targetSec = state.indexData.sections[state.currentSectionIdx];

        state.indexData.sections.forEach((sec, idx) => {
            if (idx === state.currentSectionIdx && isChecked) {
                sec.Highlight = true;
            } else {
                delete sec.Highlight;
            }
        });

        if (isChecked && state.currentSectionIdx > 0) {
            state.indexData.sections.splice(state.currentSectionIdx, 1);
            state.indexData.sections.unshift(targetSec);
            state.currentSectionIdx = 0;
        }

        renderSections();
        try {
            setStatus('Mise à jour de la section mise en avant...');
            await patchGist({
                'IndexContent.json': {
                    content: JSON.stringify(state.indexData, null, 4)
                }
            });
            const secName = targetSec?.nom || 'Section';
            toast(
                isChecked
                    ? `Section "${secName}" placée en premier et définie en Over sur IndexContent.json !`
                    : `Section "${secName}" retirée de la mise en avant.`,
                'success'
            );
        } catch (err) {
            state.indexData.sections = previousOrder;
            state.indexData.sections.forEach((sec, idx) => {
                if (previousFlags[idx]) {
                    sec.Highlight = true;
                } else {
                    delete sec.Highlight;
                }
            });
            state.currentSectionIdx = previousIdx;
            renderSections();
            setStatus('Échec de la mise à jour de la section.');
            toast(err.message, 'error');
        }
    });

    $('btn-preview-json').addEventListener('click', () => {
        const { proj, detail } = collectFormData();
        $('preview-index-json').textContent = JSON.stringify(proj, null, 4);
        $('preview-detail-title').textContent = `${proj.Id || 'Nouveau'}.json`;
        $('preview-detail-json').textContent = JSON.stringify(detail, null, 4);
        openModal('modal-json');
    });

    // Image file pickers
    document.querySelectorAll('input[type="file"][data-target]').forEach(input => {
        input.addEventListener('change', async () => {
            const file = input.files?.[0];
            if (!file) return;
            const targetId = input.dataset.target;
            const subfolder = input.dataset.subfolder || '';
            const prefix = input.dataset.prefix || '';

            $(targetId).value = `${prefix}${file.name}`;
            if (targetId === 'ctx-Illustration' || targetId === 'ana-Illustration') {
                updateIllustrationPreview(targetId, URL.createObjectURL(file));
            }

            try {
                const saved = await saveImageToLocalFolder(file, subfolder);
                if (saved) {
                    const dest = subfolder ? `${state.imageDirHandle.name}/${subfolder}/${file.name}` : `${state.imageDirHandle.name}/${file.name}`;
                    toast(`Image enregistrée dans ${dest} (prête pour git push).`, 'success');
                }
            } catch (err) {
                toast('Erreur lors de l’enregistrement local de l’image : ' + err.message, 'error');
            }
            input.value = '';
        });
    });

    // Init
    const stateDropdown = $('state-dropdown');
    const stateCurrentBtn = $('state-current-btn');
    const stateMenu = $('state-menu');
    if (stateCurrentBtn && stateMenu) {
        stateCurrentBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const isHidden = stateMenu.classList.toggle('hidden');
            stateCurrentBtn.setAttribute('aria-expanded', isHidden ? 'false' : 'true');
        });
        document.addEventListener('click', (e) => {
            if (stateDropdown && !stateDropdown.contains(e.target)) {
                stateMenu.classList.add('hidden');
                stateCurrentBtn.setAttribute('aria-expanded', 'false');
            }
        });
    }
    renderStateSelector();
    updateSyncBadge();
    loadGist();
})();
