// ========================================
// 0. Firebase 雲端設定與本機快取
// ========================================

const firebaseConfig = {
    apiKey: "AIzaSyDzRYj5o3mchKTJ57KDkF8oX5VxlO2FmZ4",
    authDomain: "anime-station-263ca.firebaseapp.com",
    projectId: "anime-station-263ca",
    storageBucket: "anime-station-263ca.firebasestorage.app",
    messagingSenderId: "429246111621",
    appId: "1:429246111621:web:8c0e728f6cef8440ebaeec"
};

// 初始化 Firebase
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();

// 啟用 Cloud Firestore 內建離線與本機快取（加速載入並節省重複讀取額度）
db.enablePersistence({ synchronizeTabs: true })
    .then(() => {
        console.log("Firestore 本機快取已啟用（支援多分頁同步）");
    })
    .catch((err) => {
        if (err.code === "failed-precondition") {
            console.warn("Firestore 快取略過：多個分頁同時開啟導致鎖定衝突");
        } else if (err.code === "unimplemented") {
            console.warn("Firestore 快取略過：目前瀏覽器環境（如無痕模式）不支援離線儲存");
        } else {
            console.warn("Firestore 快取初始化警告：", err);
        }
    });

// ========================================
// 1. 取得 HTML 元素
// ========================================

const numberInput = document.getElementById("anime-number");
const titleInput = document.getElementById("anime-title");
const ratingInput = document.getElementById("anime-rating");
const imageInput = document.getElementById("anime-image");
const addButton = document.getElementById("add-anime-button");
const animeList = document.getElementById("anime-list");
const searchInput = document.getElementById("search-anime");
const clearSearchButton = document.getElementById("clear-search");
const pagination = document.getElementById("pagination");

const MOBILE_PAGE_SIZE = 40;
let currentPage = 1;

let animeCollection = [];
let watchlistCollection = []; // 用於計算收藏總數（待看清單數量 + 正式收藏數量）

// 老婆專區（雲端 Firestore "waifus" 集合，並相容舊版 localStorage 自動搬遷）
const WAIFU_STORAGE_KEY = "animeCollectionWaifuCharacters";
const WAIFU_MIGRATED_KEY = "animeCollectionWaifuMigratedToFirestore";
const WAIFU_TEXT_COLORS = [
    { name: "櫻粉", value: "#ffb7c5" },
    { name: "玫瑰紅", value: "#e63956" },
    { name: "珊瑚橘", value: "#ff7f6e" },
    { name: "日落橙", value: "#ff9f43" },
    { name: "蜂蜜金", value: "#ffd166" },
    { name: "檸檬黃", value: "#f9f871" },
    { name: "薄荷綠", value: "#7fdbca" },
    { name: "翡翠綠", value: "#2ecc71" },
    { name: "天空藍", value: "#74c0fc" },
    { name: "寶藍", value: "#4d7cff" },
    { name: "靛藍", value: "#748ffc" },
    { name: "水藍", value: "#66d9e8" },
    { name: "薰衣草紫", value: "#b197fc" },
    { name: "紫羅蘭", value: "#9d4edd" },
    { name: "洋紅", value: "#f06595" },
    { name: "雪白銀", value: "#e9ecef" },
    { name: "銀灰", value: "#adb5bd" },
    { name: "焦糖棕", value: "#c68b59" },
    { name: "松綠", value: "#3fa37a" },
    { name: "深灰藍", value: "#5c6b8a" }
];
let waifuCharacters = [];

function setupWaifuSection() {
    const grid = document.getElementById("waifu-grid");
    const toggleButton = document.getElementById("waifu-toggle");
    const dialog = document.getElementById("waifu-dialog");
    const form = document.getElementById("waifu-form");
    const imageInput = document.getElementById("waifu-image-input");
    const imagePreview = document.getElementById("waifu-image-preview");
    const imageZoom = document.getElementById("waifu-image-zoom");
    const imageX = document.getElementById("waifu-image-x");
    const imageY = document.getElementById("waifu-image-y");
    const nameInput = document.getElementById("waifu-name-input");
    const animeInput = document.getElementById("waifu-anime-input");
    const dialogTitle = document.getElementById("waifu-dialog-title");
    const submitButton = document.getElementById("waifu-submit");
    const deleteCurrentButton = document.getElementById("waifu-delete-current");
    const sortCurrentButton = document.getElementById("waifu-sort-current");
    let reorderArmedIndex = null;
    const colorPalette = document.getElementById("waifu-color-palette");
    const colorPreviousButton = document.getElementById("waifu-color-prev");
    const colorNextButton = document.getElementById("waifu-color-next");
    const addButton = document.getElementById("waifu-add-btn");
    if (!grid || !toggleButton || !dialog || !form) {
        return;
    }

    const initialCount = 5;
    let expanded = false;
    let editingIndex = null;
    let selectedTextColor = WAIFU_TEXT_COLORS[0].value;
    let colorPageStart = 0;
    let activePreviewImage = null;
    let activePreviewUrl = "";
    let activeReorder = null;
    let hasCheckedLocalMigration = false;

    function migrateLocalWaifusIfNeeded() {
        if (hasCheckedLocalMigration) return;
        hasCheckedLocalMigration = true;

        try {
            if (localStorage.getItem(WAIFU_MIGRATED_KEY) === "true") return;
            const rawSaved = localStorage.getItem(WAIFU_STORAGE_KEY);
            if (!rawSaved) {
                localStorage.setItem(WAIFU_MIGRATED_KEY, "true");
                return;
            }
            const parsed = JSON.parse(rawSaved);
            if (!Array.isArray(parsed) || parsed.length === 0) {
                localStorage.setItem(WAIFU_MIGRATED_KEY, "true");
                return;
            }

            const batch = db.batch();
            parsed.forEach((item, index) => {
                if (!item || !item.name) return;
                const docRef = db.collection("waifus").doc();
                batch.set(docRef, {
                    image: String(item.image || "").trim(),
                    imageZoom: Number(item.imageZoom) || 100,
                    imageX: Number(item.imageX ?? 50),
                    imageY: Number(item.imageY ?? 50),
                    textColor: item.textColor || WAIFU_TEXT_COLORS[0].value,
                    name: String(item.name || "").trim(),
                    anime: String(item.anime || "").trim(),
                    order: index
                });
            });

            batch.commit()
                .then(() => {
                    localStorage.setItem(WAIFU_MIGRATED_KEY, "true");
                    console.log("已將本機老婆專區資料自動同步至雲端！");
                })
                .catch(error => {
                    console.warn("自動搬遷本機老婆專區資料失敗：", error);
                });
        } catch (error) {
            console.warn("檢查本機老婆專區資料失敗：", error);
        }
    }

    // 即時監聽雲端老婆專區資料
    db.collection("waifus").onSnapshot((snapshot) => {
        const list = [];
        snapshot.forEach((doc) => {
            list.push({
                id: doc.id,
                ...doc.data()
            });
        });

        list.sort((a, b) => {
            const orderA = Number.isFinite(Number(a.order)) ? Number(a.order) : Number.MAX_SAFE_INTEGER;
            const orderB = Number.isFinite(Number(b.order)) ? Number(b.order) : Number.MAX_SAFE_INTEGER;
            if (orderA !== orderB) return orderA - orderB;
            return String(a.id).localeCompare(String(b.id));
        });

        waifuCharacters = list;

        if (!snapshot.metadata.fromCache && snapshot.empty) {
            migrateLocalWaifusIfNeeded();
        }

        if (!activeReorder) {
            render();
        }
    }, (error) => {
        console.error("讀取老婆專區雲端資料失敗：", error);
    });

    if (addButton) {
        addButton.addEventListener("click", () => {
            expanded = waifuCharacters.length > initialCount;
            editingIndex = null;
            form.reset();
            dialogTitle.textContent = "新增角色";
            submitButton.textContent = "新增";
            deleteCurrentButton.hidden = true;
            sortCurrentButton.hidden = true;
            imageZoom.value = "100";
            imageX.value = "50";
            imageY.value = "50";
            activePreviewImage = null;
            activePreviewUrl = "";
            imagePreview.textContent = "💖";
            selectedTextColor = WAIFU_TEXT_COLORS[0].value;
            colorPageStart = 0;
            renderColorPalette();
            dialog.showModal();
        });
    }

    function openEditor(index) {
        const character = waifuCharacters[index];
        if (!character) return;

        editingIndex = index;
        dialogTitle.textContent = "編輯角色";
        submitButton.textContent = "儲存";
        deleteCurrentButton.hidden = false;
        sortCurrentButton.hidden = false;
        imageInput.value = character.image || "";
        nameInput.value = character.name || "";
        animeInput.value = character.anime || "";
        imageZoom.value = String(character.imageZoom || 100);
        imageX.value = String(character.imageX ?? 50);
        imageY.value = String(character.imageY ?? 50);
        selectedTextColor = character.textColor || WAIFU_TEXT_COLORS[0].value;
        const selectedColorIndex = WAIFU_TEXT_COLORS.findIndex(color => color.value.toLowerCase() === selectedTextColor.toLowerCase());
        colorPageStart = selectedColorIndex < 0 ? 0 : Math.floor(selectedColorIndex / 5) * 5;
        renderColorPalette();
        updateImagePreview();
        dialog.showModal();
    }

    function renderColorPalette() {
        colorPalette.innerHTML = "";
        const visibleColors = WAIFU_TEXT_COLORS.slice(colorPageStart, colorPageStart + 5);
        visibleColors.forEach(color => {
            const swatch = document.createElement("button");
            swatch.type = "button";
            swatch.className = "waifu-color-swatch";
            swatch.style.backgroundColor = color.value;
            swatch.title = `${color.name} ${color.value}`;
            swatch.setAttribute("aria-label", `${color.name} ${color.value}`);
            swatch.setAttribute("aria-pressed", String(selectedTextColor.toLowerCase() === color.value.toLowerCase()));
            swatch.addEventListener("click", () => {
                selectedTextColor = color.value;
                renderColorPalette();
            });
            colorPalette.appendChild(swatch);
        });
        colorPreviousButton.disabled = colorPageStart === 0;
        colorNextButton.disabled = colorPageStart + 5 >= WAIFU_TEXT_COLORS.length;
    }

    colorPreviousButton.addEventListener("click", () => {
        colorPageStart = Math.max(0, colorPageStart - 5);
        renderColorPalette();
    });
    colorNextButton.addEventListener("click", () => {
        colorPageStart = Math.min(WAIFU_TEXT_COLORS.length - 5, colorPageStart + 5);
        renderColorPalette();
    });

    function updateImagePreview() {
        const url = imageInput.value.trim();
        if (!url) {
            activePreviewImage = null;
            activePreviewUrl = "";
            imagePreview.replaceChildren();
            imagePreview.textContent = "💖";
            return;
        }

        if (!activePreviewImage || activePreviewUrl !== url) {
            activePreviewImage = document.createElement("img");
            activePreviewUrl = url;
            activePreviewImage.alt = "角色圖片預覽";
            activePreviewImage.onerror = () => {
                if (activePreviewUrl === url) {
                    activePreviewImage = null;
                    imagePreview.textContent = "圖片載入失敗，請確認網址";
                }
            };
            imagePreview.replaceChildren(activePreviewImage);
            activePreviewImage.src = url;
        }

        applyImageCrop(activePreviewImage, imageZoom.value, imageX.value, imageY.value);
    }

    function applyImageCrop(image, zoomValue, xValue, yValue) {
        const scale = Number(zoomValue) / 100;
        const offsetX = (50 - Number(xValue)) * (scale - 1);
        const offsetY = (50 - Number(yValue)) * (scale - 1);
        image.style.objectPosition = `${Number(xValue)}% ${Number(yValue)}%`;
        image.style.transform = `translate(${offsetX}%, ${offsetY}%) scale(${scale})`;
        image.style.transformOrigin = "center center";
    }

    imageInput.addEventListener("input", updateImagePreview);
    imageZoom.addEventListener("input", updateImagePreview);
    imageX.addEventListener("input", updateImagePreview);
    imageY.addEventListener("input", updateImagePreview);

    function cleanupActiveReorder(shouldCommit) {
        if (!activeReorder) return;
        const {
            card,
            character,
            placeholder,
            dragScrollTimer,
            prevTouchAction,
            onPointerMove,
            onPointerUp,
            onPointerCancel
        } = activeReorder;

        activeReorder = null;
        if (dragScrollTimer) clearInterval(dragScrollTimer);
        document.removeEventListener("pointermove", onPointerMove);
        document.removeEventListener("pointerup", onPointerUp);
        document.removeEventListener("pointercancel", onPointerCancel);

        const sourceIndex = waifuCharacters.indexOf(character);
        let targetIndex = sourceIndex;
        if (shouldCommit && placeholder && placeholder.parentNode === grid) {
            const orderedItems = Array.from(grid.children).filter(
                el => (el.classList.contains("waifu-card") && el !== card) || el === placeholder
            );
            const placeholderPos = orderedItems.indexOf(placeholder);
            if (placeholderPos >= 0) {
                targetIndex = placeholderPos;
            }
        }

        if (placeholder) placeholder.remove();
        card.classList.remove("is-dragging", "waifu-sort-armed");
        card.style.width = "";
        card.style.height = "";
        card.style.left = "";
        card.style.top = "";
        card.style.transform = "";
        card.style.touchAction = prevTouchAction || "";
        reorderArmedIndex = null;

        if (shouldCommit && sourceIndex >= 0 && targetIndex >= 0 && sourceIndex !== targetIndex) {
            const [moved] = waifuCharacters.splice(sourceIndex, 1);
            waifuCharacters.splice(targetIndex, 0, moved);

            const batch = db.batch();
            waifuCharacters.forEach((item, idx) => {
                item.order = idx;
                if (item.id) {
                    batch.update(db.collection("waifus").doc(item.id), { order: idx });
                }
            });
            batch.commit().catch((error) => {
                console.error("雲端排序儲存失敗：", error);
                alert("排序同步雲端失敗，請檢查網路連線或資料庫權限。");
            });
        }
        render();
    }

    function animateSiblingCards(card, action) {
        const siblings = Array.from(grid.querySelectorAll(".waifu-card")).filter(el => el !== card);
        const firstRects = new Map(siblings.map(el => [el, el.getBoundingClientRect()]));
        action();
        siblings.forEach(el => {
            const first = firstRects.get(el);
            const last = el.getBoundingClientRect();
            if (!first || !last) return;
            const dx = first.left - last.left;
            const dy = first.top - last.top;
            if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
                el.style.transition = "none";
                el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
                requestAnimationFrame(() => {
                    el.style.transition = "transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)";
                    el.style.transform = "";
                });
            }
        });
    }

    function render() {
        cleanupActiveReorder(false);
        grid.innerHTML = "";
        toggleButton.hidden = waifuCharacters.length <= initialCount;

        const visibleCharacters = expanded
            ? waifuCharacters
            : waifuCharacters.slice(0, initialCount);

        visibleCharacters.forEach(character => {
            const characterIndex = waifuCharacters.indexOf(character);
            const card = document.createElement("article");
            card.className = "waifu-card";
            card.dataset.waifuIndex = String(characterIndex);
            const dragHandle = document.createElement("button");
            dragHandle.type = "button";
            dragHandle.className = "waifu-drag-handle";
            dragHandle.textContent = "";
            dragHandle.title = "按住拖曳調整順序";
            dragHandle.setAttribute("aria-label", "按住拖曳調整角色順序");
            card.appendChild(dragHandle);

            const imageButton = document.createElement("button");
            imageButton.type = "button";
            imageButton.className = "waifu-edit-image";
            imageButton.title = "點擊圖片編輯角色";
            imageButton.setAttribute("aria-label", `編輯${character.name || "角色"}`);
            imageButton.addEventListener("click", () => {
                if (activeReorder) return;
                openEditor(characterIndex);
            });

            if (character.image) {
                const photoFrame = document.createElement("div");
                photoFrame.className = "waifu-photo-frame";
                const image = document.createElement("img");
                image.src = character.image;
                image.alt = `${character.name || "角色"}圖片`;
                image.loading = "lazy";
                applyImageCrop(image, character.imageZoom || 100, character.imageX ?? 50, character.imageY ?? 50);
                image.onerror = () => {
                    const placeholder = document.createElement("div");
                    placeholder.className = "waifu-image-placeholder";
                    placeholder.textContent = "💖";
                    placeholder.setAttribute("aria-hidden", "true");
                    image.replaceWith(placeholder);
                };
                photoFrame.appendChild(image);
                imageButton.appendChild(photoFrame);
            } else {
                const placeholder = document.createElement("div");
                placeholder.className = "waifu-image-placeholder";
                placeholder.textContent = "💖";
                placeholder.setAttribute("aria-hidden", "true");
                imageButton.appendChild(placeholder);
            }
            card.appendChild(imageButton);

            const name = document.createElement("h3");
            name.textContent = character.name || "未命名角色";
            name.style.color = character.textColor || WAIFU_TEXT_COLORS[0].value;
            name.style.display = "block";
            name.style.background = "transparent";
            name.style.backgroundColor = "transparent";
            name.style.boxShadow = "none";
            name.style.padding = "0";
            name.style.borderRadius = "0";

            const anime = document.createElement("p");
            anime.textContent = character.anime || "未填寫作品";
            anime.style.color = "#FFFFFF";

            card.append(name, anime);
            grid.appendChild(card);

            // Keep the name on one line.
            const nameCanvas = document.createElement("canvas");
            const nameContext = nameCanvas.getContext("2d");
            const fontFamily = getComputedStyle(name).fontFamily;
            const availableNameWidth = Math.max(1, name.clientWidth - 2);
            let nameFontSize = 19;
            if (nameContext && !window.matchMedia("(max-width: 800px)").matches) {
                while (nameFontSize > 13) {
                    nameContext.font = `${nameFontSize}px ${fontFamily}`;
                    if (nameContext.measureText(name.textContent).width <= availableNameWidth) break;
                    nameFontSize -= 0.5;
                }
            }
            name.style.fontSize = `${nameFontSize}px`;

            let holdTimer = null;
            let pressOrigin = null;

            const clearHold = () => {
                if (holdTimer) clearTimeout(holdTimer);
                holdTimer = null;
                pressOrigin = null;
            };

            const startDrag = (startEvent) => {
                const rect = card.getBoundingClientRect();
                const prevTouchAction = card.style.touchAction;
                card.style.touchAction = "none";

                const placeholder = document.createElement("div");
                placeholder.className = "waifu-drop-placeholder";
                placeholder.style.width = `${rect.width}px`;
                placeholder.style.height = `${rect.height}px`;
                grid.insertBefore(placeholder, card);

                const offsetX = startEvent.clientX - rect.left;
                const offsetY = startEvent.clientY - rect.top;

                card.classList.add("is-dragging");
                card.style.width = `${rect.width}px`;
                card.style.height = `${rect.height}px`;
                card.style.left = "0px";
                card.style.top = "0px";
                card.style.transform = `translate3d(${rect.left}px, ${rect.top}px, 0) scale(1.04) rotate(1.5deg)`;

                let lastPointerY = startEvent.clientY;
                let lastTargetKey = "";

                const dragScrollTimer = setInterval(() => {
                    if (lastPointerY > window.innerHeight - 80) window.scrollBy(0, 18);
                    else if (lastPointerY < 80) window.scrollBy(0, -18);
                }, 40);

                const onPointerMove = (moveEvent) => {
                    if (!activeReorder || moveEvent.pointerId !== startEvent.pointerId) return;
                    if (moveEvent.cancelable) moveEvent.preventDefault();
                    lastPointerY = moveEvent.clientY;

                    const tx = moveEvent.clientX - offsetX;
                    const ty = moveEvent.clientY - offsetY;
                    card.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(1.04) rotate(1.5deg)`;

                    const centerX = tx + rect.width / 2;
                    const centerY = ty + rect.height / 2;
                    const candidates = Array.from(grid.querySelectorAll(".waifu-card")).filter(el => el !== card);
                    let bestTarget = null;
                    let bestDist = Infinity;

                    candidates.forEach(candidate => {
                        const cRect = candidate.getBoundingClientRect();
                        const cCenterX = cRect.left + cRect.width / 2;
                        const cCenterY = cRect.top + cRect.height / 2;
                        const withinBounds =
                            moveEvent.clientX >= cRect.left - 12 &&
                            moveEvent.clientX <= cRect.right + 12 &&
                            moveEvent.clientY >= cRect.top - 12 &&
                            moveEvent.clientY <= cRect.bottom + 12;
                        const dist = Math.hypot(centerX - cCenterX, centerY - cCenterY);
                        if (withinBounds && dist < bestDist) {
                            bestDist = dist;
                            bestTarget = candidate;
                        }
                    });

                    if (!bestTarget) return;
                    const targetRect = bestTarget.getBoundingClientRect();
                    const insertAfter = moveEvent.clientX > targetRect.left + targetRect.width / 2;
                    const targetKey = `${bestTarget.dataset.waifuIndex}:${insertAfter ? "after" : "before"}`;
                    if (targetKey === lastTargetKey) return;
                    lastTargetKey = targetKey;

                    animateSiblingCards(card, () => {
                        if (insertAfter) {
                            bestTarget.insertAdjacentElement("afterend", placeholder);
                        } else {
                            grid.insertBefore(placeholder, bestTarget);
                        }
                    });
                };

                const onPointerUp = (upEvent) => {
                    if (!activeReorder || upEvent.pointerId !== startEvent.pointerId) return;
                    cleanupActiveReorder(true);
                };

                const onPointerCancel = (cancelEvent) => {
                    if (!activeReorder || cancelEvent.pointerId !== startEvent.pointerId) return;
                    cleanupActiveReorder(false);
                };

                activeReorder = {
                    card,
                    character,
                    placeholder,
                    dragScrollTimer,
                    prevTouchAction,
                    onPointerMove,
                    onPointerUp,
                    onPointerCancel
                };

                document.addEventListener("pointermove", onPointerMove, { passive: false });
                document.addEventListener("pointerup", onPointerUp);
                document.addEventListener("pointercancel", onPointerCancel);

                if (navigator.vibrate) navigator.vibrate(25);
            };

            card.addEventListener("pointerdown", event => {
                if (activeReorder) return;
                if (!event.target.closest(".waifu-drag-handle") && reorderArmedIndex !== characterIndex) return;
                clearHold();
                pressOrigin = { x: event.clientX, y: event.clientY };
                holdTimer = setTimeout(() => {
                    holdTimer = null;
                    startDrag(event);
                }, 260);
            });

            const onCardMoveBeforeDrag = (event) => {
                if (activeReorder || !pressOrigin) return;
                if (Math.hypot(event.clientX - pressOrigin.x, event.clientY - pressOrigin.y) > 10) {
                    clearHold();
                }
            };

            card.addEventListener("pointermove", onCardMoveBeforeDrag);
            card.addEventListener("pointerup", clearHold);
            card.addEventListener("pointercancel", clearHold);
        });

        toggleButton.textContent = expanded ? "收合" : "展開全部";
    }

    toggleButton.addEventListener("click", () => {
        expanded = !expanded;
        render();
    });

    sortCurrentButton.addEventListener("click", () => {
        if (editingIndex === null) return;
        reorderArmedIndex = editingIndex;
        editingIndex = null;
        dialog.close();
        const selectedCard = Array.from(grid.querySelectorAll(".waifu-card")).find(item => Number(item.dataset.waifuIndex) === reorderArmedIndex);
        if (selectedCard) {
            selectedCard.classList.add("waifu-sort-armed");
            selectedCard.style.touchAction = "none";
            selectedCard.scrollIntoView({ block: "center", behavior: "smooth" });
            setTimeout(() => {
                selectedCard.classList.remove("waifu-sort-armed");
                if (!activeReorder) selectedCard.style.touchAction = "";
            }, 8000);
        }
    });

    document.getElementById("waifu-cancel").addEventListener("click", () => {
        editingIndex = null;
        dialog.close();
    });

    deleteCurrentButton.addEventListener("click", () => {
        if (editingIndex === null) return;
        const character = waifuCharacters[editingIndex];
        if (!character || !character.id) {
            alert("找不到這筆角色資料 ID！");
            return;
        }
        if (!confirm(`確定刪除「${character.name || "未命名角色"}」嗎？`)) return;

        deleteCurrentButton.disabled = true;
        db.collection("waifus").doc(character.id).delete()
            .then(() => {
                deleteCurrentButton.disabled = false;
                if (waifuCharacters.length - 1 <= initialCount) expanded = false;
                editingIndex = null;
                dialog.close();
            })
            .catch((error) => {
                deleteCurrentButton.disabled = false;
                console.error("刪除角色失敗：", error);
                alert("刪除失敗，請檢查網路連線或資料庫權限。");
            });
    });

    form.addEventListener("submit", event => {
        event.preventDefault();
        const characterData = {
            image: imageInput.value.trim(),
            imageZoom: Number(imageZoom.value),
            imageX: Number(imageX.value),
            imageY: Number(imageY.value),
            textColor: selectedTextColor,
            name: nameInput.value.trim(),
            anime: animeInput.value.trim()
        };

        if (!characterData.image || !characterData.name || !characterData.anime) {
            return;
        }

        submitButton.disabled = true;

        if (editingIndex === null) {
            const maxOrder = waifuCharacters.reduce((max, item) => {
                const val = Number(item.order);
                return Number.isFinite(val) ? Math.max(max, val) : max;
            }, -1);

            db.collection("waifus").add({
                ...characterData,
                order: maxOrder + 1
            })
                .then((docRef) => {
                    submitButton.disabled = false;
                    const nextCount = waifuCharacters.some(item => item.id === docRef.id)
                        ? waifuCharacters.length
                        : waifuCharacters.length + 1;
                    expanded = nextCount > initialCount;
                    editingIndex = null;
                    form.reset();
                    dialog.close();
                })
                .catch((error) => {
                    submitButton.disabled = false;
                    console.error("新增角色失敗：", error);
                    alert("儲存失敗，請檢查網路連線或 Firebase 資料庫權限（waifus）。");
                });
        } else {
            const targetCharacter = waifuCharacters[editingIndex];
            if (!targetCharacter || !targetCharacter.id) {
                submitButton.disabled = false;
                alert("找不到這筆角色資料 ID！");
                return;
            }

            db.collection("waifus").doc(targetCharacter.id).update(characterData)
                .then(() => {
                    submitButton.disabled = false;
                    editingIndex = null;
                    form.reset();
                    dialog.close();
                })
                .catch((error) => {
                    submitButton.disabled = false;
                    console.error("更新角色失敗：", error);
                    alert("儲存失敗，請檢查網路連線或 Firebase 資料庫權限（waifus）。");
                });
        }
    });

    render();
}

setupWaifuSection();
function setupPageScrollToggle() {
    const button = document.getElementById("page-scroll-toggle");
    if (!button) return;
    const isAtBottom = () => {
        const page = document.scrollingElement || document.documentElement;
        return window.scrollY + window.innerHeight >= page.scrollHeight - 4;
    };
    const updateArrow = () => {
        const atBottom = isAtBottom();
        button.textContent = atBottom ? "↑" : "↓";
        button.setAttribute("aria-label", atBottom ? "回到頁面頂端" : "前往頁面底部");
        button.title = atBottom ? "回到頁面頂端" : "前往頁面底部";
    };
    button.addEventListener("click", () => {
        const page = document.scrollingElement || document.documentElement;
        window.scrollTo({ top: isAtBottom() ? 0 : page.scrollHeight, behavior: "smooth" });
    });
    window.addEventListener("scroll", updateArrow, { passive: true });
    window.addEventListener("resize", updateArrow);
    updateArrow();
}

setupPageScrollToggle();

function getCurrentYearMonth() {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit" }).formatToParts(new Date());
    const year = parts.find(part => part.type === "year").value;
    const month = parts.find(part => part.type === "month").value;
    return `${year}-${month}`;
}

function initializeMonthlyMonthSelect() {
    const selector = document.getElementById("monthly-month-select");
    if (!selector) {
        return;
    }

    selector.addEventListener("change", updateStatistics);
}

initializeMonthlyMonthSelect();

let hasInitializedMonthlySelection = false;
let lastAutoSelectedMonth = "";

function refreshMonthlyMonthOptions() {
    const selector = document.getElementById("monthly-month-select");
    if (!selector) {
        return "";
    }

    const previouslySelected = selector.value;
    const ratedMonths = [...new Set(
        animeCollection
            .filter(anime => Number(anime.rating) > 0)
            .map(anime => getMonthForRatedAnime(anime, Number(anime.rating)))
            .filter(Boolean)
    )].sort((a, b) => a.localeCompare(b));
    const currentMonth = getCurrentYearMonth();
    const firstMonth = ratedMonths[0] || currentMonth;
    const monthCursor = new Date(Number(firstMonth.slice(0, 4)), Number(firstMonth.slice(5, 7)) - 1, 1);
    const currentCursor = new Date(Number(currentMonth.slice(0, 4)), Number(currentMonth.slice(5, 7)) - 1, 1);
    const months = [];
    while (monthCursor <= currentCursor) {
        months.push(`${monthCursor.getFullYear()}-${String(monthCursor.getMonth() + 1).padStart(2, "0")}`);
        monthCursor.setMonth(monthCursor.getMonth() + 1);
    }

    selector.innerHTML = "";

    if (months.length === 0) {
        const emptyOption = document.createElement("option");
        emptyOption.value = "";
        emptyOption.textContent = "尚無評分月份";
        selector.appendChild(emptyOption);
        selector.disabled = true;
        return "";
    }

    selector.disabled = false;
    months.forEach(monthKey => {
        const [year, month] = monthKey.split("-");
        const option = document.createElement("option");
        option.value = monthKey;
        option.textContent = `${year}/${Number(month)}`;
        selector.appendChild(option);
    });

    const preferredMonth = !hasInitializedMonthlySelection || previouslySelected === lastAutoSelectedMonth
        ? getCurrentYearMonth()
        : previouslySelected;
    selector.value = months.includes(preferredMonth)
        ? preferredMonth
        : months[months.length - 1];
    hasInitializedMonthlySelection = true;
    lastAutoSelectedMonth = getCurrentYearMonth();

    return selector.value;
}

function getRatedAtMillis(ratedAt) {
    if (!ratedAt) {
        return 0;
    }

    if (typeof ratedAt.toMillis === "function") {
        return ratedAt.toMillis();
    }

    if (typeof ratedAt.toDate === "function") {
        const date = ratedAt.toDate();
        return date instanceof Date ? date.getTime() : 0;
    }

    const date = ratedAt instanceof Date ? ratedAt : new Date(ratedAt);
    const milliseconds = date.getTime();
    return Number.isFinite(milliseconds) ? milliseconds : 0;
}

function getMonthForRatedAnime(anime, rating) {
    if (rating <= 0) {
        return "";
    }

    const ratedAtMillis = getRatedAtMillis(anime && anime.ratedAt);
    if (ratedAtMillis > 0) {
        const ratedAt = new Date(ratedAtMillis);
        const year = ratedAt.getFullYear();
        const month = String(ratedAt.getMonth() + 1).padStart(2, "0");
        return `${year}-${month}`;
    }

    if (anime && typeof anime.ratedMonth === "string" && anime.ratedMonth.trim() !== "") {
        return anime.ratedMonth.trim();
    }

    return "";
}

function removeFromMonthlyCalendarOnly(anime) {
    if (!anime || !anime.id) {
        return;
    }

    const title = anime.title || "未命名作品";
    const confirmed = confirm(`確定只從月曆移除「${title}」嗎？（正式收藏資料會保留）`);
    if (!confirmed) {
        return;
    }

    db.collection("animes").doc(anime.id).update({
        ratedMonth: "",
        ratedAt: null
    }).catch((error) => {
        console.error("從月曆移除失敗：", error);
        alert("從月曆移除失敗，請稍後再試。");
    });
}

function renderMonthlyCalendar(monthKey, ratedAnime, calendarGrid, monthHeading, noteElement) {
    if (!calendarGrid) {
        return;
    }

    calendarGrid.innerHTML = "";

    const [year, month] = monthKey.split("-").map(Number);
    if (!year || !month) {
        return;
    }

    if (monthHeading) {
        monthHeading.textContent = `${year} 年 ${month} 月`;
    }

    const weekdays = ["日", "一", "二", "三", "四", "五", "六"];
    weekdays.forEach(dayName => {
        const weekday = document.createElement("div");
        weekday.className = "monthly-calendar-weekday";
        weekday.textContent = dayName;
        weekday.setAttribute("aria-label", `星期${dayName}`);
        calendarGrid.appendChild(weekday);
    });

    const firstWeekday = new Date(year, month - 1, 1).getDay();
    const daysInMonth = new Date(year, month, 0).getDate();
    const ratedByDay = new Map();

    ratedAnime.forEach(anime => {
        const ratedAtMillis = getRatedAtMillis(anime.ratedAt);
        if (!ratedAtMillis) {
            return;
        }

        const ratedAt = new Date(ratedAtMillis);
        if (ratedAt.getFullYear() !== year || ratedAt.getMonth() !== month - 1) {
            return;
        }

        const day = ratedAt.getDate();
        if (!ratedByDay.has(day)) {
            ratedByDay.set(day, []);
        }
        ratedByDay.get(day).push(anime);
    });

    for (let blankDay = 0; blankDay < firstWeekday; blankDay++) {
        const emptyCell = document.createElement("div");
        emptyCell.className = "monthly-calendar-empty-day";
        emptyCell.setAttribute("aria-hidden", "true");
        calendarGrid.appendChild(emptyCell);
    }

    for (let day = 1; day <= daysInMonth; day++) {
        const dayCell = document.createElement("div");
        dayCell.className = "monthly-calendar-day";
        dayCell.setAttribute("aria-label", `${year} 年 ${month} 月 ${day} 日`);

        const dayNumber = document.createElement("p");
        dayNumber.className = "monthly-calendar-day-number";
        dayNumber.textContent = String(day);
        dayCell.appendChild(dayNumber);

        const dayAnime = ratedByDay.get(day) || [];
        dayAnime.sort((a, b) => getRatedAtMillis(a.ratedAt) - getRatedAtMillis(b.ratedAt));

        dayAnime.forEach(anime => {
            const entry = document.createElement("div");
            entry.className = "monthly-calendar-entry";

            const coverFrame = document.createElement("div");
            coverFrame.className = "monthly-calendar-cover-frame";
            coverFrame.style.position = "relative";

            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.className = "monthly-calendar-remove-btn";
            deleteButton.textContent = "×";
            deleteButton.title = "從月曆移除";
            deleteButton.setAttribute("aria-label", `從月曆移除${anime.title || "作品"}`);
            deleteButton.hidden = true;
            deleteButton.style.position = "absolute";
            deleteButton.style.top = "6px";
            deleteButton.style.right = "6px";
            deleteButton.style.zIndex = "2";
            deleteButton.style.width = "26px";
            deleteButton.style.height = "26px";
            deleteButton.style.padding = "0";
            deleteButton.style.border = "1px solid rgba(255, 255, 255, 0.45)";
            deleteButton.style.borderRadius = "50%";
            deleteButton.style.background = "rgba(198, 40, 61, 0.92)";
            deleteButton.style.color = "#fff";
            deleteButton.style.fontSize = "16px";
            deleteButton.style.lineHeight = "1";
            deleteButton.style.cursor = "pointer";

            deleteButton.addEventListener("click", (event) => {
                event.stopPropagation();
                removeFromMonthlyCalendarOnly(anime);
            });

            const showCoverPlaceholder = () => {
                const existingBtn = coverFrame.querySelector(".monthly-calendar-remove-btn");
                coverFrame.innerHTML = "";
                const placeholder = document.createElement("span");
                placeholder.className = "monthly-calendar-cover-placeholder";
                placeholder.textContent = "🎬";
                placeholder.setAttribute("aria-hidden", "true");
                coverFrame.appendChild(placeholder);
                if (existingBtn) {
                    coverFrame.appendChild(existingBtn);
                }
            };

            if (anime.image) {
                const cover = document.createElement("img");
                cover.className = "monthly-calendar-cover";
                cover.alt = (anime.title || "作品") + "封面";
                cover.loading = "lazy";
                cover.src = anime.image;
                cover.onerror = showCoverPlaceholder;
                coverFrame.appendChild(cover);
            } else {
                showCoverPlaceholder();
            }

            coverFrame.appendChild(deleteButton);

            // 每張月曆圖片各自獨立計算三擊（支援滑鼠與觸控）
            let tapCount = 0;
            let tapTimer = null;

            coverFrame.addEventListener("click", (event) => {
                if (event.target === deleteButton) {
                    return;
                }

                tapCount += 1;
                if (tapTimer) {
                    clearTimeout(tapTimer);
                }

                if (tapCount >= 3) {
                    tapCount = 0;
                    deleteButton.hidden = !deleteButton.hidden;
                } else {
                    tapTimer = setTimeout(() => {
                        tapCount = 0;
                        tapTimer = null;
                    }, 550);
                }
            });

            const title = document.createElement("span");
            title.className = "monthly-calendar-title";
            title.textContent = anime.title || "未命名作品";

            entry.append(coverFrame, title);
            dayCell.appendChild(entry);
        });

        calendarGrid.appendChild(dayCell);
    }

    const trailingEmptyDays = (7 - ((firstWeekday + daysInMonth) % 7)) % 7;
    for (let blankDay = 0; blankDay < trailingEmptyDays; blankDay++) {
        const emptyCell = document.createElement("div");
        emptyCell.className = "monthly-calendar-empty-day";
        emptyCell.setAttribute("aria-hidden", "true");
        calendarGrid.appendChild(emptyCell);
    }

    const hasUndatedRatings = ratedAnime.some(anime => !getRatedAtMillis(anime.ratedAt));
    if (noteElement) {
        noteElement.hidden = !hasUndatedRatings;
        noteElement.textContent = hasUndatedRatings
            ? "部分舊評分只有月份、沒有日期，因此無法放進月曆日期格。"
            : "";
    }
}

// ========================================
// 2. 即時監聽雲端資料 (正式收藏清單 & 待看清單)
// ========================================

db.collection("animes").onSnapshot((snapshot) => {
    animeCollection = [];
    snapshot.forEach((doc) => {
        animeCollection.push({
            id: doc.id,
            ...doc.data()
        });
    });
    renderAnimeList();
}, (error) => {
    console.error("讀取雲端資料失敗：", error);
    alert("讀取雲端資料時發生問題，請檢查網路或 Firebase 設定。");
});

// 同步監聽待看清單以計算總數
db.collection("watchlist").onSnapshot((snapshot) => {
    watchlistCollection = [];
    snapshot.forEach((doc) => {
        watchlistCollection.push({
            id: doc.id,
            ...doc.data()
        });
    });
    updateStatistics();
}, (error) => {
    console.error("讀取待看清單失敗：", error);
});

// ========================================
// 3. 新增動漫到雲端 (沒填順序自動進待看清單)
// ========================================

if (addButton) {
    addButton.addEventListener("click", function () {
        const numberVal = numberInput.value.trim();
        const title = titleInput.value.trim();
        const rating = Number(ratingInput.value);
        const imageUrl = imageInput.value.trim();

        if (!title) {
            alert("請輸入動漫名稱！");
            return;
        }

        if (!Number.isInteger(rating) || rating < 0 || rating > 5) {
            alert("評分必須是 0～5 的整數！");
            return;
        }

        // 沒有填寫觀看順序，則存入待看清單
        if (numberVal === "") {
            const watchlistItem = {
                title: title,
                rating: rating,
                image: imageUrl
            };

            db.collection("watchlist").add(watchlistItem)
                .then(() => {
                    numberInput.value = "";
                    titleInput.value = "";
                    ratingInput.value = "0";
                    imageInput.value = "";
                    alert("已成功加入「待看清單」！");
                })
                .catch((error) => {
                    console.error("加入待看清單失敗：", error);
                    alert("加入失敗，請稍後再試。");
                });
            return;
        }

        const number = Number(numberVal);
        if (isNaN(number) || number <= 0) {
            alert("觀看順序必須是大於 0 的數字！");
            return;
        }

        if (animeCollection.some(anime => Number(anime.number) === number)) {
            alert("這個觀看順序已經存在！");
            return;
        }

        const newAnime = {
            number: number,
            title: title,
            rating: rating,
            image: imageUrl,
            ratedMonth: rating > 0 ? getCurrentYearMonth() : "",
            ratedAt: rating > 0
                ? firebase.firestore.FieldValue.serverTimestamp()
                : null
        };

        db.collection("animes").add(newAnime)
            .then(() => {
                numberInput.value = "";
                titleInput.value = "";
                ratingInput.value = "0";
                imageInput.value = "";
                console.log("新增收藏成功！");
            })
            .catch((error) => {
                console.error("新增失敗：", error);
                alert("新增失敗，請檢查網路連線或資料庫權限。");
            });
    });
}

// ========================================
// 4. 顯示動漫清單與手機分頁
// ========================================

function renderAnimeList() {
    updateStatistics();

    if (!animeList) return;

    animeList.innerHTML = "";

    const keyword = searchInput ? searchInput.value.trim().toLowerCase() : "";
    const isMobile = Boolean(pagination) &&
        window.matchMedia("(max-width: 800px)").matches;

    const sortedAnime = [...animeCollection].sort(
        (a, b) => Number(a.number) - Number(b.number)
    );

    const filteredAnime = sortedAnime.filter(anime => {
        return (
            String(anime.title || "").toLowerCase().includes(keyword) ||
            String(anime.number ?? "").includes(keyword)
        );
    });

    const totalPages = isMobile
        ? Math.max(1, Math.ceil(filteredAnime.length / MOBILE_PAGE_SIZE))
        : 1;

    currentPage = Math.min(Math.max(currentPage, 1), totalPages);

    const visibleAnime = isMobile
        ? filteredAnime.slice(
            (currentPage - 1) * MOBILE_PAGE_SIZE,
            currentPage * MOBILE_PAGE_SIZE
        )
        : filteredAnime;

    if (filteredAnime.length === 0) {
        const message = document.createElement("p");
        message.className = "no-results";
        message.textContent = keyword
            ? "找不到符合的動漫 😢"
            : "目前還沒有收藏動漫，快來新增吧！";
        animeList.appendChild(message);
    }

    visibleAnime.forEach(function (anime) {
        const card = document.createElement("article");
        card.className = "anime-card";

        const image = document.createElement("img");
        image.alt = anime.title + "的封面";
        image.className = "anime-cover";

        if (anime.image) {
            image.onerror = function () {
                image.alt = anime.title + "（封面載入失敗）";
                image.style.display = "none";
            };
            image.src = anime.image;
        } else {
            image.alt = anime.title + "（尚未設定封面）";
            image.style.display = "none";
        }

        card.appendChild(image);

        // 整數順序照常顯示；其他順序保留半行空間但隱藏文字
        const numVal = Number(anime.number);
        const number = document.createElement("p");

        if (Number.isInteger(numVal)) {
            number.textContent = "觀看順序：" + numVal;
        } else {
            number.className = "watch-order-placeholder";
            number.textContent = "觀看順序：";
            number.style.visibility = "hidden";
            number.setAttribute("aria-hidden", "true");
        }

        card.appendChild(number);

        const title = document.createElement("h3");
        title.textContent = anime.title;

        const ratingText = document.createElement("p");
        ratingText.textContent = Number(anime.rating) === 0
            ? "個人評分：尚未評分"
            : "個人評分：" + "⭐".repeat(Number(anime.rating));

        card.appendChild(title);
        card.appendChild(ratingText);
        animeList.appendChild(card);
    });

    renderPagination(totalPages, isMobile);
}

function renderPagination(totalPages, isMobile) {
    if (!pagination) return;

    pagination.innerHTML = "";

    if (!isMobile || totalPages <= 1) return;

    // 一般手機顯示前後各兩頁；極窄螢幕縮成前後各一頁
    const sideCount = window.innerWidth <= 360 ? 1 : 2;
    const pages = new Set([1, totalPages]);

    for (
        let page = Math.max(1, currentPage - sideCount);
        page <= Math.min(totalPages, currentPage + sideCount);
        page++
    ) {
        pages.add(page);
    }

    const sortedPages = [...pages].sort((a, b) => a - b);
    let previousPage = 0;

    sortedPages.forEach(page => {
        if (previousPage && page - previousPage > 1) {
            const dots = document.createElement("span");
            dots.className = "pagination-dots";
            dots.textContent = "…";
            pagination.appendChild(dots);
        }

        const button = document.createElement("button");
        button.type = "button";
        button.className = "pagination-button";
        button.textContent = String(page);
        button.setAttribute("aria-label", "第 " + page + " 頁");

        if (page === currentPage) {
            button.classList.add("active");
            button.setAttribute("aria-current", "page");
        }

        button.addEventListener("click", function () {
            currentPage = page;
            renderAnimeList();

            document.getElementById("catalog")?.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });
        });

        pagination.appendChild(button);
        previousPage = page;
    });
}

// 螢幕旋轉或調整視窗寬度時，重新套用桌面/手機顯示方式
window.addEventListener("resize", renderAnimeList);

// ========================================
// 5. 編輯動漫
// ========================================

function startEditAnime(number) {
    const anime = animeCollection.find(
        item => Number(item.number) === Number(number)
    );

    if (!anime) {
        alert("找不到這部動漫！");
        return;
    }

    const newNumber = prompt("請輸入觀看順序（可輸入小數）：", anime.number);
    if (newNumber === null) return;
    const parsedNumber = Number(newNumber);

    if (newNumber.trim() === "" || isNaN(parsedNumber) || parsedNumber <= 0) {
        alert("觀看順序必須是大於 0 的數字！");
        return;
    }

    if (animeCollection.some(item =>
        Number(item.number) === parsedNumber && item.id !== anime.id
    )) {
        alert("這個觀看順序已經被其他動漫使用！");
        return;
    }

    const newTitle = prompt("請輸入動漫名稱：", anime.title);
    if (newTitle === null) return;
    if (!newTitle.trim()) {
        alert("動漫名稱不能空白！");
        return;
    }

    const newRating = prompt("請輸入評分（0～5，0 代表尚未評分）：", anime.rating);
    if (newRating === null) return;
    const parsedRating = Number(newRating);

    if (!Number.isInteger(parsedRating) || parsedRating < 0 || parsedRating > 5) {
        alert("評分必須是 0～5 的整數！");
        return;
    }

    const newImage = prompt("請輸入圖片網址（可留空）：", anime.image || "");
    if (newImage === null) return;

    const currentMonth = getCurrentYearMonth();
    const prevRating = Number(anime.rating) || 0;
    let nextRatedMonth = "";
    const ratingChanged = parsedRating !== prevRating;

    if (parsedRating > 0) {
        if (ratingChanged) {
            nextRatedMonth = currentMonth;
        } else {
            nextRatedMonth = getMonthForRatedAnime(anime, parsedRating);
        }
    }

    const animeUpdate = {
        number: parsedNumber,
        title: newTitle.trim(),
        rating: parsedRating,
        image: newImage.trim(),
        ratedMonth: nextRatedMonth
    };

    if (parsedRating === 0) {
        animeUpdate.ratedAt = null;
    } else if (ratingChanged) {
        animeUpdate.ratedAt = firebase.firestore.FieldValue.serverTimestamp();
    }

    db.collection("animes").doc(anime.id).update(animeUpdate)
    .then(() => {
        alert("動漫資料修改成功！");
    })
    .catch((error) => {
        console.error("修改失敗：", error);
        alert("修改失敗，請稍後再試。");
    });
}

// ========================================
// 6. 刪除動漫
// ========================================

function deleteAnime(number) {
    const anime = animeCollection.find(
        item => Number(item.number) === Number(number)
    );

    if (!anime) {
        alert("找不到這部動漫！");
        return;
    }

    const confirmed = confirm(`確定要刪除「${anime.title}」嗎？`);
    if (!confirmed) return;

    db.collection("animes").doc(anime.id).delete()
        .then(() => {
            console.log("刪除成功");
        })
        .catch((error) => {
            console.error("刪除失敗：", error);
            alert("刪除失敗，請稍後再試。");
        });
}

// ========================================
// 7. 搜尋與統計功能
// ========================================

if (searchInput) {
    searchInput.value = "";
    searchInput.addEventListener("input", function () {
        currentPage = 1;
        renderAnimeList();
    });
}

if (clearSearchButton) {
    clearSearchButton.addEventListener("click", function () {
        if (searchInput) {
            searchInput.value = "";
            currentPage = 1;
            renderAnimeList();
        }
    });
}

function updateStatistics() {
    // 收藏總數 = 待看清單數量 + 正式收藏數量
    const totalCount = watchlistCollection.length + animeCollection.length;

    // 已觀看作品數與平均評分
    const watchedAnime = animeCollection.filter(
        anime => Number(anime.rating) > 0
    );
    const watchedCount = watchedAnime.length;

    const average = watchedCount > 0
        ? watchedAnime.reduce((sum, anime) => sum + Number(anime.rating), 0) / watchedCount
        : 0;

    // 月曆與摘要依下拉選取的月份顯示。
    const selectedMonth = refreshMonthlyMonthOptions();
    const monthlyRatedAnime = selectedMonth
        ? animeCollection.filter(
            anime => Number(anime.rating) > 0 &&
                getMonthForRatedAnime(anime, Number(anime.rating)) === selectedMonth
        )
        : [];
    const monthlyCount = monthlyRatedAnime.length;
    const monthlyAverage = monthlyCount > 0
        ? monthlyRatedAnime.reduce((sum, anime) => sum + Number(anime.rating), 0) / monthlyCount
        : 0;

    // 統計各星等作品數
    const ratingCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

    animeCollection.forEach(anime => {
        const rating = Number(anime.rating);
        if (rating >= 1 && rating <= 5) {
            ratingCounts[rating]++;
        }
    });

    let maxStar = 0;
    let maxCount = 0;

    for (let star = 1; star <= 5; star++) {
        if (ratingCounts[star] > maxCount) {
            maxCount = ratingCounts[star];
            maxStar = star;
        }
    }

    const monthlyCountElement = document.getElementById("monthly-watched-count");
    const monthlyAverageElement = document.getElementById("monthly-average-rating");
    const monthlyCalendarGrid = document.getElementById("monthly-calendar-grid");
    const monthlyCalendarMonth = document.getElementById("monthly-calendar-month");
    const monthlyCalendarNote = document.getElementById("monthly-calendar-note");
    const totalElement = document.getElementById("total-anime");
    const watchlistCountElement = document.getElementById("watchlist-anime-count");
    const ratedElement = document.getElementById("rated-anime");
    const averageElement = document.getElementById("average-rating");
    const highestElement = document.getElementById("highest-rating");

    if (monthlyCountElement) {
        monthlyCountElement.textContent = monthlyCount + " 部";
    }

    if (monthlyAverageElement) {
        monthlyAverageElement.textContent = monthlyCount > 0
            ? monthlyAverage.toFixed(2) + " ⭐"
            : "0.00 ⭐";
    }

    if (selectedMonth) {
        renderMonthlyCalendar(
            selectedMonth,
            monthlyRatedAnime,
            monthlyCalendarGrid,
            monthlyCalendarMonth,
            monthlyCalendarNote
        );
    } else if (monthlyCalendarGrid) {
        renderMonthlyCalendar(
            getCurrentYearMonth(),
            [],
            monthlyCalendarGrid,
            monthlyCalendarMonth,
            monthlyCalendarNote
        );
    }

    if (totalElement) {
        totalElement.textContent = totalCount + " 部";
    }

    if (watchlistCountElement) {
        watchlistCountElement.textContent = watchlistCollection.length + " 部";
    }

    if (ratedElement) {
        ratedElement.textContent = watchedCount + " 部";
    }

    if (averageElement) {
        averageElement.textContent = watchedCount > 0
            ? average.toFixed(2) + " ⭐"
            : "尚無評分";
    }

    if (highestElement) {
        highestElement.textContent = "";

        if (maxCount > 0) {
            const stars = document.createElement("span");
            stars.textContent = "⭐".repeat(maxStar);

            const count = document.createElement("span");
            count.className = "rating-count";
            count.textContent = `${maxCount} 部`;

            highestElement.append(stars, count);
        } else {
            highestElement.textContent = "尚無評分";
        }
    }
}

// ========================================
// 8. 網頁右下角管理選單
// ========================================

const managementPanel = document.createElement("div");
managementPanel.id = "management-panel";

const managementToggle = document.createElement("button");
managementToggle.type = "button";
managementToggle.id = "management-toggle";
managementToggle.textContent = "⚙️";
managementToggle.title = "動漫管理";

const editAnimeButton = document.createElement("button");
editAnimeButton.type = "button";
editAnimeButton.textContent = "✏️ 編輯動漫";
editAnimeButton.id = "manage-edit";

const deleteAnimeButton = document.createElement("button");
deleteAnimeButton.type = "button";
deleteAnimeButton.textContent = "🗑️ 刪除動漫";
deleteAnimeButton.id = "manage-delete";

const managementOptions = document.createElement("div");
managementOptions.id = "management-options";
managementOptions.style.display = "none";

managementOptions.appendChild(editAnimeButton);
managementOptions.appendChild(deleteAnimeButton);

managementPanel.appendChild(managementOptions);
managementPanel.appendChild(managementToggle);
document.body.appendChild(managementPanel);

managementToggle.addEventListener("click", function () {
    managementOptions.style.display =
        managementOptions.style.display === "none" ? "flex" : "none";
});

editAnimeButton.addEventListener("click", function () {
    const number = prompt("請輸入要編輯的動漫觀看順序（可輸入小數）：");
    if (number === null || number.trim() === "") return;

    const parsedNumber = Number(number);
    if (isNaN(parsedNumber) || parsedNumber <= 0) {
        alert("請輸入正確大於 0 的數字觀看順序！");
        return;
    }

    startEditAnime(parsedNumber);
    managementOptions.style.display = "none";
});

deleteAnimeButton.addEventListener("click", function () {
    const number = prompt("請輸入要刪除的動漫觀看順序（可輸入小數）：");
    if (number === null || number.trim() === "") return;

    const parsedNumber = Number(number);
    if (isNaN(parsedNumber) || parsedNumber <= 0) {
        alert("請輸入正確大於 0 的數字觀看順序！");
        return;
    }

    deleteAnime(parsedNumber);
    managementOptions.style.display = "none";
});