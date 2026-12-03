import {useState, useSyncExternalStore, type FormEvent} from 'react';

import {Trash2} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import type {TsClass} from '@cvprun/labeling-timeseries';

import {
  addClass,
  CLASS_COLORS,
  deleteClass,
  updateClass,
  type ClassError,
} from '~/host/actions';
import {demoStore, type DemoState, type Store} from '~/host/store';
import {Button} from '~/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '~/ui/dialog';
import {Input} from '~/ui/input';

function ClassRow({store, cls}: {store: Store<DemoState>; cls: TsClass}) {
  const {t} = useTranslation();
  const [name, setName] = useState(cls.name);
  const [color, setColor] = useState(cls.color);
  const [error, setError] = useState<ClassError | null>(null);
  const changed = name !== cls.name || color !== cls.color;

  const save = (event: FormEvent) => {
    event.preventDefault();
    setError(updateClass(store, cls.id, {name, color}));
  };

  return (
    <li>
      <form className="flex items-center gap-2" onSubmit={save}>
        <input
          type="color"
          aria-label={`${t('classes.color')} · ${cls.name}`}
          className="h-8 w-9 cursor-pointer rounded border bg-background p-0.5"
          value={color}
          onChange={e => setColor(e.target.value)}
        />
        <Input
          aria-label={`${t('classes.name')} · ${cls.name}`}
          className="h-8 flex-1"
          value={name}
          onChange={e => setName(e.target.value)}
        />
        <span className="w-16 shrink-0 text-xs text-muted-foreground">
          {cls.hotkey ? t('classes.hotkey', {key: cls.hotkey}) : ''}
        </span>
        <Button type="submit" variant="outline" size="sm" disabled={!changed}>
          {t('classes.save')}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`${t('classes.delete')} · ${cls.name}`}
          onClick={() => setError(deleteClass(store, cls.id))}
        >
          <Trash2 />
        </Button>
      </form>
      {error && (
        <p role="alert" className="mt-1 text-xs text-danger-text">
          {t(`classes.error.${error}`)}
        </p>
      )}
    </li>
  );
}

function NewClassForm({store, count}: {store: Store<DemoState>; count: number}) {
  const {t} = useTranslation();
  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(CLASS_COLORS[count % CLASS_COLORS.length]);
  const [error, setError] = useState<ClassError | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const result = addClass(store, {name, color});
    if (typeof result === 'string') {
      setError(result);
      return;
    }
    setError(null);
    setName('');
    setColor(CLASS_COLORS[(count + 1) % CLASS_COLORS.length]);
  };

  return (
    <form className="space-y-1 border-t pt-4" onSubmit={submit}>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={t('classes.color')}
          className="h-8 w-9 cursor-pointer rounded border bg-background p-0.5"
          value={color}
          onChange={e => setColor(e.target.value)}
        />
        <Input
          aria-label={t('classes.name')}
          placeholder={t('classes.name')}
          className="h-8 flex-1"
          value={name}
          onChange={e => setName(e.target.value)}
        />
        <Button type="submit" size="sm">
          {t('classes.add')}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-danger-text">
          {t(`classes.error.${error}`)}
        </p>
      )}
    </form>
  );
}

/** 클래스 관리. 편집기의 `onOpenClasses` 와 위 띠의 "클래스" 단추가 연다. */
export default function ClassDialog({
  open,
  onOpenChange,
  store = demoStore,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  store?: Store<DemoState>;
}) {
  const {t} = useTranslation();
  const classes = useSyncExternalStore(store.subscribe, () => store.getState().classes);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t('common.close')} className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('classes.title')}</DialogTitle>
          <DialogDescription>{t('classes.description')}</DialogDescription>
        </DialogHeader>
        {classes.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('classes.empty')}</p>
        ) : (
          <ul className="max-h-80 space-y-2 overflow-y-auto">
            {classes.map(cls => (
              <ClassRow
                key={`${cls.id}:${cls.name}:${cls.color}`}
                store={store}
                cls={cls}
              />
            ))}
          </ul>
        )}
        <NewClassForm store={store} count={classes.length} />
      </DialogContent>
    </Dialog>
  );
}
