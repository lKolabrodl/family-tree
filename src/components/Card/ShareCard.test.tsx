import {afterEach, expect, jest, test} from '@jest/globals';
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {anna} from '../../tests/fixtures';
import {ShareCard} from './ShareCard';

afterEach(() => {
  Reflect.deleteProperty(navigator, 'share');
  jest.restoreAllMocks();
});

function setup() {
  const user = userEvent.setup();
  const share = jest.fn<Navigator['share']>();
  const copy = jest.spyOn(navigator.clipboard, 'writeText');
  Object.defineProperty(navigator, 'share', {configurable: true, value: share});
  render(<ShareCard p={anna} />);
  const click = () => user.click(screen.getByRole('button', {name: 'Поделиться карточкой'}));
  return {click, share, copy};
}

test('передаёт имя и прямую ссылку в системное меню', async () => {
  const {click, share, copy} = setup();
  share.mockResolvedValue(undefined);
  await click();
  expect(share).toHaveBeenCalledWith({title: 'Анна Белова', url: location.origin + '/?card=anna'});
  expect(copy).not.toHaveBeenCalled();
});

test('отмена отправки не меняет буфер обмена', async () => {
  const {click, share, copy} = setup();
  share.mockRejectedValue(new DOMException('Отмена', 'AbortError'));
  await click();
  expect(copy).not.toHaveBeenCalled();
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
});

test('копирует ссылку при ошибке системного меню', async () => {
  const {click, share, copy} = setup();
  share.mockRejectedValue(new DOMException('Нет доступа', 'NotAllowedError'));
  await click();
  expect(copy).toHaveBeenCalledWith(location.origin + '/?card=anna');
});

test('при запрете копирования выделяет ссылку в поле для ручного копирования', async () => {
  const {click, share, copy} = setup();
  share.mockRejectedValue(new Error('Недоступно'));
  copy.mockRejectedValue(new Error('Нет доступа'));
  await click();
  const field = screen.getByRole<HTMLInputElement>('textbox', {name: 'Скопируйте ссылку на карточку'});
  expect(field).toHaveValue(location.origin + '/?card=anna');
  expect(field).toHaveFocus();
  expect(field.selectionStart).toBe(0);
  expect(field.selectionEnd).toBe(field.value.length);
});
