import React from 'react';
import {ArrowUpRight, CodeXml, Mail, Send} from 'lucide-react';
import type {ISiteContact} from '../../utils/tree';
import './About.scss';

interface IAboutProps {
  readonly contact: ISiteContact; // *Публичные контакты создателя древа.*
}

export const About: React.FC<IAboutProps> = ({contact}) => {
  const {name, telegram, email} = contact;

  return (
    <div className="about-tree">
      <h2 id="modal-title">О проекте</h2>
      <p>Создатель древа — <strong>{name}</strong>.</p>
      <p>Хотите добавить родственника, уточнить дату или поделиться семейной фотографией? Напишите мне.</p>
      <a href={'https://t.me/' + telegram} target="_blank" rel="noopener noreferrer nofollow">
        <Send size={20} aria-hidden="true" />
        <span><small>Telegram</small>@{telegram}</span>
        <ArrowUpRight size={17} aria-hidden="true" />
      </a>
      <a href={'mailto:' + email} rel="nofollow">
        <Mail size={20} aria-hidden="true" />
        <span><small>Электронная почта</small>{email}</span>
        <ArrowUpRight size={17} aria-hidden="true" />
      </a>
      <a href="https://github.com/lKolabrodl/family-tree" target="_blank" rel="noopener noreferrer">
        <CodeXml size={20} aria-hidden="true" />
        <span><small>Исходный код на GitHub</small>lKolabrodl/family-tree</span>
        <ArrowUpRight size={17} aria-hidden="true" />
      </a>
    </div>
  );
};
