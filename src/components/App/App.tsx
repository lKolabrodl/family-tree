import React, {useEffect, useMemo, useState} from 'react';
import {get, type Transfer} from '../../load';
import {library, type Library} from '../../library';
import {initialSelection, isStartView, requestedDepth, treeUrl} from '../../navigation';
import type {Tree, Person} from '../../tree';
import {Dialog} from '../Dialog/Dialog';
import {Card} from '../Card/Card';
import {Finder} from '../Finder/Finder';
import {FamilyPicker} from '../FamilyPicker/FamilyPicker';
import {Header} from '../Header/Header';
import {About} from '../About/About';
import {Viewport} from '../Viewport/Viewport';
import './App.scss';

const identityKey = 'family-tree.me';

function readIdentity() {
  try {
    return localStorage.getItem(identityKey) ?? undefined;
  } catch {
    return undefined;
  }
}

export const App: React.FC = () => {
  const [meId, setMeId] = useState<string | undefined>(readIdentity);
  const [archive, setArchive] = useState<Library>();
  const [error, fail] = useState<string>('');
  const [url, setUrl] = useState<URL>(() => new URL(location.href));
  const [picker, show] = useState<'search' | 'families' | 'about' | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [stats, measure] = useState<Transfer>();
  const target = url.hash.slice(1);
  const requested = requestedDepth(url);
  const cardId = url.searchParams.get('card');
  const card = cardId ? archive?.person(cardId) : undefined;
  const panel = card ?? picker;

  useEffect(() => {
    const controller = new AbortController();
    get<Tree>('/archive/tree.json', controller.signal, measure)
      .then(result => {
        if (controller.signal.aborted) return;
        const data = library(result);
        setArchive(data);
        setSelected(initialSelection(data, new URL(location.href)));
      })
      .catch(e => {
        if (!controller.signal.aborted) fail(e.message);
      });
    return () => controller.abort();
  }, []);
  const tree = useMemo(() => archive?.branch(target, requested, selected), [archive, target, requested, selected]);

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
      if (!panel && e.key === '/' && !e.metaKey && !e.ctrlKey) {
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
  if (error)
    return (
      <div className="notice" role="alert">
        <h2>Дерево не загрузилось</h2>
        <p>{error}</p>
        <button className="primary" onClick={() => location.reload()}>Попробовать снова</button>
      </div>
    );
  if (!archive || !tree) return <div className="notice" role="status">Загружаем дерево…</div>;
  const {focusId: id, maxDepth: max, depth} = tree;
  const count = Object.keys(tree.people).length;

  const _identify = (personId?: string): void => {
    setMeId(personId);
    try {
      if (personId) localStorage.setItem(identityKey, personId);
      else localStorage.removeItem(identityKey);
    } catch {
      // При запрете хранилища выбор действует до перезагрузки страницы.
    }
  };

  const _openCard = (person: Person): void => {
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
    const next = treeUrl(new URL(location.href), personId);
    if (card) history.replaceState(null, '', next);
    else if (next.href !== location.href) history.pushState(null, '', next);
    setUrl(next);
    setSelected(initialSelection(archive, next));
    show(null);
  };

  const _changeDepth = (n: number): void => {
    const next = new URL(location.href);
    next.searchParams.set('depth', String(n));
    history.replaceState(null, '', next);
    setUrl(next);
  };

  const _applyFamilies = (indices: ReadonlySet<number>): void => {
    setSelected(indices);
    show(null);
  };

  return (
    <>
      <Header
        demo={tree.demo}
        depth={depth}
        max={max}
        onAbout={archive.contact ? () => show('about') : undefined}
        onSearch={() => show('search')}
        onDepthChange={_changeDepth}
        onFamilies={() => show('families')}
        selected={selected.size ? archive.families().filter(group => selected.has(group.index)) : []}
        allCount={selected.size === archive.allSurnames.size ? archive.total : undefined}
        onClear={() => _applyFamilies(archive.allSurnames)}
      />
      {tree.demo && tree.total === 1000 && stats && (
        <div className="metrics" role="status">
          <strong>{count === 1000 ? '1 000' : count} из 1 000</strong>
          <span title="Размер всего дерева до сжатия, без фотографий">JSON {(stats.bytes / 1024).toFixed(1).replace('.', ',')} КБ</span>
          <span title="Первая загрузка и разбор всего дерева без отрисовки">{Math.round(stats.ms)} мс</span>
          <button onClick={() => count === tree.total ? _changeDepth(3) : _choose(tree.rootId)}>
            {count === tree.total ? '3 поколения' : 'Все 1 000'}
          </button>
        </div>
      )}
      <Viewport
        key={[id, depth, ...selected].join(':')}
        tree={tree}
        id={id}
        depth={depth}
        open={_openCard}
        showReset={!isStartView(archive, url, selected)}
        reset={() => _choose()}
      />
      {panel && (
        <Dialog key={typeof panel === 'string' ? panel : panel.id} close={_close}>
          {panel === 'about' ? (
            <About contact={archive.contact!} />
          ) : panel === 'search' ? (
            <Finder archive={archive} choose={_choose} />
          ) : panel === 'families' ? (
            <FamilyPicker archive={archive} selected={selected} apply={_applyFamilies} choose={_choose} />
          ) : (
            <Card archive={archive} p={panel} choose={_choose} follow={_openCard} me={meId ? archive.person(meId) : undefined} identify={_identify} />
          )}
        </Dialog>
      )}
    </>
  );
};
