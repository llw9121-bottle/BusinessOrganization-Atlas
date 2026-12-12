import { defaultLanguage } from "../js/i18n/languages.js";

// These are interface defaults, not a guess at an individual visitor's language.
const regions = {
    zh: ["CN", "HK", "MO", "TW"],
    ja: ["JP"],
    ko: ["KR", "KP"],
    es: ["ES", "MX", "AR", "BO", "CL", "CO", "CR", "CU", "DO", "EC", "SV", "GQ", "GT", "HN", "NI", "PA", "PY", "PE", "PR", "UY", "VE"],
    fr: ["FR", "MC", "BJ", "BF", "BI", "CF", "TD", "KM", "CG", "CD", "CI", "DJ", "GA", "GN", "HT", "MG", "ML", "NE", "SN", "TG", "GF", "GP", "MQ", "YT", "NC", "PF", "RE", "BL", "MF", "PM", "WF"]
};

export function languageForCountry(country) {
    const code = typeof country === "string" ? country.trim().toUpperCase() : "";
    return Object.keys(regions).find(key => regions[key].includes(code)) ?? defaultLanguage;
}

export async function onRequestGet({ request, next }) {
    const response = await next();
    if (response.status !== 200 || !response.headers.get("content-type")?.startsWith("text/html")) return response;

    const language = languageForCountry(request.cf?.country);
    const page = new Response(response.body, response);
    // A cached entry document must not supply another visitor's default.
    page.headers.set("Cache-Control", "private, no-store");
    page.headers.delete("ETag");
    page.headers.delete("Last-Modified");
    return new HTMLRewriter().on("html", {
        element(root) { root.setAttribute("data-default-language", language); }
    }).transform(page);
}
