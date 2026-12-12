(() => {
  "use strict";

  const { api, extract, combine } = globalThis.BoyanWorks;
  const curated = globalThis.BOYAN_CURATED;
  const snapshot = globalThis.BOYAN_SNAPSHOT;
  const search = document.querySelector("#search");
  const works = document.querySelector("#works");
  const result = document.querySelector("#result-count");
  const sync = document.querySelector("#sync");
  const languageButtons = document.querySelectorAll("[data-language]");
  const storageKey = "boyan-site-language";
  let language = "en";
  let lastSync = snapshot?.checkedAt || "";
  let publications = combine(snapshot?.works || [], curated);

  const roles = {
    coFirst: { "zh-TW": "共同第一作者", "zh-CN": "共同第一作者", en: "Co-first author" },
    corresponding: { "zh-TW": "通訊作者", "zh-CN": "通讯作者", en: "Corresponding author" },
    coCorresponding: { "zh-TW": "共同通訊作者", "zh-CN": "共同通讯作者", en: "Co-corresponding author" },
  };
  const noResults = { "zh-TW": "查無符合的論文", "zh-CN": "未找到相关论文", en: "No matching publications" };
  const synced = { "zh-TW": "ORCID 同步", "zh-CN": "ORCID 同步", en: "ORCID updated" };
  // Keep original studies first, followed by the case report and correspondence.
  // Unreviewed ORCID items stay in the list without a guessed article type or JIF.
  const order = { research: 0, case: 1, correspondence: 2 };

  function compareWorks(a, b) {
    const group = (order[a.kind] ?? 3) - (order[b.kind] ?? 3);
    if (group) return group;
    if (a.kind === "research") {
      const priority = (a.priority ?? Number.MAX_SAFE_INTEGER) - (b.priority ?? Number.MAX_SAFE_INTEGER);
      if (priority) return priority;
    }
    if (a.kind === "correspondence") {
      const byImpact = (b.jif2025 ?? -1) - (a.jif2025 ?? -1);
      if (byImpact) return byImpact;
    }
    return b.date.localeCompare(a.date) || a.title.localeCompare(b.title);
  }

  function element(kind, value, className) {
    const node = document.createElement(kind);
    if (value) node.textContent = value;
    if (className) node.className = className;
    return node;
  }

  function authorsText(authors) {
    const paragraph = element("p", "", "pub-authors");
    authors.split(/(\bBoyan Su\b|\bSu B\b)/g).forEach((text, index) => {
      if (index % 2 === 1) paragraph.append(element("strong", text));
      else paragraph.append(text);
    });
    return paragraph;
  }

  function publication(item) {
    const node = element("li");
    const meta = element("div", "", "pub-meta");
    meta.translate = false;
    if (item.journal) meta.append(element("span", item.journal, "journal"));
    if (item.year) meta.append(element("span", item.year, "pub-year"));
    if (item.edition) meta.append(element("span", item.edition, "edition"));
    if (item.doi) {
      const doiLink = element("a", "DOI ↗", "doi");
      doiLink.href = item.link;
      doiLink.setAttribute("aria-label", "DOI " + item.doi);
      meta.append(doiLink);
    }
    const title = element("h3", "", "pub-title");
    title.translate = false;
    const link = element("a", item.title);
    link.href = item.link;
    if (item.kind) link.lang = "en";
    title.append(link);
    node.append(meta, title);
    if (item.authors) {
      const authors = authorsText(item.authors);
      authors.translate = false;
      if (roles[item.role]) {
        const role = element("span", roles[item.role][language], "pub-role");
        role.translate = true;
        authors.append(role);
      }
      node.append(authors);
    }
    return node;
  }

  function showWorks() {
    const term = search.value.trim().toLowerCase();
    const filtered = publications.filter((item) =>
      !term || [item.title, item.journal, item.doi, item.authors, item.year]
        .join(" ").toLowerCase().includes(term)
    );
    works.replaceChildren(...filtered.map(publication));
    const total = filtered.length;
    if (!total) {
      result.textContent = noResults[language];
    } else {
      result.textContent = language === "en"
        ? total + (total === 1 ? " publication" : " publications")
        : "共 " + total + " 篇";
    }
  }

  function render() {
    publications.sort(compareWorks);
    if (lastSync) {
      const date = new Intl.DateTimeFormat(language, {
        timeZone: "Asia/Shanghai", dateStyle: "medium",
      }).format(new Date(lastSync));
      sync.textContent = synced[language] + " · " + date;
    }
    showWorks();
  }

  // The English text in the HTML also serves as the no-script fallback.
  const translations = [
    ["", "textContent"],
    ["-label", "aria-label"],
    ["-alt", "alt"],
    ["-placeholder", "placeholder"],
    ["-content", "content"],
  ].flatMap(([suffix, key]) =>
    [...document.querySelectorAll("[data-tw" + suffix + "]")].map((node) => ({
      node, key,
      en: key === "textContent" ? node.textContent : node.getAttribute(key),
      "zh-TW": node.getAttribute("data-tw" + suffix),
      "zh-CN": node.getAttribute("data-cn" + suffix),
    })));

  function setLanguage(value) {
    language = value;
    document.documentElement.lang = language;
    for (const entry of translations) {
      if (entry.key === "textContent") entry.node.textContent = entry[value];
      else entry.node.setAttribute(entry.key, entry[value]);
    }
    for (const button of languageButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.language === language));
    }
    document.querySelector(".name-secondary").lang = value === "en" ? "zh-TW" : "en";
    render();
  }

  function browserLocale(tag) {
    const parts = String(tag || "").toLowerCase().replaceAll("_", "-").split("-");
    if (parts[0] === "en") return "en";
    if (!["zh", "yue", "cmn"].includes(parts[0])) return null;
    // A requested script takes precedence over a region, e.g. zh-Hans-HK.
    if (parts.includes("hant")) return "zh-TW";
    if (parts.includes("hans")) return "zh-CN";
    if (parts.some((part) => ["tw", "hk", "mo"].includes(part))) return "zh-TW";
    if (parts.some((part) => ["cn", "sg", "my"].includes(part))) return "zh-CN";
    if (parts[0] === "yue") return "zh-TW";
    return parts.length === 1 ? "zh-CN" : null;
  }

  function explicitLocale(value) {
    // Earlier versions stored "zh" for Traditional Chinese.
    if (value === "zh") return "zh-TW";
    return browserLocale(value);
  }

  function initialLanguage() {
    const linked = explicitLocale(new URLSearchParams(location.search).get("lang"));
    if (linked) return linked;
    try {
      const saved = explicitLocale(localStorage.getItem(storageKey));
      if (saved) return saved;
    } catch { /* The visitor may have disabled storage. */ }
    const preferences = navigator.languages?.length ? navigator.languages : [navigator.language];
    for (const tag of preferences) {
      const match = browserLocale(tag);
      if (match) return match;
    }
    return "en";
  }

  search.addEventListener("input", showWorks);
  for (const button of languageButtons) {
    button.addEventListener("click", () => {
      const next = button.dataset.language;
      if (language !== next) setLanguage(next);
      try { localStorage.setItem(storageKey, next); } catch { /* Storage is optional. */ }
      // Keep the current section and search term while making the URL shareable.
      const url = new URL(location.href);
      url.searchParams.set("lang", next);
      try { history.replaceState(history.state, "", url.href); } catch { /* Local file preview. */ }
    });
  }
  setLanguage(initialLanguage());

  // Leave the cached list visible if ORCID is unavailable.
  fetch(api, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(7000) })
    .then((response) => {
      if (!response.ok) throw new Error("ORCID HTTP " + response.status);
      return response.json();
    })
    .then((response) => {
      const fresh = extract(response);
      publications = combine(fresh, curated);
      lastSync = new Date().toISOString();
      render();
    })
    .catch(() => {});
})();
