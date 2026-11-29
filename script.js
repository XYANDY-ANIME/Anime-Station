// ========================================
// 0. Firebase 雲端設定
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
            image: imageUrl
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

        // 只有整數觀看順序顯示；小數維持不顯示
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
    updateStatistics();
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

    db.collection("animes").doc(anime.id).update({
        number: parsedNumber,
        title: newTitle.trim(),
        rating: parsedRating,
        image: newImage.trim()
    })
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

    const totalElement = document.getElementById("total-anime");
    const ratedElement = document.getElementById("rated-anime");
    const averageElement = document.getElementById("average-rating");
    const highestElement = document.getElementById("highest-rating");

    if (totalElement) {
        totalElement.textContent = totalCount + " 部";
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
            count.textContent = ` (${maxCount}部)`;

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