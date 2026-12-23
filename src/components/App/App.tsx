import React, {useEffect, useMemo, useState} from 'react';
import {get, type Transfer} from '../../load';
import {library, type Library} from '../../library';
import type {Tree, Person} from '../../tree';
import {Dialog} from '../Dialog/Dialog';
import {Header} from '../Header/Header';
import {Viewport} from '../Viewport/Viewport';
import './App.scss';

export const App: React.FC = () => {
  const [archive, setArchive] = useState<Library>();
  const [error, fail] = useState<string>('');
  const [target, setTarget] = useState<string>(() => location.hash.slice(1));
  const [panel, show] = useState<'search' | Person | null>(null);
  const [requested, request] = useState<number>(() => {
    const depth = Number(new URLSearchParams(location.search).get('depth'));
    return Number.isInteger(depth) && depth >= 2 && depth <= 10 ? depth : 3;
  });
  const [stats, measure] = useState<Transfer>();

  useEffect(() => {
    const controller = new AbortController();
    get<Tree>('/archive/tree.json', controller.signal, measure)
      .then(result => {
        if (!controller.signal.aborted) setArchive(library(result));
      })
      .catch(e => {
        if (!controller.signal.aborted) fail(e.message);
      });
    return () => controller.abort();
  }, []);
  const tree = useMemo(() => archive?.branch(target, requested), [archive, target, requested]);

  const _choose = (id: string): void => {
    show(null);
    setTarget(id);
    location.hash = id;
  };

  useEffect(() => {
    const _nav = () => {
      setTarget(location.hash.slice(1));
      show(null);
    };
    const _key = (e: KeyboardEvent) => {
      if (!panel && e.key === '/' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        show('search');
      }
    };
    window.addEventListener('hashchange', _nav);
    window.addEventListener('keydown', _key);
    return () => {
      window.removeEventListener('hashchange', _nav);
      window.removeEventListener('keydown', _key);
    };
  }, [panel]);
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

  const _changeDepth = (n: number): void => {
    const url = new URL(location.href);
    url.searchParams.set('depth', String(n));
    history.replaceState(null, '', url);
    request(n);
  };

  return (
    <>
      <Header demo={tree.demo} depth={depth} max={max} onSearch={() => show('search')} onDepthChange={_changeDepth} />
      {tree.demo && tree.total === 1000 && stats && (
        <div className="metrics" role="status">
          <strong>{count === 1000 ? '1 000' : count} из 1 000</strong>
          <span title="Размер всего дерева до сжатия, без фотографий">JSON {(stats.bytes / 1024).toFixed(1).replace('.', ',')} КБ</span>
          <span title="Первая загрузка и разбор всего дерева без отрисовки">{Math.round(stats.ms)} мс</span>
          <button
            onClick={() => {
              if (count === tree.total) _changeDepth(3);
              else {
                _changeDepth(10);
                _choose(tree.rootId);
              }
            }}
          >
            {count === tree.total ? '3 поколения' : 'Все 1 000'}
          </button>
        </div>
      )}
      <Viewport key={id + '-' + depth} tree={tree} id={id} depth={depth} open={show} reset={() => _choose(tree.rootId)} />
      {panel && <Dialog archive={archive} state={panel} choose={_choose} close={() => show(null)} />}
    </>
  );
};
