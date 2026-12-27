import React from 'react';
import Markdown from 'react-markdown';
import type {IProfile} from '../../utils/tree';
import './Story.scss';

interface IStoryProps {
  readonly profile: IProfile;
  readonly enlarge: (index: number) => void;
  readonly openDocument: (index: number) => void; // *Открывает скан из истории на нужной странице.*
}

export const Story: React.FC<IStoryProps> = ({profile, enlarge, openDocument}) => {
  const files = new Map(profile.photos.map((item, i) => [item.file, {item, label: 'Увеличить фото', open: () => enlarge(i)}]));
  profile.documents?.forEach((item, i) => files.set(item.file, {item, label: 'Открыть документ', open: () => openDocument(i)}));

  return (
    <article className="story">
      <Markdown
        skipHtml
        components={{
          img: ({src, alt}) => {
            let file = String(src || '');
            try {
              file = decodeURIComponent(file);
            } catch {
              return null;
            }
            const entry = files.get(file);
            if (!entry) return alt ? <em>{alt}</em> : null;
            const {item, label, open} = entry;
            return (
              <button className="story-photo" aria-label={label + ' ' + (alt || item.caption || '')} onClick={open} aria-haspopup="dialog">
                <img loading="lazy" src={item.url} alt={alt || item.caption || ''} />
              </button>
            );
          },
          a: ({href, children}) =>
            /^https?:\/\//i.test(href || '') ? (
              <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
            ) : (
              <>{children}</>
            ),
        }}
      >
        {profile.story}
      </Markdown>
    </article>
  );
};

export default Story;
