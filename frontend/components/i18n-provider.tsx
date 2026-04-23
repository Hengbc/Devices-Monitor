"use client"

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"

import {
  type AppLanguage,
  getHtmlLang,
  getTranslation,
  LANGUAGE_STORAGE_KEY,
  languageOptions,
  localeByLanguage,
} from "@/lib/i18n"

interface I18nContextValue {
  language: AppLanguage
  locale: string
  setLanguage: (language: AppLanguage) => void
  t: (message: string, variables?: Record<string, string | number>) => string
}

const I18nContext = createContext<I18nContextValue | null>(null)

function resolveInitialLanguage(): AppLanguage {
  if (typeof window === "undefined") {
    return "en"
  }

  const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY)
  if (stored === "en" || stored === "cn" || stored === "vn") {
    return stored
  }
  if (stored === "zn") {
    return "cn"
  }

  const browserLanguage = window.navigator.language.toLowerCase()
  if (browserLanguage.startsWith("zh")) {
    return "cn"
  }
  if (browserLanguage.startsWith("vi")) {
    return "vn"
  }
  return "en"
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<AppLanguage>("en")

  useEffect(() => {
    setLanguage(resolveInitialLanguage())
  }, [])

  useEffect(() => {
    if (typeof window === "undefined") {
      return
    }

    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language)
    document.documentElement.lang = getHtmlLang(language)
  }, [language])

  const value = useMemo<I18nContextValue>(
    () => ({
      language,
      locale: localeByLanguage[language],
      setLanguage,
      t: (message, variables) => getTranslation(language, message, variables),
    }),
    [language],
  )

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n() {
  const context = useContext(I18nContext)
  if (!context) {
    throw new Error("useI18n must be used within I18nProvider.")
  }
  return context
}

export { languageOptions }
