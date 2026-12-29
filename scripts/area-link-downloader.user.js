// ==UserScript==
// @name         Area Link Downloader
// @namespace    http://tampermonkey.net
// @version      1.5
// @updateURL    https://raw.githubusercontent.com/PaJson/Tampermonkey/main/scripts/area-link-downloader.user.js
// @downloadURL  https://raw.githubusercontent.com/PaJson/Tampermonkey/main/scripts/area-link-downloader.user.js
// @description  Precision extraction using pixel-mapping to capture deep-nested download links
// @match        *://*/*
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    // --- CONFIGURATION ---
    const CONFIG = {
        DOWNLOAD_DELAY_MS: 1250
    };

    // --- SHARED ACTIONS ---
    async function downloadSequentially(urls) {
        let downloaded = 0;
        for (const url of urls) {
            const a = document.createElement('a');
            a.href = url;
            a.download = '';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);

            downloaded++;
            console.log(`[Link Downloader] Executing (${downloaded}/${urls.length}): ${url}`);
            await new Promise(resolve => setTimeout(resolve, CONFIG.DOWNLOAD_DELAY_MS));
        }
        alert('All targeted downloads triggered!');
    }

    // --- CORE LOGIC ---
    function processPageContent() {
        let isSelecting = false;
        let startX, startY;

        const selectionBox = document.createElement('div');
        selectionBox.style.position = 'fixed';
        selectionBox.style.border = '2px dashed #0072B2';
        selectionBox.style.backgroundColor = 'rgba(0, 114, 178, 0.1)';
        selectionBox.style.zIndex = '999999';
        selectionBox.style.pointerEvents = 'none';
        selectionBox.style.display = 'none';
        document.body.appendChild(selectionBox);

        window.addEventListener('mousedown', (e) => {
            if (e.altKey) {
                isSelecting = true;
                startX = e.clientX;
                startY = e.clientY;
                selectionBox.style.left = startX + 'px';
                selectionBox.style.top = startY + 'px';
                selectionBox.style.width = '0px';
                selectionBox.style.height = '0px';
                selectionBox.style.display = 'block';
                e.preventDefault();
            }
        });

        window.addEventListener('mousemove', (e) => {
            if (!isSelecting) return;
            const currentX = e.clientX;
            const currentY = e.clientY;
            selectionBox.style.left = (currentX < startX ? currentX : startX) + 'px';
            selectionBox.style.top = (currentY < startY ? currentY : startY) + 'px';
            selectionBox.style.width = Math.abs(currentX - startX) + 'px';
            selectionBox.style.height = Math.abs(currentY - startY) + 'px';
        });

        window.addEventListener('mouseup', (e) => {
            if (!isSelecting) return;
            isSelecting = false;
            selectionBox.style.display = 'none';

            const xMin = Math.min(startX, e.clientX);
            const xMax = Math.max(startX, e.clientX);
            const yMin = Math.min(startY, e.clientY);
            const yMax = Math.max(startY, e.clientY);

            const extractedUrls = [];
            for (let x = xMin; x <= xMax; x += 15) {
                for (let y = yMin; y <= yMax; y += 15) {
                    const el = document.elementFromPoint(x, y);
                    if (el) {
                        const anchor = el.closest('a');
                        if (anchor && anchor.href && !extractedUrls.includes(anchor.href)) {
                            extractedUrls.push(anchor.href);
                        }
                    }
                }
            }

            const uniqueUrls = [...new Set(extractedUrls)].filter(url => url.trim() !== "");

            if (uniqueUrls.length > 0) {
                if (confirm(`Found ${uniqueUrls.length} layout links. Start sequential download with a ${CONFIG.DOWNLOAD_DELAY_MS / 1000}s interval?`)) {
                    downloadSequentially(uniqueUrls);
                }
            } else {
                alert('No links found in the selected area. Try starting your drag slightly outside the text layout box.');
            }
        });
    }

    // --- INITIALIZATION ---
    processPageContent();
})();
