import {library} from '../../src/library';
import type {Person, Profile, Tree} from '../../src/tree';

export const anna: Person = {
  id: 'anna', firstName: 'Анна', lastName: 'Белова', birthYear: 1985, father: 'ivan', mother: 'vera',
};
export const ivan: Person = {
  id: 'ivan', firstName: 'Иван', lastName: 'Белов', birthYear: 1950, deathYear: 2020, children: ['anna'], awardCount: 2,
};
export const vera: Person = {id: 'vera', firstName: 'Вера', lastName: 'Орлова', children: ['anna']};
export const tree: Tree = {demo: true, rootId: anna.id, people: {anna, ivan, vera}};
export const archive = library(tree);
export const profile: Profile = {
  ...archive.profile(anna.id),
  photos: [
    {file: 'park.jpg', caption: 'В парке', url: '/park.jpg', thumbnail: '/park-small.jpg'},
    {file: 'at home.jpg', caption: 'Дома', url: '/home.jpg', thumbnail: '/home-small.jpg'},
    {file: 'lake.jpg', url: '/lake.jpg', thumbnail: '/lake-small.jpg'},
  ],
};
