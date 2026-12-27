import React, {lazy, Suspense, useEffect, useMemo, useState} from 'react';
import {get} from './api/load';
import {Library, type ILibrary} from './utils/library';
import {initialSelection, isStartView, requestedDepth, treeUrl, viewUrl} from './utils/navigation';
import {hasPlace} from './utils/places';
import type {ITree, IPerson} from './utils/tree';
import {Dialog} from './components/Dialog/Dialog';
import {Card} from './components/Card/Card';
import {Finder} from './components/Finder/Finder';
import {FamilyPicker} from './components/FamilyPicker/FamilyPicker';
import {Header} from './components/Header/Header';
import {About} from './components/About/About';
import {Viewport} from './components/Viewport/Viewport';
import './App.scss';

const IDENTIFY_KEY = 'family-tree.me';
const FamilyMap = lazy(() => import('./components/Map/FamilyMap'));

export const App: React.FC = () => {
  const [meId, setMeId] = useState<string | undefined>(readIdentity);
  const [archive, setArchive] = useState<ILibrary>();
  const [error, fail] = useState<string>('');
  const [url, setUrl] = useState<URL>(() => new URL(location.href));
  const [picker, show] = useState<'search' | 'families' | 'about' | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const target = url.hash.slice(1);
  const requested = requestedDepth(url);
  const cardId = url.searchParams.get('card');
  const card = cardId ? archive?.person(cardId) : undefined;
  const onMap = Boolean(archive?.places) && url.searchParams.get('view') === 'map';
  const personId = url.searchParams.get('person');
  const focus = onMap && personId ? archive?.person(personId) : undefined;
  const mapPerson = focus && hasPlace(focus) ? focus : undefined;
  const panel = card ?? picker;

  useEffect(() => {
    const controller = new AbortController();
    get<ITree>('/archive/tree.json', controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        const data = new Library(result);
        setArchive(data);
        setSelected(initialSelection(data, new URL(location.href)));
      })
      .catch(e => {
        if (!controller.signal.aborted) fail(e.message);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!archive || cardId === null || card) return;
    const next = new URL(location.href);
    next.searchParams.delete('card');
    history.replaceState(null, '', next);
    setUrl(next);
  }, [archive, cardId, card]);

  useEffect(() => {
    const _nav = () => {
      const next = new URL(location.href);
      if (archive && (next.hash !== url.hash || next.searchParams.get('depth') !== url.searchParams.get('depth'))) {
        setSelected(initialSelection(archive, next));
      }
      setUrl(next);
      show(null);
    };
    const _key = (e: KeyboardEvent) => {
      if (!panel && e.key === '/' && !e.metaKey && !e.ctrlKey && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault();
        show('search');
      }
    };
    window.addEventListener('hashchange', _nav);
    window.addEventListener('popstate', _nav);
    window.addEventListener('keydown', _key);
    return () => {
      window.removeEventListener('hashchange', _nav);
      window.removeEventListener('popstate', _nav);
      window.removeEventListener('keydown', _key);
    };
  }, [archive, panel, url]);

  const tree = useMemo(() => archive?.branch(target, requested, selected), [archive, target, requested, selected]);

  const _identify = (personId?: string): void => {
    setMeId(personId);
    try {
      if (personId) localStorage.setItem(IDENTIFY_KEY, personId);
      else localStorage.removeItem(IDENTIFY_KEY);
    } catch {
      // При запрете хранилища выбор действует до перезагрузки страницы.
    }
  };

  const _openCard = (person: IPerson): void => {
    const next = new URL(location.href);
    next.searchParams.set('card', person.id);
    if (card) history.replaceState(history.state, '', next);
    else history.pushState({cardDialog: true}, '', next);
    setUrl(next);
  };

  const _close = (): void => {
    show(null);
    if (!card) return;
    // У прямой ссылки нет предыдущей записи с деревом в истории браузера.
    if (history.state?.cardDialog) return history.back();
    const next = new URL(location.href);
    next.searchParams.delete('card');
    history.replaceState(null, '', next);
    setUrl(next);
  };

  const _choose = (personId?: string): void => {
    if (!archive) return;
    const next = treeUrl(new URL(location.href), personId);
    if (card) history.replaceState(null, '', next);
    else if (next.href !== location.href) history.pushState(null, '', next);
    setUrl(next);
    setSelected(initialSelection(archive, next));
    show(null);
  };

  const _changeView = (map: boolean, personId?: string): void => {
    const next = viewUrl(new URL(location.href), map, personId);
    if (card) history.replaceState(null, '', next);
    else if (next.href !== location.href) history.pushState(null, '', next);
    setUrl(next);
    show(null);
  };

  const _find = (personId: string): void => {
    if (!onMap) return _choose(personId);
    const person = archive?.person(personId);
    if (!person) return;
    if (hasPlace(person)) _changeView(true, person.id);
    else {
      show(null);
      _openCard(person);
    }
  };

  const _changeDepth = (n: number): void => {
    const next = new URL(location.href);
    next.searchParams.set('depth', String(n));
    history.replaceState(null, '', next);
    setUrl(next);
  };

  const _applyFamilies = (indices: ReadonlySet<number>): void => {
    if (mapPerson) _changeView(true);
    setSelected(indices);
    show(null);
  };

  if (error) {
    return (
      <div className="notice" role="alert">
        <h2>Дерево не загрузилось</h2>
        <p>{error}</p>
        <button className="primary" onClick={() => location.reload()}>Попробовать снова</button>
      </div>
    );
  }
  if (!archive || !tree) return <div className="notice" role="status">Загружаем дерево…</div>;

  const {focusId: id, maxDepth: max, depth} = tree;

  return (
    <>
      <Header
        onMap={onMap}
        changeView={archive.places ? _changeView : undefined}
        depth={depth}
        max={max}
        onAbout={archive.contact ? () => show('about') : undefined}
        onSearch={() => show('search')}
        onDepthChange={_changeDepth}
        onFamilies={() => show('families')}
        selected={!mapPerson && selected.size ? archive.families().filter(group => selected.has(group.index)) : []}
        allCount={!mapPerson && selected.size === archive.allSurnames.size ? archive.total : undefined}
        onClear={() => _applyFamilies(archive.allSurnames)}
      />
      {onMap && archive.places ? (
        <Suspense fallback={<div className="notice" role="status">Загружаем карту…</div>}>
          <FamilyMap
            archive={archive}
            places={archive.places}
            selected={selected}
            person={mapPerson}
            open={_openCard}
            overview={() => _changeView(true)}
            showAll={() => _applyFamilies(archive.allSurnames)}
          />
        </Suspense>
      ) : (
        <Viewport
          key={[id, depth, ...selected].join(':')}
          tree={tree}
          id={id}
          depth={depth}
          open={_openCard}
          showReset={!isStartView(archive, url, selected)}
          reset={() => _choose()}
        />
      )}
      {panel && (
        <Dialog key={typeof panel === 'string' ? panel : panel.id} close={_close}>
          {panel === 'about' ? (
            <About contact={archive.contact!} />
          ) : panel === 'search' ? (
            <Finder archive={archive} choose={_find} />
          ) : panel === 'families' ? (
            <FamilyPicker archive={archive} selected={selected} apply={_applyFamilies} choose={_find} />
          ) : (
            <Card
              archive={archive} p={panel} choose={_choose} follow={_openCard}
              showMap={hasPlace(panel) && archive.places ? () => _changeView(true, panel.id) : undefined}
              me={meId ? archive.person(meId) : undefined} identify={_identify}
            />
          )}
        </Dialog>
      )}
    </>
  );
};


function readIdentity() {
  try {
    return localStorage.getItem(IDENTIFY_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}
