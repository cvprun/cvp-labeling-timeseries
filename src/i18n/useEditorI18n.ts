import {useTranslation} from 'react-i18next';

/** 시계열 편집기의 i18next 네임스페이스. host 가 `editorTsI18n` 으로 등록한다. */
export const I18N_NS = 'editorTs';

/** 시계열 편집기의 문구. 키는 `annotate.…` 그대로이고 문구는 이 편집기의 `locales/*.json` 에 있다. */
export function useEditorI18n() {
  const {t} = useTranslation(I18N_NS);
  return {t};
}
