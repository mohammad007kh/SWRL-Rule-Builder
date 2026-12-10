// The active language for the components. App provides it; switching re-renders without a reload.

import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import { type I18n, makeI18n } from './i18n';

export const I18nContext = createContext<I18n>(makeI18n('en'));

export function useI18n(): I18n {
  return useContext(I18nContext);
}
