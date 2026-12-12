(() => {
  "use strict";

  const orcid = "0000-0002-9788-0440";
  const profile = "https://orcid.org/" + orcid;
  const api = "https://pub.orcid.org/v3.0/" + orcid + "/works";

  function normalizeDoi(value) {
    const candidate = String(value || "").trim()
      .replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, "").toLowerCase();
    return /^10\.\d{4,9}\/[^\s<>"\\]+$/i.test(candidate) ? candidate : "";
  }

  function externalDoi(source) {
    const ids = source?.["external-ids"]?.["external-id"] || [];
    const match = ids.find((entry) => entry["external-id-type"] === "doi" &&
      entry["external-id-relationship"] === "self" && normalizeDoi(entry["external-id-value"]));
    return normalizeDoi(match?.["external-id-value"]);
  }

  function dateFrom(source) {
    const date = source["publication-date"];
    const year = date?.year?.value || "";
    const parts = [year, date?.month?.value, date?.day?.value].filter(Boolean);
    return /^\d{4}$/.test(year) ? parts.join("-") : "";
  }

  function extract(payload) {
    if (!Array.isArray(payload?.group)) throw new Error("Invalid ORCID response");
    const works = [];
    for (const group of payload.group) {
      const summaries = group["work-summary"];
      if (!Array.isArray(summaries)) throw new Error("Invalid ORCID work group");
      const preferred = summaries.find((item) =>
        item.visibility === "public" && item.title?.title?.value?.trim());
      if (!preferred) continue;
      works.push({
        title: preferred.title.title.value.trim(),
        doi: externalDoi(preferred) || externalDoi(group),
        journal: preferred["journal-title"]?.value || "",
        date: dateFrom(preferred),
        type: preferred.type || "",
        putCode: Number.isSafeInteger(preferred["put-code"]) ? preferred["put-code"] : null,
      });
    }
    return works;
  }

  function normalizeTitle(value) {
    return value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  }

  function combine(orcidWorks, curated) {
    const seenIdentifiers = new Set();
    const seenTitles = new Map();
    const items = [];
    for (const work of [...curated.supplements, ...orcidWorks]) {
      const doi = normalizeDoi(work.doi);
      const titleKey = normalizeTitle(work.title);
      const identifier = doi || (work.putCode ? "orcid:" + work.putCode : titleKey);
      if (seenIdentifiers.has(identifier)) continue;
      if (titleKey.length >= 24 && seenTitles.has(titleKey) &&
          (!doi || !seenTitles.get(titleKey))) continue;
      seenIdentifiers.add(identifier);
      seenTitles.set(titleKey, doi);
      const details = Object.hasOwn(curated.details, doi) ? curated.details[doi] : {};
      const link = doi
        ? "https://doi.org/" + doi.split("/").map(encodeURIComponent).join("/")
        : (work.putCode ? profile + "/work/" + work.putCode : profile);
      const date = details.online || work.date;
      items.push({ ...work, ...details, doi, link, date, year: date.slice(0, 4) });
    }
    return items.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
  }

  const methods = { orcid, profile, api, extract, combine };
  if (typeof module === "object" && module.exports) module.exports = methods;
  else globalThis.BoyanWorks = methods;
})();
