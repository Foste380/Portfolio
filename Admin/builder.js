(() => {
    const MAX_COLS = 3;

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }

    function escapeAttr(str) {
        return escapeHtml(str).replace(/"/g, '&quot;');
    }

    function textToHtmlParagraph(text) {
        const lines = String(text || '').split('\n');
        return `<p>${lines.map(escapeHtml).join('<br>')}</p>`;
    }

    function htmlParagraphToText(el) {
        let out = '';
        el.childNodes.forEach(node => {
            if (node.nodeType === Node.TEXT_NODE) {
                out += node.textContent;
            } else if (node.nodeName === 'BR') {
                out += '\n';
            } else {
                out += node.textContent;
            }
        });
        return out;
    }

    function parseGridWeights(styleStr, count) {
        const match = String(styleStr || '').match(/grid-template-columns\s*:\s*([^;]+)/i);
        if (!match) return Array(count).fill(Math.round(100 / Math.max(1, count)));
        const tokens = match[1].trim().split(/\s+/).filter(Boolean);
        const nums = tokens.map(t => {
            const n = parseFloat(t);
            return Number.isFinite(n) && n > 0 ? n : 1;
        });
        while (nums.length < count) nums.push(1);
        return nums.slice(0, count);
    }

    function normalizeImagePath(src) {
        if (!src) return '';
        return src.replace(/^\.\.\/Image\//i, '').replace(/^Image\//i, '');
    }

    function imagePreviewSrc(pathOrName, blobUrl) {
        if (blobUrl) return blobUrl;
        if (!pathOrName) return '';
        if (/^(https?:|data:|blob:)/i.test(pathOrName)) return pathOrName;
        const clean = normalizeImagePath(pathOrName);
        return `../Image/${clean}`;
    }

    function makeBlock(type, content = '', blobUrl = null) {
        return { type, content, blobUrl };
    }

    function makeCol(blocks, weight = 50) {
        return { weight, blocks };
    }

    // Parse a DOM node (column content inside a gridBox or standalone) into an array of blocks
    function parseNodeToBlocks(node) {
        const blocks = [];

        function walk(el) {
            if (el.nodeType === Node.TEXT_NODE) {
                const t = el.textContent.trim();
                if (t) blocks.push(makeBlock('text', t));
                return;
            }
            if (el.nodeType !== Node.ELEMENT_NODE) return;

            const tag = el.nodeName;
            if (tag === 'IMG') {
                blocks.push(makeBlock('image', normalizeImagePath(el.getAttribute('src') || '')));
                return;
            }
            if (tag === 'VIDEO') {
                blocks.push(makeBlock('video', el.getAttribute('src') || ''));
                return;
            }
            if (tag === 'P') {
                if (el.querySelector('img, video')) {
                    let textBuf = '';
                    const flush = () => {
                        const clean = textBuf.trim();
                        if (clean) blocks.push(makeBlock('text', clean));
                        textBuf = '';
                    };
                    el.childNodes.forEach(ch => {
                        if (ch.nodeName === 'IMG' || ch.nodeName === 'VIDEO') {
                            flush();
                            walk(ch);
                        } else if (ch.nodeName === 'BR') {
                            textBuf += '\n';
                        } else {
                            textBuf += ch.textContent;
                        }
                    });
                    flush();
                } else {
                    const txt = htmlParagraphToText(el);
                    if (txt.trim() !== '') {
                        blocks.push(makeBlock('text', txt));
                    }
                }
                return;
            }
            // DIV or other container: recurse through children so text + image + video are all kept in order
            if (el.children.length > 0 || el.querySelector('img, video, p')) {
                Array.from(el.childNodes).forEach(walk);
            } else {
                const t = (el.textContent || '').trim();
                if (t) blocks.push(makeBlock('text', t));
            }
        }

        walk(node);
        return blocks;
    }

    // Parse full HTML string into rows: Array<Array<Col>>
    function parseHtmlToRows(html) {
        const raw = String(html || '').trim();
        if (!raw) return [];

        const doc = new DOMParser().parseFromString(`<div>${raw}</div>`, 'text/html');
        const root = doc.body.firstElementChild;
        if (!root) return [];

        const rows = [];
        let pendingBlocks = [];

        function flushPending() {
            if (pendingBlocks.length > 0) {
                rows.push([makeCol(pendingBlocks, 100)]);
                pendingBlocks = [];
            }
        }

        function pushFromContainer(container) {
            Array.from(container.childNodes).forEach(node => {
                if (node.nodeType === Node.TEXT_NODE) {
                    const t = node.textContent.trim();
                    if (t) pendingBlocks.push(makeBlock('text', t));
                    return;
                }
                if (node.nodeType !== Node.ELEMENT_NODE) return;

                if (node.classList.contains('gridBox')) {
                    flushPending();
                    const children = Array.from(node.children).slice(0, MAX_COLS);
                    if (children.length === 0) return;
                    const weights = parseGridWeights(node.getAttribute('style'), children.length);
                    const cols = children.map((child, i) => {
                        const blks = parseNodeToBlocks(child);
                        return makeCol(blks.length > 0 ? blks : [makeBlock('text', '')], weights[i]);
                    });
                    rows.push(cols);
                } else if (node.nodeName === 'DIV' && (node.querySelector('.gridBox') || node.children.length > 1 || node.querySelector('img, video'))) {
                    pushFromContainer(node);
                } else {
                    const blks = parseNodeToBlocks(node);
                    blks.forEach(b => pendingBlocks.push(b));
                }
            });
        }

        pushFromContainer(root);
        flushPending();
        return rows;
    }

    function compileBlockHtml(block) {
        if (block.type === 'image') {
            const src = block.content
                ? (/^(https?:|data:|blob:)/i.test(block.content) ? block.content : `../Image/${normalizeImagePath(block.content)}`)
                : '';
            return `<img src="${escapeAttr(src)}" alt="illustration" style="width: 100%; height: auto; object-fit: cover;">`;
        }
        if (block.type === 'video') {
            return `<video src="${escapeAttr(block.content || '')}" autoplay loop muted playsinline style="width: 100%; height: auto;"></video>`;
        }
        const paragraphs = String(block.content || '').split(/\n{2,}/);
        return paragraphs.map(textToHtmlParagraph).join('');
    }

    function compileRowsToHtml(rows) {
        return rows
            .filter(cols => cols.length > 0)
            .map(cols => {
                if (cols.length === 1) {
                    return cols[0].blocks.map(compileBlockHtml).join('');
                }
                const gridCols = cols.map(c => `${Math.max(1, Number(c.weight) || 1)}fr`).join(' ');
                const inner = cols.map(c => {
                    if (c.blocks.length === 1 && (c.blocks[0].type === 'image' || c.blocks[0].type === 'video')) {
                        return compileBlockHtml(c.blocks[0]);
                    }
                    return `<div>${c.blocks.map(compileBlockHtml).join('')}</div>`;
                }).join('');
                return `<div class="gridBox" style="grid-template-columns: ${gridCols}; align-items: center;">${inner}</div>`;
            })
            .join('');
    }

    function createBlockBuilder({ container, textarea, saveLocalImage, toast }) {
        let rows = [];
        let openPickerKey = null;
        let rawVisible = false;

        function syncTextarea() {
            textarea.value = compileRowsToHtml(rows);
        }

        function renderPickerMenu(onSelect) {
            const menu = document.createElement('div');
            menu.className = 'bb-type-menu';
            [
                { type: 'text', label: 'Texte' },
                { type: 'image', label: 'Image' },
                { type: 'video', label: 'Vidéo' }
            ].forEach(opt => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'btn btn-secondary btn-sm';
                btn.textContent = opt.label;
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    openPickerKey = null;
                    onSelect(opt.type);
                });
                menu.appendChild(btn);
            });
            return menu;
        }

        function createBlockEl(block, rowIdx, colIdx, blockIdx) {
            const card = document.createElement('div');
            card.className = `bb-block bb-block-${block.type}`;

            const header = document.createElement('div');
            header.className = 'bb-block-header';
            const typeLabel = block.type === 'text' ? 'Texte' : (block.type === 'image' ? 'Image' : 'Vidéo');
            const badge = document.createElement('span');
            badge.className = 'bb-block-type';
            badge.textContent = typeLabel;

            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'bb-del-btn';
            delBtn.title = 'Supprimer ce bloc';
            delBtn.textContent = '×';
            delBtn.addEventListener('click', () => {
                rows[rowIdx][colIdx].blocks.splice(blockIdx, 1);
                if (rows[rowIdx][colIdx].blocks.length === 0) {
                    rows[rowIdx].splice(colIdx, 1);
                }
                if (rows[rowIdx].length === 0) {
                    rows.splice(rowIdx, 1);
                }
                syncTextarea();
                render();
            });

            header.appendChild(badge);
            header.appendChild(delBtn);
            card.appendChild(header);

            const body = document.createElement('div');
            body.className = 'bb-block-body';

            if (block.type === 'text') {
                const ta = document.createElement('textarea');
                ta.className = 'bb-text-input';
                ta.rows = Math.max(2, Math.min(12, String(block.content || '').split('\n').length + 1));
                ta.placeholder = 'Écrivez votre texte ici...';
                ta.value = block.content || '';
                ta.addEventListener('input', () => {
                    block.content = ta.value;
                    syncTextarea();
                });
                body.appendChild(ta);
            } else if (block.type === 'image') {
                const previewUrl = imagePreviewSrc(block.content, block.blobUrl);
                if (previewUrl) {
                    const img = document.createElement('img');
                    img.className = 'bb-media-preview';
                    img.src = previewUrl;
                    img.alt = 'Aperçu';
                    body.appendChild(img);
                } else {
                    const ph = document.createElement('div');
                    ph.className = 'bb-media-placeholder';
                    ph.textContent = 'Aucune image sélectionnée';
                    body.appendChild(ph);
                }

                const pickerRow = document.createElement('div');
                pickerRow.className = 'image-picker-row';

                const pathInput = document.createElement('input');
                pathInput.type = 'text';
                pathInput.placeholder = 'nom_image.png';
                pathInput.value = block.content || '';
                pathInput.addEventListener('change', () => {
                    block.content = normalizeImagePath(pathInput.value.trim());
                    block.blobUrl = null;
                    syncTextarea();
                    render();
                });

                const fileLabel = document.createElement('label');
                fileLabel.className = 'btn btn-secondary btn-sm file-btn';
                fileLabel.textContent = 'Choisir';
                const fileInput = document.createElement('input');
                fileInput.type = 'file';
                fileInput.accept = 'image/*';
                fileInput.addEventListener('change', async () => {
                    const file = fileInput.files?.[0];
                    if (!file) return;
                    block.content = file.name;
                    block.blobUrl = URL.createObjectURL(file);
                    try {
                        if (saveLocalImage) {
                            const saved = await saveLocalImage(file, '');
                            if (saved && toast) {
                                toast(`Image "${file.name}" enregistrée dans le dossier Image/ local.`, 'success');
                            }
                        }
                    } catch (err) {
                        if (toast) toast('Erreur enregistrement image : ' + err.message, 'error');
                    }
                    syncTextarea();
                    render();
                });
                fileLabel.appendChild(fileInput);

                pickerRow.appendChild(pathInput);
                pickerRow.appendChild(fileLabel);
                body.appendChild(pickerRow);
            } else if (block.type === 'video') {
                if (block.content) {
                    const vid = document.createElement('video');
                    vid.className = 'bb-media-preview';
                    vid.src = block.content;
                    vid.controls = true;
                    vid.muted = true;
                    vid.playsInline = true;
                    body.appendChild(vid);
                } else {
                    const ph = document.createElement('div');
                    ph.className = 'bb-media-placeholder';
                    ph.textContent = 'Collez le lien de la vidéo ci-dessous';
                    body.appendChild(ph);
                }

                const urlInput = document.createElement('input');
                urlInput.type = 'url';
                urlInput.placeholder = 'https://.../video.mp4';
                urlInput.value = block.content || '';
                urlInput.addEventListener('change', () => {
                    block.content = urlInput.value.trim();
                    syncTextarea();
                    render();
                });
                body.appendChild(urlInput);
            }

            card.appendChild(body);
            return card;
        }

        function createColEl(col, rowIdx, colIdx, rowLen) {
            const colEl = document.createElement('div');
            colEl.className = 'bb-col';

            // Side + buttons to add columns left/right (max 3 cols per row)
            if (rowLen < MAX_COLS) {
                const leftKey = `${rowIdx}-${colIdx}-left`;
                const addLeft = document.createElement('button');
                addLeft.type = 'button';
                addLeft.className = 'bb-side-add bb-side-left';
                addLeft.title = 'Ajouter une colonne à gauche';
                addLeft.textContent = '+';
                addLeft.addEventListener('click', (e) => {
                    e.stopPropagation();
                    openPickerKey = openPickerKey === leftKey ? null : leftKey;
                    render();
                });
                colEl.appendChild(addLeft);

                if (openPickerKey === leftKey) {
                    const menu = renderPickerMenu((type) => {
                        rows[rowIdx].splice(colIdx, 0, makeCol([makeBlock(type)], 50));
                        syncTextarea();
                        render();
                    });
                    menu.classList.add('bb-menu-left');
                    colEl.appendChild(menu);
                }

                const rightKey = `${rowIdx}-${colIdx}-right`;
                const addRight = document.createElement('button');
                addRight.type = 'button';
                addRight.className = 'bb-side-add bb-side-right';
                addRight.title = 'Ajouter une colonne à droite';
                addRight.textContent = '+';
                addRight.addEventListener('click', (e) => {
                    e.stopPropagation();
                    openPickerKey = openPickerKey === rightKey ? null : rightKey;
                    render();
                });
                colEl.appendChild(addRight);

                if (openPickerKey === rightKey) {
                    const menu = renderPickerMenu((type) => {
                        rows[rowIdx].splice(colIdx + 1, 0, makeCol([makeBlock(type)], 50));
                        syncTextarea();
                        render();
                    });
                    menu.classList.add('bb-menu-right');
                    colEl.appendChild(menu);
                }
            }

            // Column proportion input when multi-column
            if (rowLen > 1) {
                const colHead = document.createElement('div');
                colHead.className = 'bb-col-header';
                const lbl = document.createElement('span');
                lbl.className = 'bb-col-label';
                lbl.textContent = `Col. ${colIdx + 1}`;

                const weightInput = document.createElement('input');
                weightInput.type = 'number';
                weightInput.min = '1';
                weightInput.max = '100';
                weightInput.value = col.weight || 50;
                weightInput.className = 'bb-weight-input';
                weightInput.title = 'Largeur relative de la colonne (ex: 50 / 50 ou 60 / 40)';
                weightInput.addEventListener('input', () => {
                    col.weight = Math.max(1, parseInt(weightInput.value, 10) || 1);
                    const grid = colEl.parentElement;
                    if (grid) {
                        grid.style.gridTemplateColumns = rows[rowIdx].map(c => `${Math.max(1, Number(c.weight) || 1)}fr`).join(' ');
                    }
                    syncTextarea();
                });

                colHead.appendChild(lbl);
                colHead.appendChild(weightInput);
                colEl.appendChild(colHead);
            }

            // Stacked blocks inside this column
            const stack = document.createElement('div');
            stack.className = 'bb-col-stack';
            col.blocks.forEach((block, blockIdx) => {
                stack.appendChild(createBlockEl(block, rowIdx, colIdx, blockIdx));
            });
            colEl.appendChild(stack);

            // Button to stack another block vertically inside THIS column
            const colAddKey = `${rowIdx}-${colIdx}-stack`;
            const stackAddBar = document.createElement('div');
            stackAddBar.className = 'bb-col-add-bar';
            const stackAddBtn = document.createElement('button');
            stackAddBtn.type = 'button';
            stackAddBtn.className = 'bb-col-add-btn';
            stackAddBtn.title = 'Empiler un élément en dessous dans cette colonne';
            stackAddBtn.textContent = '+ En dessous';
            stackAddBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                openPickerKey = openPickerKey === colAddKey ? null : colAddKey;
                render();
            });
            stackAddBar.appendChild(stackAddBtn);

            if (openPickerKey === colAddKey) {
                stackAddBar.appendChild(renderPickerMenu((type) => {
                    rows[rowIdx][colIdx].blocks.push(makeBlock(type));
                    syncTextarea();
                    render();
                }));
            }

            colEl.appendChild(stackAddBar);
            return colEl;
        }

        function render() {
            container.innerHTML = '';

            // Topbar: raw HTML toggle
            const topBar = document.createElement('div');
            topBar.className = 'bb-topbar';
            const toggleRaw = document.createElement('button');
            toggleRaw.type = 'button';
            toggleRaw.className = 'btn btn-secondary btn-sm';
            toggleRaw.textContent = rawVisible ? 'Masquer HTML' : '{ } Voir HTML';
            toggleRaw.addEventListener('click', () => {
                rawVisible = !rawVisible;
                textarea.classList.toggle('hidden', !rawVisible);
                render();
            });
            topBar.appendChild(toggleRaw);
            container.appendChild(topBar);

            // Rows
            const rowsWrap = document.createElement('div');
            rowsWrap.className = 'bb-rows';

            rows.forEach((cols, rowIdx) => {
                const rowEl = document.createElement('div');
                rowEl.className = 'bb-row';

                if (cols.length > 1) {
                    const presetsBar = document.createElement('div');
                    presetsBar.className = 'bb-presets';
                    const presets = cols.length === 2
                        ? [[50, 50], [70, 30], [30, 70], [60, 40], [40, 60]]
                        : [[33, 33, 33], [50, 25, 25], [25, 50, 25], [25, 25, 50]];
                    presets.forEach(p => {
                        const btn = document.createElement('button');
                        btn.type = 'button';
                        btn.className = 'bb-preset-btn';
                        btn.textContent = p.join('/');
                        btn.addEventListener('click', () => {
                            p.forEach((w, i) => { cols[i].weight = w; });
                            syncTextarea();
                            render();
                        });
                        presetsBar.appendChild(btn);
                    });
                    rowEl.appendChild(presetsBar);
                }

                const grid = document.createElement('div');
                grid.className = 'bb-row-grid';
                grid.style.gridTemplateColumns = cols.map(c => `${Math.max(1, Number(c.weight) || 1)}fr`).join(' ');

                cols.forEach((col, colIdx) => {
                    grid.appendChild(createColEl(col, rowIdx, colIdx, cols.length));
                });

                rowEl.appendChild(grid);
                rowsWrap.appendChild(rowEl);
            });

            container.appendChild(rowsWrap);

            // Bottom "+" button to add a new full-width row below
            const addBar = document.createElement('div');
            addBar.className = 'bb-add-row-bar';
            const addBtn = document.createElement('button');
            addBtn.type = 'button';
            addBtn.className = 'btn btn-secondary btn-sm bb-add-row-btn';
            addBtn.textContent = '+ Nouvelle ligne';
            addBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                openPickerKey = openPickerKey === 'bottom' ? null : 'bottom';
                render();
            });
            addBar.appendChild(addBtn);

            if (openPickerKey === 'bottom') {
                addBar.appendChild(renderPickerMenu((type) => {
                    rows.push([makeCol([makeBlock(type)], 100)]);
                    syncTextarea();
                    render();
                }));
            }

            container.appendChild(addBar);
        }

        textarea.addEventListener('change', () => {
            if (rawVisible) {
                rows = parseHtmlToRows(textarea.value);
                render();
            }
        });

        document.addEventListener('click', () => {
            if (openPickerKey !== null) {
                openPickerKey = null;
                render();
            }
        });

        textarea.classList.add('hidden');
        render();

        return {
            setHtml(html) {
                rows = parseHtmlToRows(html);
                syncTextarea();
                render();
            },
            getHtml() {
                syncTextarea();
                return textarea.value;
            }
        };
    }

    window.createBlockBuilder = createBlockBuilder;
})();
