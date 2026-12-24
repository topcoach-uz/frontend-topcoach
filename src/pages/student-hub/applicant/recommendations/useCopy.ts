import { useTranslation } from "react-i18next";
import { en, type Copy, type CopyKey } from "./copy.en";
import { kk } from "./copy.kk";
import { ru } from "./copy.ru";
import { uz } from "./copy.uz";

const dictionaries: Record<string, Copy> = { en, ru, uz, kk };

export type Translate = (key: CopyKey, values?: Record<string, string>) => string;

/** Feature copy in every app language; `recommendationLetters.*` in public/locales overrides it. */
export function useCopy(): Translate {
  const { t, i18n } = useTranslation();
  const language = (i18n?.language || "en").toLowerCase().split("-")[0];
  const copy = dictionaries[language] ?? en;
  return (key, values) =>
    String(t(`recommendationLetters.${key}`, { defaultValue: copy[key], ...values }));
}
