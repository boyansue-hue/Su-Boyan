(() => {
  "use strict";

  const { api, extract, combine } = globalThis.BoyanWorks;
  const curated = globalThis.BOYAN_CURATED;
  const snapshot = globalThis.BOYAN_SNAPSHOT;
  const search = document.querySelector("#search");
  const works = document.querySelector("#works");
  const result = document.querySelector("#result-count");
  const sync = document.querySelector("#sync");
  const switcher = document.querySelector("#language");
  let language = "zh";
  let lastSync = snapshot?.checkedAt || "";
  let publications = combine(snapshot?.works || [], curated);

  const roles = {
    coFirst: { zh: "共同第一作者", en: "Co-first author" },
    corresponding: { zh: "通訊作者", en: "Corresponding author" },
    coCorresponding: { zh: "共同通訊作者", en: "Co-corresponding author" },
  };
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
    const link = element("a", item.title);
    link.href = item.link;
    if (item.kind) link.lang = "en";
    title.append(link);
    node.append(meta, title);
    if (item.authors) {
      const authors = authorsText(item.authors);
      if (roles[item.role]) {
        authors.append(element("span", roles[item.role][language], "pub-role"));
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
      result.textContent = language === "en" ? "No matches" : "查無結果";
    } else {
      result.textContent = language === "en"
        ? total + (total === 1 ? " publication" : " publications")
        : "共 " + total + " 篇";
    }
  }

  function render() {
    publications.sort(compareWorks);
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

  search.addEventListener("input", showWorks);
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
