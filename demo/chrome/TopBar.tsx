import {Download, FilePlus, Tags, Trash2} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import type {TsSample} from '@cvprun/labeling-timeseries';

import CvpLogo from '~/chrome/CvpLogo';
import {
  GitHubIcon,
  ICON_LINK_CLASS,
  LanguageSwitcher,
  ThemeSwitcher,
} from '~/chrome/Switchers';
import {Button} from '~/ui/button';

export const REPOSITORY_URL = 'https://github.com/cvprun/cvp-labeling-timeseries';
export const HOME_URL = 'https://www.cvp.run';

const SELECT_CLASS =
  'h-8 rounded-md border border-input bg-background px-2 text-sm focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none';

export interface TopBarProps {
  samples: readonly TsSample[];
  openSampleId: string | null;
  onOpenSample: (sampleId: string) => void;
  onAddFiles: () => void;
  onOpenClasses: () => void;
  onExportSample: () => void;
  onExportAll: () => void;
  onClearAll: () => void;
}

/**
 * 위 띠: CVP 로고(홈페이지) · 앱 이름 · 샘플 고르기 · 파일 추가 · 클래스 · 내보내기 · 모두 지우기 · 언어 · 테마 ·
 * 저장소.
 */
export default function TopBar({
  samples,
  openSampleId,
  onOpenSample,
  onAddFiles,
  onOpenClasses,
  onExportSample,
  onExportAll,
  onClearAll,
}: TopBarProps) {
  const {t} = useTranslation();
  const hasSamples = samples.length > 0;

  return (
    <header className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
      <a
        href={HOME_URL}
        target="_blank"
        rel="noreferrer"
        aria-label={t('app.home')}
        className="rounded-sm text-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
      >
        <CvpLogo className="h-6 w-auto" />
      </a>
      <h1 className="mr-2 text-sm font-semibold">{t('app.title')}</h1>
      {hasSamples && (
        <select
          aria-label={t('topbar.sample')}
          className={`${SELECT_CLASS} max-w-64`}
          value={openSampleId ?? ''}
          onChange={e => onOpenSample(e.target.value)}
        >
          {samples.map(s => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      )}
      <Button variant="outline" size="sm" onClick={onAddFiles}>
        <FilePlus />
        {t('topbar.addFiles')}
      </Button>
      <Button variant="outline" size="sm" onClick={onOpenClasses}>
        <Tags />
        {t('topbar.classes')}
      </Button>
      {hasSamples && (
        <>
          <Button variant="outline" size="sm" onClick={onExportSample}>
            <Download />
            {t('topbar.exportSample')}
          </Button>
          <Button variant="outline" size="sm" onClick={onExportAll}>
            <Download />
            {t('topbar.exportAll')}
          </Button>
          <Button variant="ghost" size="sm" onClick={onClearAll}>
            <Trash2 />
            {t('topbar.clearAll')}
          </Button>
        </>
      )}
      <div className="ml-auto flex items-center gap-2">
        <LanguageSwitcher />
        <ThemeSwitcher />
        <a
          href={REPOSITORY_URL}
          target="_blank"
          rel="noreferrer"
          aria-label={t('app.repository')}
          className={ICON_LINK_CLASS}
        >
          <GitHubIcon className="size-4" />
        </a>
      </div>
    </header>
  );
}
