import {test} from 'node:test';
import assert from 'node:assert/strict';
import {get} from './load.ts';

const path = '/archive/tree.json';

test('Загрузчик передаёт адрес и сигнал отмены и возвращает разобранный JSON', async t => {
  const {signal} = new AbortController();
  const data = {rootId: 'anna'};
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json(data));

  assert.deepEqual(await get<typeof data>(path, signal), data);
  assert.equal(request.mock.callCount(), 1);
  const [url, options] = request.mock.calls[0].arguments;
  assert.equal(url, path);
  assert.equal(options?.signal, signal);
});

test('При ошибке HTTP загрузчик показывает понятное сообщение даже для ответа в HTML', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response('<h1>404</h1>', {status: 404}));

  await assert.rejects(get(path, new AbortController().signal), {message: 'Не удалось загрузить данные. Обновите страницу.'});
});

test('Загрузчик передаёт ошибку разбора некорректного JSON', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response('{'));

  await assert.rejects(get(path, new AbortController().signal), SyntaxError);
});

test('Загрузчик передаёт ошибку сети вызывающему коду', async t => {
  const error = new TypeError('Нет соединения');
  t.mock.method(globalThis, 'fetch', async () => { throw error; });

  await assert.rejects(get(path, new AbortController().signal), reason => reason === error);
});

test('Отмена загрузки прерывает запрос с ошибкой AbortError', async t => {
  const controller = new AbortController();
  t.mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
    const signal = options.signal!;
    return new Promise<Response>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), {once: true}));
  });

  const pending = get(path, controller.signal);
  controller.abort();
  await assert.rejects(pending, {name: 'AbortError'});
});
