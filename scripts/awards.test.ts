import assert from 'node:assert/strict';
import {test} from 'node:test';
import {prepareAwards, storyAwards} from './awards.ts';

test('Разбор наград поддерживает разные маркеры, даты и переносы строк Windows', () => {
  const story = [
    '## НАГРАДЫ', '', '* Первая · 1945', '+ Вторая · 9.5.1945', '- Третья · за службу',
    '- [Скан](scan.jpg)', '- После ссылки', '## Семья', '- Другой список',
  ].join('\r\n');
  assert.deepEqual(storyAwards(story), [
    {name: 'Первая', date: '1945'},
    {name: 'Вторая', date: '9.5.1945'},
    {name: 'Третья · за службу', date: undefined},
  ]);
});

test('Текст о наградах без отдельного списка не создаёт записей для карточки', () => {
  assert.deepEqual(storyAwards('## Награды и звания\n- Медаль'), []);
  assert.deepEqual(storyAwards('## Награды\nВоспоминания\n- Медаль'), []);
});

test('Распознавание значка сохраняет написание награды и отдаёт приоритет личной формулировке', async () => {
  const name = 'Медаль «Ветеран   труда»';
  const awards = await prepareAwards('', undefined, [{name}, {name, reason: 'Личная запись'}, {name: 'Почётный знак'}],
    async () => assert.fail('Для встроенных изображений обработчик не нужен'));
  assert.equal(awards[0].name, name);
  assert.equal(awards[0].icon, '/assets/awards/veteran.svg');
  assert.match(awards[0].image!, /^\/assets\/awards\/image\/veteran\.(jpg|jpeg|png|webp|avif)$/i);
  assert.ok(awards[0].hint);
  assert.equal(awards[1].reason, 'Личная запись');
  assert.equal(awards[1].hint, undefined);
  assert.deepEqual(awards[2], {name: 'Почётный знак'});
});
