(() => {
  "use strict";

  const { api, extract, combine } = globalThis.BoyanWorks;
  const curated = globalThis.BOYAN_CURATED;
  const snapshot = globalThis.BOYAN_SNAPSHOT;
  const search = document.querySelector("#search");
  const year = document.querySelector("#year");
  const kind = document.querySelector("#kind");
  const role = document.querySelector("#role");
  const views = document.querySelectorAll("[data-view]");
  const works = document.querySelector("#works");
  const more = document.querySelector("#more");
  const clear = document.querySelector("#clear");
  const sync = document.querySelector("#sync");
  const switcher = document.querySelector("#language");
  const pageSize = 8;
  let visible = pageSize;
  let language = "zh";
  let currentView = "all";
  let lastSync = snapshot?.checkedAt || "";
  let publications = combine(snapshot?.works || [], curated);

  const roles = {
    coFirst: { zh: "共同第一作者", en: "Co-first author", group: "first" },
    corresponding: { zh: "通訊作者", en: "Corresponding author", group: "corresponding" },
    coCorresponding: { zh: "共同通訊作者", en: "Co-corresponding author", group: "corresponding" },
  };
  const labels = {
    research: { zh: "原著", en: "Original research" },
    case: { zh: "病例報告", en: "Case report" },
    correspondence: { zh: "來函與回覆", en: "Correspondence" },
  };
  const viewFilters = {
    all: () => true,
    scie: (item) => item.edition === "SCIE",
    featured: (item) => Boolean(item.featured),
  };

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
    const node = element("li", "", item.featured ? "selected-paper" : "");
    const meta = element("div", "", "pub-meta");
    if (item.year) meta.append(element("span", item.year, "pub-year"));
    if (item.journal) meta.append(element("span", item.journal, "journal"));
    if (item.edition) meta.append(element("span", item.edition, "edition"));
    const body = element("div", "", "pub-body");
    const title = element("h3", "", "pub-title");
    const link = element("a", item.title);
    link.href = item.link;
    if (item.kind) link.lang = "en";
    title.append(link);
    body.append(meta, title);
    if (item.authors) body.append(authorsText(item.authors));

    const notes = element("div", "", "pub-notes");
    if (item.featured) notes.append(element("span", language === "en" ? "Selected" : "代表作", "selected-label"));
    if (item.kind) notes.append(element("span", labels[item.kind][language]));
    if (item.role) notes.append(element("span", roles[item.role][language], "pub-role"));
    if (item.online) notes.append(element("span", language === "en" ? "Online first" : "線上先行發表"));
    if (item.doi) {
      const doiLink = element("a", "DOI ↗", "doi");
      doiLink.href = item.link;
      doiLink.setAttribute("aria-label", "DOI " + item.doi);
      notes.append(doiLink);
    }
    if (notes.childElementCount) body.append(notes);
    if (item.description) body.append(element("p", item.description[language], "featured-description"));
    node.append(body);
    return node;
  }

  function showWorks() {
    const term = search.value.trim().toLowerCase();
    const filtered = publications.filter((item) => {
      if (!viewFilters[currentView](item)) return false;
      if (year.value && item.year !== year.value) return false;
      if (kind.value && item.kind !== kind.value) return false;
      if (role.value && roles[item.role]?.group !== role.value) return false;
      return !term || [item.title, item.journal, item.doi, item.authors]
        .join(" ").toLowerCase().includes(term);
    });
    // Preserve reverse chronological order after the two selected studies.
    filtered.sort((a, b) => (a.featured ?? Number.MAX_SAFE_INTEGER) - (b.featured ?? Number.MAX_SAFE_INTEGER));
    works.replaceChildren(...filtered.slice(0, visible).map(publication));
    const total = filtered.length;
    const result = document.querySelector("#result-count");
    if (!total) {
      result.textContent = language === "en" ? "No matching publications." : "沒有符合條件的論文。";
    } else {
      const counts = Object.entries(labels).map(([key, label]) => {
        const count = filtered.filter((item) => item.kind === key).length;
        if (!count) return "";
        return label[language] + " " + count;
      });
      const summary = language === "en" ? total + (total === 1 ? " item" : " items") : "共 " + total + " 篇";
      result.textContent = [summary, ...counts.filter(Boolean)].join("　·　");
    }
    more.hidden = total <= visible;
    const next = Math.min(pageSize, total - visible);
    more.textContent = language === "en" ? "Show " + next + " more" : "再顯示 " + next + " 篇";
    clear.hidden = !term && !year.value && !kind.value && !role.value;
  }

  function render() {
    const selectedYear = year.value;
    const years = [...new Set(publications.map((item) => item.year).filter(Boolean))].sort().reverse();
    year.replaceChildren(new Option(language === "en" ? "All years" : "全部年份", ""));
    for (const value of years) year.add(new Option(value, value));
    if (years.includes(selectedYear)) year.value = selectedYear;
    for (const button of views) {
      const section = button.dataset.view;
      button.setAttribute("aria-pressed", String(currentView === section));
      button.querySelector(".view-count").textContent = publications.filter(viewFilters[section]).length;
    }
    if (lastSync) {
      const date = new Intl.DateTimeFormat(language === "en" ? "en" : "zh-TW", {
        timeZone: "Asia/Shanghai", dateStyle: "medium",
      }).format(new Date(lastSync));
      sync.textContent = language === "en" ? "ORCID sync · " + date : "ORCID 同步 · " + date;
    }
    showWorks();
  }

  const translations = [
    ["[data-en]", "textContent", "en"],
    ["[data-en-label]", "aria-label", "enLabel"],
    ["[data-en-alt]", "alt", "enAlt"],
    ["[data-en-placeholder]", "placeholder", "enPlaceholder"],
  ].flatMap(([selector, key, dataKey]) =>
    [...document.querySelectorAll(selector)].map((node) => ({
      node, key, zh: key === "textContent" ? node.textContent : node.getAttribute(key),
      en: node.dataset[dataKey],
    })));

  function setLanguage(value) {
    language = value;
    document.documentElement.lang = value === "zh" ? "zh-TW" : "en";
    document.title = value === "zh" ? "蘇柏諺 Boyan Su | 學術主頁" : "Boyan Su | Academic Homepage";
    for (const entry of translations) {
      if (entry.key === "textContent") entry.node.textContent = entry[value];
      else entry.node.setAttribute(entry.key, entry[value]);
    }
    switcher.textContent = value === "zh" ? "EN" : "中文";
    switcher.lang = value === "zh" ? "en" : "zh-TW";
    switcher.setAttribute("aria-label", value === "zh" ? "Switch to English" : "切換到中文");
    render();
  }

  function resetPage() {
    visible = pageSize;
    showWorks();
  }

  function clearFilters() {
    search.value = "";
    year.value = "";
    kind.value = "";
    role.value = "";
    visible = pageSize;
    render();
  }

  for (const button of views) {
    button.addEventListener("click", () => {
      currentView = button.dataset.view;
      clearFilters();
    });
  }
  search.addEventListener("input", resetPage);
  for (const field of [year, role, kind]) field.addEventListener("change", resetPage);
  clear.addEventListener("click", () => {
    clearFilters();
    search.focus();
  });
  more.addEventListener("click", () => {
    const priorCount = visible;
    visible += pageSize;
    showWorks();
    works.children[priorCount]?.querySelector("a")?.focus({ preventScroll: true });
  });
  switcher.addEventListener("click", () => {
    setLanguage(language === "zh" ? "en" : "zh");
    try { localStorage.setItem("boyan-site-language", language); } catch { /* Storage can be off. */ }
  });

  let initial = new URLSearchParams(location.search).get("lang");
  if (!initial) {
    try { initial = localStorage.getItem("boyan-site-language"); } catch { /* Storage can be off. */ }
  }
  setLanguage(initial === "en" ? "en" : "zh");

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
