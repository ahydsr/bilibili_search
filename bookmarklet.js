(async () => {
  const normalize = (text) => (text || "").normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
  const matchText = (text) => normalize(text).replace(/\s+/g, "").replace(/[~〜]/g, "ー");
  const originalDisplays = new WeakMap();

  try {
    const url = new URL(location.href);
    let query = url.searchParams.get("bse_filter") || "";
    if (!query) {
      query = prompt("タイトルに含める語を入力してください", url.searchParams.get("keyword") || "") || "";
    }
    query = query.trim();
    if (!query) return;

    const terms = query.split(/\s+/).filter(Boolean).map(matchText);
    const desktopList = document.querySelector(".video-list.row");

    if (!desktopList && location.hostname === "m.bilibili.com" &&
        location.pathname.startsWith("/search")) {
      const searchKeyword = url.searchParams.get("keyword") || query;
      const mobileRoot = document.querySelector(".m-search-result") ||
        document.querySelector("main") || document.body;
      const resultLists = [...document.querySelectorAll(
        ".m-search-result .video-list, .video-list:not(.row)"
      )];
      const currentList = resultLists[0] || null;
      const host = currentList ? currentList.parentElement : mobileRoot;
      const priorResults = document.querySelector("#bse-api-results");
      if (priorResults) priorResults.remove();

      let status = document.querySelector("[data-bse-api-status]");
      if (!status) {
        status = document.createElement("div");
        status.dataset.bseApiStatus = "true";
        status.setAttribute("role", "status");
        status.style.cssText = "padding:12px;color:#555;font-size:14px";
      }
      if (currentList) host.insertBefore(status, currentList);
      else if (!status.isConnected) host.prepend(status);

      const getWbiMixinKey = async () => {
        const response = await fetch("https://api.bilibili.com/x/web-interface/nav", {
          credentials: "include"
        });
        if (!response.ok) {
          throw new Error("署名キーの取得に失敗しました (HTTP " + response.status + ")");
        }
        const payload = await response.json();
        const wbiImage = payload && payload.data && payload.data.wbi_img;
        if (!wbiImage || !wbiImage.img_url || !wbiImage.sub_url) {
          throw new Error("Bilibiliの署名キーを読み取れませんでした");
        }
        const getKey = (imageUrl) => imageUrl.split("/").pop().split(".")[0];
        const originalKey = getKey(wbiImage.img_url) + getKey(wbiImage.sub_url);
        const permutation = [
          46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35,
          27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13,
          37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4,
          22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52
        ];
        return permutation.map((index) => originalKey[index]).join("").slice(0, 32);
      };
      const md5 = (text) => {
        const bytes = Array.from(new TextEncoder().encode(text));
        const bitLength = bytes.length * 8;
        bytes.push(128);
        while (bytes.length % 64 !== 56) bytes.push(0);
        const lowBits = bitLength >>> 0;
        const highBits = Math.floor(bitLength / 4294967296);
        for (let index = 0; index < 4; index++) bytes.push((lowBits >>> (index * 8)) & 255);
        for (let index = 0; index < 4; index++) bytes.push((highBits >>> (index * 8)) & 255);

        const shifts = [
          7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
          5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
          4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
          6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21
        ];
        const constants = Array.from(
          { length: 64 },
          (_value, index) => Math.floor(Math.abs(Math.sin(index + 1)) * 4294967296) >>> 0
        );
        let a0 = 0x67452301;
        let b0 = 0xefcdab89;
        let c0 = 0x98badcfe;
        let d0 = 0x10325476;

        for (let offset = 0; offset < bytes.length; offset += 64) {
          const words = [];
          for (let index = 0; index < 16; index++) {
            const start = offset + index * 4;
            words[index] = (
              bytes[start] |
              (bytes[start + 1] << 8) |
              (bytes[start + 2] << 16) |
              (bytes[start + 3] << 24)
            ) >>> 0;
          }

          let a = a0;
          let b = b0;
          let c = c0;
          let d = d0;
          for (let index = 0; index < 64; index++) {
            let f;
            let wordIndex;
            if (index < 16) {
              f = (b & c) | (~b & d);
              wordIndex = index;
            } else if (index < 32) {
              f = (d & b) | (~d & c);
              wordIndex = (5 * index + 1) % 16;
            } else if (index < 48) {
              f = b ^ c ^ d;
              wordIndex = (3 * index + 5) % 16;
            } else {
              f = c ^ (b | ~d);
              wordIndex = (7 * index) % 16;
            }
            const sum = (a + f + constants[index] + words[wordIndex]) >>> 0;
            const rotated = ((sum << shifts[index]) | (sum >>> (32 - shifts[index]))) >>> 0;
            a = d;
            d = c;
            c = b;
            b = (b + rotated) >>> 0;
          }
          a0 = (a0 + a) >>> 0;
          b0 = (b0 + b) >>> 0;
          c0 = (c0 + c) >>> 0;
          d0 = (d0 + d) >>> 0;
        }

        return [a0, b0, c0, d0].map((word) =>
          [0, 8, 16, 24].map((shift) =>
            ((word >>> shift) & 255).toString(16).padStart(2, "0")
          ).join("")
        ).join("");
      };
      const nativeRequest = performance.getEntriesByType("resource")
        .map((entry) => entry.name)
        .find((name) => name.includes("/x/web-interface/wbi/search/all/v2"));
      const nativeParams = nativeRequest
        ? new URL(nativeRequest).searchParams
        : null;

      const requestPage = async (page, mixinKey) => {
        const params = {};
        if (nativeParams) {
          for (const [key, value] of nativeParams.entries()) {
            if (key !== "keyword" && key !== "page" && key !== "w_rid" && key !== "wts") {
              params[key] = value;
            }
          }
        }
        params.keyword = searchKeyword;
        params.page = String(page);
        params.page_size = params.page_size || "20";
        params.web_location = params.web_location || "1280306";
        params.platform = params.platform || "h5";
        params["x-bili-locale-json"] = params["x-bili-locale-json"] ||
          "{\"c_locale\":{\"language\":\"zh\",\"script\":\"Hans\"},\"always_translate\":false}";
        params["x-bili-device-req-json"] = params["x-bili-device-req-json"] ||
          "{\"platform\":\"web\",\"device\":\"pc\",\"spmid\":\"333.938\",\"mobi_app\":\"web_cn\"}";
        params.wts = String(Math.floor(Date.now() / 1000));
        const query = Object.keys(params).sort().map((key) =>
          encodeURIComponent(key) + "=" +
            encodeURIComponent(params[key]).replace(/[!'()*]/g, "")
        ).join("&");
        params.w_rid = md5(query + mixinKey);

        const apiUrl = new URL("https://api.bilibili.com/x/web-interface/wbi/search/all/v2");
        for (const [key, value] of Object.entries(params)) {
          apiUrl.searchParams.set(key, value);
        }
        const response = await fetch(apiUrl.href, { credentials: "include" });
        if (!response.ok) {
          throw new Error(page + "ページ目の取得に失敗しました (HTTP " + response.status + ")");
        }
        const payload = await response.json();
        if (!payload || payload.code !== 0) {
          throw new Error("Bilibili APIエラー: " +
            (payload && payload.message ? payload.message : "応答を確認できません"));
        }
        if (!payload.data || !Array.isArray(payload.data.result)) {
          throw new Error(page + "ページ目の検索結果を読み取れませんでした");
        }
        if (Number(payload.data.page) !== page) {
          throw new Error(page + "ページ目ではない検索結果が返されました");
        }
        const videos = payload.data.result.find((group) => group.result_type === "video");
        if (!videos || !Array.isArray(videos.data)) {
          throw new Error(page + "ページ目の動画一覧を読み取れませんでした");
        }
        return Object.assign({}, payload.data, { result: videos.data });
      };
      const getPlainTitle = (value) => {
        const parsed = new DOMParser().parseFromString(String(value || ""), "text/html");
        return (parsed.body.textContent || "").replace(/\s+/g, " ").trim();
      };
      const pause = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

      try {
        status.textContent = "Bilibiliから検索結果を取得しています...";
        const mixinKey = await getWbiMixinKey();
        const firstPage = await requestPage(1, mixinKey);
        const pageCount = Number(firstPage.numPages);
        if (!Number.isInteger(pageCount) || pageCount < 1) {
          throw new Error("検索ページ数を確認できませんでした");
        }
        if (pageCount > 50) {
          throw new Error("検索結果が50ページを超えています。Bilibiliの取得上限を確認してください");
        }

        const allResults = firstPage.result.slice();
        for (let start = 2; start <= pageCount; start += 4) {
          const end = Math.min(start + 3, pageCount);
          status.textContent = "全" + pageCount + "ページ中 " + start + "〜" + end +
            "ページを取得しています...";
          const batch = await Promise.all(
            Array.from({ length: end - start + 1 }, (_value, index) =>
              requestPage(start + index, mixinKey)
            )
          );
          for (const pageData of batch) allResults.push(...pageData.result);
          if (end < pageCount) await pause(150);
        }

        const seen = new Set();
        const found = [];
        for (const item of allResults) {
          const key = item.bvid || (item.aid ? String(item.aid) : "");
          if (!key || seen.has(key)) continue;
          seen.add(key);
          const title = getPlainTitle(item.title);
          if (terms.every((term) => matchText(title).includes(term))) {
            found.push({ item, title });
          }
        }

        let style = document.querySelector("#bse-api-style");
        if (!style) {
          style = document.createElement("style");
          style.id = "bse-api-style";
          document.head.append(style);
        }
        style.textContent =
          ".bse-api-card{display:flex;gap:12px;padding:12px;color:#18191c;text-decoration:none;" +
          "border-bottom:1px solid #eee;background:#fff}" +
          ".bse-api-card img{width:128px;height:80px;flex:none;object-fit:cover;border-radius:5px;" +
          "background:#eee}" +
          ".bse-api-card-body{min-width:0;display:flex;flex-direction:column;justify-content:space-between}" +
          ".bse-api-card-title{font-size:14px;line-height:1.45;display:-webkit-box;" +
          "-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}" +
          ".bse-api-card-meta{margin-top:8px;color:#888;font-size:12px}";

        const resultsContainer = document.createElement("div");
        resultsContainer.id = "bse-api-results";
        for (const result of found) {
          const item = result.item;
          const videoId = item.bvid
            ? encodeURIComponent(item.bvid)
            : "av" + encodeURIComponent(String(item.aid));
          const card = document.createElement("a");
          card.className = "bse-api-card";
          card.href = "https://www.bilibili.com/video/" + videoId;
          const image = document.createElement("img");
          image.loading = "lazy";
          image.alt = "";
          const cover = item.pic || item.cover || "";
          if (cover) image.src = cover.startsWith("//") ? "https:" + cover : cover.replace(/^http:/, "https:");
          const body = document.createElement("div");
          body.className = "bse-api-card-body";
          const title = document.createElement("div");
          title.className = "bse-api-card-title";
          title.textContent = result.title;
          const metadata = document.createElement("div");
          metadata.className = "bse-api-card-meta";
          metadata.textContent = [item.author || "", item.duration || ""].filter(Boolean).join(" / ");
          body.append(title, metadata);
          card.append(image, body);
          resultsContainer.append(card);
        }
        if (!found.length) {
          const empty = document.createElement("p");
          empty.style.cssText = "padding:12px;color:#555";
          empty.textContent = "一致する動画がありません。";
          resultsContainer.append(empty);
        }

        if (currentList) {
          host.insertBefore(resultsContainer, currentList);
          for (const list of resultLists) {
            list.style.setProperty("display", "none", "important");
          }
        } else {
          host.append(resultsContainer);
        }
        status.textContent = pageCount + "ページ・" + allResults.length.toLocaleString("ja-JP") +
          "件を取得して照合しました。一致: " + found.length + "件。";
      } catch (error) {
        status.textContent = "検索結果を取得できませんでした: " + error.message;
        throw error;
      }
      return;
    }

    const mobileRoot = document.querySelector(".m-search-result") ||
      document.querySelector(".video-list:not(.row)");

    if (!desktopList && mobileRoot) {
      const cards = () => {
        const found = new Set();
        const titleElements = document.querySelectorAll(
          ".info .title, h2.title, .title, [class*='video-title'], h2, h3"
        );
        for (const title of titleElements) {
          if (!title.textContent.trim()) continue;
          const card = title.closest(
            ".card-box, [data-aid], [class*='video'][class*='card'], [class*='video'][class*='item'], article, li"
          );
          if (card) found.add(card);
        }
        return [...found];
      };
      if (!cards().length) {
        throw new Error("モバイル検索結果がまだ読み込まれていません。表示後にもう一度実行してください。");
      }

      let filterStyle = document.querySelector("#bse-mobile-filter-style");
      if (!filterStyle) {
        filterStyle = document.createElement("style");
        filterStyle.id = "bse-mobile-filter-style";
        document.head.append(filterStyle);
      }
      filterStyle.textContent =
        "[data-bse-filter-hide='true'] { display: none !important; }";

      let status = document.querySelector("[data-bse-filter-status]");
      if (!status) {
        status = document.createElement("div");
        status.dataset.bseFilterStatus = "true";
        status.setAttribute("role", "status");
        status.style.cssText = "padding:10px;color:#555;font-size:14px";
        cards()[0].before(status);
      }

      let observer;
      let applyScheduled = false;
      const scheduleApply = () => {
        if (applyScheduled) return;
        applyScheduled = true;
        requestAnimationFrame(() => {
          applyScheduled = false;
          apply();
        });
      };
      const setVisible = (card, visible) => {
        if (visible) {
          delete card.dataset.bseFilterHide;
          const original = originalDisplays.get(card);
          if (original) {
            card.hidden = false;
            if (original.value) card.style.setProperty("display", original.value, original.priority);
            else card.style.removeProperty("display");
            originalDisplays.delete(card);
          } else if (card.hidden || card.style.getPropertyValue("display") === "none") {
            card.hidden = false;
            card.style.removeProperty("display");
          }
          return;
        }

        if (card.hidden &&
            card.style.getPropertyValue("display") === "none" &&
            card.style.getPropertyPriority("display") === "important") return;
        if (!originalDisplays.has(card)) {
          originalDisplays.set(card, {
            value: card.style.getPropertyValue("display"),
            priority: card.style.getPropertyPriority("display")
          });
        }
        card.hidden = true;
        card.dataset.bseFilterHide = "true";
        card.style.setProperty("display", "none", "important");
      };

      const apply = () => {
        let matched = 0;
        let hidden = 0;
        const allCards = cards();
        for (const card of allCards) {
          if (!card.dataset.bseFilterStyleWatching) {
            card.dataset.bseFilterStyleWatching = "true";
            observer.observe(card, { attributes: true, attributeFilter: ["style"] });
          }
          const titleElement = card.querySelector(".info .title, h2.title, .title");
          const title = matchText(titleElement ? titleElement.textContent : "");
          const keep = terms.every((term) => title.includes(term));
          setVisible(card, keep);
          if (keep) matched++;
          else hidden++;
        }
        status.textContent = "対象カード: " + allCards.length +
          "件 / 一致: " + matched + "件 / 非表示: " + hidden + "件。";
      };

      observer = new MutationObserver(scheduleApply);
      observer.observe(document.body, { childList: true, subtree: true });
      apply();
      return;
    }

    if (!desktopList) {
      const isSearchPage = location.hostname === "search.bilibili.com" ||
        ((location.hostname === "www.bilibili.com" || location.hostname === "m.bilibili.com") &&
          location.pathname.startsWith("/search"));
      if (isSearchPage) {
        throw new Error("検索結果の一覧を認識できませんでした。検索結果が表示された後に実行してください。");
      }

      const characters = Array.from(query);
      const hasCjk = characters.some((character) => /[\u3040-\u30ff\u3400-\u9fff]/.test(character));
      const keyword = hasCjk && !/\s/.test(query) && characters.length > 8
        ? characters.slice(0, 7).join("")
        : query;
      const search = new URL("https://m.bilibili.com/search");
      search.searchParams.set("keyword", keyword);
      search.searchParams.set("from_source", "websearch");
      search.searchParams.set("bse_filter", query);
      alert("Bilibiliの検索結果を開きます。結果が表示されたら、このブックマークレットをもう一度実行してください。");
      location.assign(search.href);
      return;
    }

    const status = document.createElement("div");
    status.setAttribute("role", "status");
    status.style.cssText = "padding:10px;color:#555;font-size:14px";
    desktopList.before(status);
    const getItems = (root) => {
      const list = root.querySelector(".video-list.row");
      return list ? [...list.children].filter((item) => item.querySelector('a[href*="/video/"]')) : [];
    };
    const getKey = (item) => {
      const link = item.querySelector('a[href*="/video/"]');
      return link ? new URL(link.href, location.href).pathname : "";
    };
    const getTitle = (item) => {
      const link = item.querySelector('a[href*="/video/"]');
      const title = item.querySelector("h3,h2") ||
        item.querySelector('[class*="title"]') ||
        (link && link.querySelector("[title]"));
      return title
        ? title.getAttribute("title") || title.textContent || title.getAttribute("aria-label")
        : link && (link.getAttribute("title") || link.textContent) || "";
    };
    const matches = (item) => {
      const title = matchText(getTitle(item));
      return terms.every((term) => title.includes(term));
    };
    const pageNumbers = [...document.querySelectorAll(".vui_pagenation--btn-num")]
      .map((button) => Number.parseInt(button.textContent.trim(), 10))
      .filter((page) => Number.isInteger(page) && page > 0);
    const lastPage = Math.max(1, ...pageNumbers);
    const seen = new Set();
    const found = [];

    for (const item of getItems(document)) {
      const key = getKey(item);
      if (key && !seen.has(key)) {
        seen.add(key);
        if (matches(item)) found.push(item);
      }
    }

    const base = new URL(location.href);
    base.searchParams.delete("page");
    base.searchParams.delete("o");
    base.searchParams.delete("bse_filter");

    for (let start = 2; start <= lastPage; start += 12) {
      const end = Math.min(start + 11, lastPage);
      status.textContent = "検索結果を取得中... " + start + "〜" + end + " / " + lastPage + "ページ";
      const pages = await Promise.all(
        Array.from({ length: end - start + 1 }, async (_value, index) => {
          const page = start + index;
          const pageUrl = new URL(base);
          pageUrl.searchParams.set("page", String(page));
          const response = await fetch(pageUrl.href, { credentials: "same-origin" });
          if (!response.ok) throw new Error(page + "ページ目の取得に失敗しました (HTTP " + response.status + ")");
          const pageDocument = new DOMParser().parseFromString(await response.text(), "text/html");
          if (!pageDocument.querySelector(".video-list.row")) {
            throw new Error(page + "ページ目の検索結果を読み取れませんでした");
          }
          return getItems(pageDocument);
        })
      );

      for (const items of pages) {
        for (const item of items) {
          const key = getKey(item);
          if (key && !seen.has(key)) {
            seen.add(key);
            if (matches(item)) found.push(item.cloneNode(true));
          }
        }
      }
    }

    desktopList.replaceChildren(...found);
    document.querySelectorAll(".vui_pagenation").forEach((nav) => nav.style.display = "none");
    status.textContent = found.length
      ? found.length + "件の一致する動画を表示しています。"
      : "一致する動画がありません。";
    if (!found.length) desktopList.textContent = "一致する動画がありません。";
  } catch (error) {
    console.error("Bilibili title filter failed:", error);
    alert("タイトル絞り込みに失敗しました: " + error.message);
  }
})();
