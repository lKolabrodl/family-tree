import React, {useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {GitFork, IdCard, X} from 'lucide-react';
import {bloodRelation, type IKinship} from '../../utils/kinship';
import type {INode, IPoint, IScene} from '../../utils/layout';
import type {ILibrary} from '../../utils/library';
import {shortName, type IPerson} from '../../utils/tree';
import {KinshipPath} from '../Card/Relationship';
import './KinshipPreview.scss';

interface ISelection {
  readonly anchor: HTMLElement | SVGElement;
  readonly node: INode;
  readonly point: IPoint;
  readonly preview?: IPreview; // *После выбора «Показать связь» заменяет меню цепочкой родства.*
}

interface IPreview {
  readonly from: IPerson;
  readonly relation?: IKinship;
  readonly steps?: ReadonlyMap<INode, number>; // *Позиции видимых портретов в полной цепочке.*
}

interface IPersonMenuProps {
  readonly selection: ISelection;
  readonly open: () => void;
  readonly showRelation: () => void;
  readonly close: () => void;
}

const PersonMenu: React.FC<IPersonMenuProps> = ({selection, open, showRelation, close}) => {
  const ref = useRef<HTMLDivElement>(null);
  const {node, point} = selection;
  const name = shortName(node.person);

  useLayoutEffect(() => {
    const menu = ref.current!;
    const {x, y} = point;
    const left = x + menu.offsetWidth + 8 <= window.innerWidth ? x : x - menu.offsetWidth;
    const top = y + menu.offsetHeight + 8 <= window.innerHeight ? y : y - menu.offsetHeight;
    menu.style.left = Math.max(8, left) + 'px';
    menu.style.top = Math.max(8, top) + 'px';
    menu.querySelector('button')?.focus({preventScroll: true});
  }, [point]);

  const _keyDown = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    if (e.key === 'Tab') return close();
    const items = e.currentTarget.querySelectorAll('button');
    if (e.key === 'Home') items[0].focus();
    else if (e.key === 'End') items[1].focus();
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') items[e.target === items[0] ? 1 : 0].focus();
    else return;
    e.preventDefault();
  };

  return (
    <div className="person-menu" role="menu" aria-label={name} ref={ref} onKeyDown={_keyDown}>
      <div className="person-menu-name" aria-hidden="true">{name}</div>
      <button type="button" role="menuitem" tabIndex={-1} onClick={open}>
        <IdCard size={18} aria-hidden="true" />Показать карточку
      </button>
      <button type="button" role="menuitem" tabIndex={-1} onClick={showRelation}>
        <GitFork size={18} aria-hidden="true" />Показать связь
      </button>
    </div>
  );
};

interface IKinshipPreviewProps {
  readonly id: string;
  readonly selection: ISelection;
  readonly preview: IPreview;
  readonly personal: boolean;
  readonly close: () => void;
}

const KinshipPreview: React.FC<IKinshipPreviewProps> = ({id, selection, preview, personal, close}) => {
  const {anchor, node} = selection;
  const {from, relation} = preview;
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    placePreview(ref.current!, anchor);
    ref.current!.querySelector('button')?.focus({preventScroll: true});
  }, [anchor]);

  return (
    <div className="kinship-preview" role="region" aria-label="Связь на дереве" id={id} ref={ref}>
      <div className="kinship">
        <div className="kinship-preview-heading">
          <div>
            <strong>{relation?.title ?? 'Связь пока не найдена'}</strong>
            {relation?.side && <small>{relation.side}</small>}
          </div>
          <button type="button" className="icon" aria-label="Скрыть связь" onClick={close}><X /></button>
        </div>
        {relation ? (
          <KinshipPath path={relation.path} personal={personal} />
        ) : (
          <small>{shortName(from)} и {shortName(node.person)}</small>
        )}
      </div>
    </div>
  );
};

function placePreview(box: HTMLElement, anchor: Element): void {
  const view = anchor.closest('.view')!;
  const area = view.getBoundingClientRect();
  const rect = anchor.getBoundingClientRect();
  const {offsetWidth: width, offsetHeight: height, style} = box;
  const right = window.innerWidth - rect.right;
  if (Math.max(right, rect.left) < width) {
    // В узком окне стараемся оставить выбранный портрет на виду.
    const below = window.innerHeight - rect.bottom;
    style.left = Math.max(0, Math.min(window.innerWidth - width, rect.left + (rect.width - width) / 2)) + 'px';
    style.maxHeight = Math.min(window.innerHeight, Math.max(180, below, rect.top)) + 'px';
    style[below >= rect.top ? 'bottom' : 'top'] = '0';
    return;
  }

  // На противоположной стороне дерева ищем место, свободное от участников цепочки.
  const left = right >= rect.left ? window.innerWidth - width : 0;
  const nodes = view.querySelectorAll('.person[data-path="true"], .mark[data-path="true"]');
  const occupied = Array.from(nodes, node => node.getBoundingClientRect()).filter(r => r.left < left + width && r.right > left);
  const center = area.top + (area.height - height) / 2;
  const top = [center, area.top, area.bottom - height].find(y => occupied.every(r => r.bottom <= y || r.top >= y + height));
  style.left = left + 'px';
  style.top = Math.max(0, Math.min(window.innerHeight - height, top ?? center)) + 'px';
}

/** Единое контекстное меню для обычного дерева и SVG-обзора. */
export function usePersonActions(scene: IScene, open: (p: IPerson) => void, archive?: ILibrary, me?: IPerson) {
  const [active, setActive] = useState<ISelection>();
  const id = useId();
  const clear = useCallback(() => setActive(undefined), []);
  const closeMenu = useCallback(() => setActive(current => current?.preview ? current : undefined), []);
  const close = useCallback(() => {
    active?.anchor.focus({preventScroll: true});
    setActive(undefined);
  }, [active]);

  useEffect(clear, [archive, me, scene, clear]);

  useEffect(() => {
    if (!active) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('click', clear);
    document.addEventListener('contextmenu', clear);
    document.addEventListener('keydown', escape);
    window.addEventListener('blur', closeMenu);
    return () => {
      document.removeEventListener('click', clear);
      document.removeEventListener('contextmenu', clear);
      document.removeEventListener('keydown', escape);
      window.removeEventListener('blur', closeMenu);
    };
  }, [active, clear, close, closeMenu]);

  const actions = useMemo(() => {
    if (!archive) return;
    const show = (node: INode, anchor: HTMLElement | SVGElement, point?: IPoint) => {
      const rect = anchor.getBoundingClientRect();
      setActive({anchor, node, point: point ?? {x: rect.left + rect.width / 2, y: rect.top + rect.height / 2}});
    };
    return {
      steps: active?.preview?.steps,
      target: active?.node,
      personProps: (node: INode) => ({
        'aria-haspopup': 'menu' as const,
        'aria-keyshortcuts': 'Shift+F10',
        'aria-describedby': active?.preview && active.node === node ? id : undefined,
        'data-path': active?.preview?.steps?.has(node),
        onContextMenu: (e: React.MouseEvent<HTMLElement | SVGElement>) => {
          e.preventDefault();
          e.stopPropagation();
          show(node, e.currentTarget, e.clientX || e.clientY ? {x: e.clientX, y: e.clientY} : undefined);
        },
        onKeyDownCapture: (e: React.KeyboardEvent<HTMLElement | SVGElement>) => {
          if (e.key !== 'ContextMenu' && !(e.shiftKey && e.key === 'F10')) return;
          e.preventDefault();
          show(node, e.currentTarget);
        },
      }),
    };
  }, [active, archive, id]);

  const popup = active && archive && (
    <div onClick={e => e.stopPropagation()} onContextMenu={e => e.stopPropagation()}>
      {active.preview ? (
        <KinshipPreview id={id} selection={active} preview={active.preview} personal={!!me} close={close} />
      ) : (
        <PersonMenu
          selection={active}
          close={close}
          open={() => {
            close();
            open(active.node.person);
          }}
          showRelation={() => setActive({...active, preview: buildPreview(active.node, scene, archive, me)})}
        />
      )}
    </div>
  );
  return {actions, popup, clear, closeMenu};
}

export type IPersonActions = ReturnType<typeof usePersonActions>['actions'];

function buildPreview(node: INode, scene: IScene, archive: ILibrary, me?: IPerson): IPreview {
  const from = me ?? archive.person(scene.focusId)!;
  if (from.id === scene.focusId && (node.branch === 'father' || node.branch === 'mother')) {
    // Один предок может встречаться дважды. Ключ портрета задаёт именно выбранную ветвь.
    const line = scene.nodes.filter(n => node.key.startsWith(n.key)).sort((a, b) => b.row - a.row);
    const relation = bloodRelation(line.map(n => n.person), line.length - 1, !!me);
    return {from, relation, steps: new Map(line.map((n, i) => [n, i]))};
  }
  const relation = archive.relation(from.id, node.person.id, !!me);
  if (!relation || relation.path.length === 1) return {from, relation};
  const order = new Map(relation.path.map((p, i) => [p.id, i]));
  const steps = new Map<INode, number>();
  for (const n of scene.nodes) {
    const i = order.get(n.person.id);
    if (i !== undefined) steps.set(n, i);
  }
  return {from, relation, steps};
}
