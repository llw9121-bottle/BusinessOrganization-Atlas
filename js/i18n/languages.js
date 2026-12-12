export const languageMeta = {
    en: { htmlLang: "en", name: "English" },
    zh: { htmlLang: "zh-CN", name: "简体中文" },
    ja: { htmlLang: "ja", name: "日本語" },
    ko: { htmlLang: "ko", name: "한국어" },
    es: { htmlLang: "es", name: "Español" },
    fr: { htmlLang: "fr", name: "Français" }
};

export const defaultLanguage = "en";

export function browserLanguage(locale) {
    const language = locale?.toLowerCase().split(/[-_]/, 1)[0];
    return Object.hasOwn(languageMeta, language) ? language : defaultLanguage;
}
