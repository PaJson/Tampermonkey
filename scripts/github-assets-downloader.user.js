// ==UserScript==
// @name         GitHub Assets Downloader
// @namespace    http://tampermonkey.net/
// @version      2.3
// @updateURL    https://raw.githubusercontent.com/PaJson/Tampermonkey/main/scripts/github-assets-downloader.user.js
// @downloadURL  https://raw.githubusercontent.com/PaJson/Tampermonkey/main/scripts/github-assets-downloader.user.js
// @description  Download all GitHub assets from a release page and verify the download count (Windows sanitized)
// @author       PaJson
// @match        https://github.com/*/releases/*
// @match        https://github.com/*/releases/tag/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=github.com
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    // --- CONFIGURATION ---
    const CONFIG = {
        DOWNLOAD_DELAY_MS: 1250,
        FOLDER_FORMAT: "{date}, {name}, {tag}, {commit}"
    };

    // --- HELPERS ---
    function buildFolderName(template, vars) {
        let folder = template;
        for (const k in vars) {
            const safeVal = vars[k] ? String(vars[k]).replace(/:/g, '-').replace(/[/\\]/g, '_').replace(/[<>"|?*]/g, '_').trim() : '';
            folder = folder.replace(new RegExp(`\\{${k}\\}`, 'g'), safeVal);
        }
        return folder.split(',').map(s => s.trim()).filter(s => s.length > 0).join(', ');
    }

    // --- SHARED PANEL (identical in every script with a panel; change them all together) ---
    const COLORS = { blue: '#0072B2', gray: '#6e7781', orange: '#E69F00' };

    async function downloadSequentially(links, updateCallback) {
        let downloaded = 0;
        for (const link of links) {
            const a = document.createElement('a');
            a.href = link.href;
            a.download = '';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            downloaded++;
            if (updateCallback) updateCallback(downloaded);
            await new Promise(resolve => setTimeout(resolve, CONFIG.DOWNLOAD_DELAY_MS));
        }
        return downloaded;
    }

    function styleControl(el, background, color, border) {
        Object.assign(el.style, {
            margin: '0', padding: '4px 10px', height: '28px', boxSizing: 'border-box',
            fontSize: '12px', lineHeight: '18px', fontWeight: 'normal',
            border: `1px solid ${border}`, borderRadius: '6px',
            backgroundColor: background, color: color
        });
    }

    // getExpected is for pages that state their own asset count; otherwise the links are counted.
    function createControlPanel(folderName, getLinks, getExpected = () => getLinks().length) {
        const panel = document.createElement('div');
        Object.assign(panel.style, { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' });
        panel.addEventListener('click', e => e.stopPropagation());
        panel.addEventListener('mousedown', e => e.stopPropagation());

        const input = document.createElement('input');
        input.type = 'text';
        input.value = folderName;
        input.readOnly = true;
        styleControl(input, '#ffffff', '#1f2328', '#d0d7de');
        input.style.fontFamily = 'monospace';
        input.style.width = `calc(${folderName.length}ch + 24px)`;
        input.style.maxWidth = '100%';
        input.addEventListener('click', () => input.select());

        const makeButton = () => {
            const button = document.createElement('button');
            button.type = 'button';
            styleControl(button, '#f6f8fa', '#1f2328', '#d0d7de');
            button.style.cursor = 'pointer';
            button.style.whiteSpace = 'nowrap';
            return button;
        };

        const copyBtn = makeButton();
        copyBtn.textContent = '📋 Copy';
        copyBtn.addEventListener('click', e => {
            e.preventDefault();
            if (typeof GM_setClipboard !== 'undefined') GM_setClipboard(input.value);
            else navigator.clipboard.writeText(input.value);
            copyBtn.textContent = '✓ Copied';
            setTimeout(() => { copyBtn.textContent = '📋 Copy'; }, 1500);
        });

        const dlBtn = makeButton();
        // Write only on change: the page observers would otherwise see their own update forever.
        const show = (label, background, color = '#ffffff') => {
            if (dlBtn.textContent !== label) dlBtn.textContent = label;
            styleControl(dlBtn, background, color, background);
        };

        let started = false;
        let busy = false;
        panel.refresh = () => {
            if (started) return;
            const count = getExpected();
            const label = `⬇ Download All (${count})`;
            if (dlBtn.textContent !== label) show(label, COLORS.blue);
        };

        dlBtn.addEventListener('click', async e => {
            e.preventDefault();
            if (busy) return;
            const links = getLinks();
            if (links.length === 0) {
                alert('No downloadable files found.');
                return;
            }
            const expected = getExpected();
            started = busy = true;
            show(`⏳ 0/${expected}`, COLORS.gray);
            const done = await downloadSequentially(links, current => show(`⏳ ${current}/${expected}`, COLORS.gray));
            busy = false;
            if (done === expected) show(`✓ Done ${done}/${expected}`, COLORS.blue);
            else show(`⚠ ${done}/${expected}`, COLORS.orange, '#000000');
        });

        panel.append(input, copyBtn, dlBtn);
        panel.refresh();
        return panel;
    }

    // --- METADATA EXTRACTION ---
    function extractMetadata() {
        const timeElem = document.querySelector('relative-time');
        const nameElem = document.querySelector('h1.tmp-mr-3.d-inline');
        const tagElem = document.querySelector("a[href*='/tree/'] .ml-1");
        const commitElem = document.querySelector("code.f5.ml-1");

        const rawDate = timeElem?.getAttribute('datetime') || '';
        let formattedDate = 'unknown-date';

        if (rawDate) {
            const dateObj = new Date(rawDate);
            const pad = n => String(n).padStart(2, '0');
            formattedDate = `${dateObj.getFullYear()}-${pad(dateObj.getMonth() + 1)}-${pad(dateObj.getDate())}_${pad(dateObj.getHours())}-${pad(dateObj.getMinutes())}`;
        }

        return {
            date: formattedDate,
            name: nameElem?.textContent.trim() || 'unknown-name',
            tag: tagElem?.textContent.trim() || 'unknown-tag',
            commit: commitElem?.textContent.trim() || 'unknown-commit'
        };
    }

    // --- CORE LOGIC ---
    function processPageContent() {
        const existing = document.querySelector('#github-userscript-panel');
        if (existing) {
            existing.refresh(); // GitHub can load the asset list after the panel is drawn
            return;
        }

        const assetContainers = document.querySelectorAll('.release-main-section, .Box--condensed');
        if (assetContainers.length === 0) return;
        const container = assetContainers[0];

        const vars = extractMetadata();
        const folderName = buildFolderName(CONFIG.FOLDER_FORMAT, vars);
        const getLinks = () => Array.from(document.querySelectorAll('.Box--condensed a[href]'));
        const getExpected = () => {
            const counter = document.querySelector('summary[role="button"] span.Counter');
            return counter ? parseInt(counter.textContent.trim(), 10) : getLinks().length;
        };

        const panel = createControlPanel(folderName, getLinks, getExpected);
        panel.id = 'github-userscript-panel';
        panel.style.justifyContent = 'flex-end';
        panel.style.marginTop = '12px';
        container.insertBefore(panel, container.firstChild);
    }

    // --- INITIALIZATION ---
    const observer = new MutationObserver(() => {
        if (window.location.href.includes('/releases')) {
            processPageContent();
        }
    });
    observer.observe(document.body, { childList: true, subtree: true });
})();
