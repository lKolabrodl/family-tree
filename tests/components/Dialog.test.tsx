import {expect, jest, test} from '@jest/globals';
import {fireEvent, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {Dialog} from '../../src/components/Dialog/Dialog';

test('открывает диалог, ставит фокус в поле и закрывает окно при размонтировании', () => {
  const {unmount} = render(<Dialog close={jest.fn()}><input /></Dialog>);
  const dialog = screen.getByRole('dialog');
  expect(dialog).toHaveAttribute('open');
  expect(screen.getByRole('textbox')).toHaveFocus();
  unmount();
  expect(dialog).not.toHaveAttribute('open');
});

test('закрывается по кнопке, отмене или клику на фон, пропускает клики по содержимому', async () => {
  const close = jest.fn();
  render(<Dialog close={close}><h2 id="modal-title">Семья</h2></Dialog>);
  const dialog = screen.getByRole('dialog', {name: 'Семья'});

  await userEvent.click(screen.getByRole('heading'));
  expect(close).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', {name: 'Закрыть'}));
  expect(close).toHaveBeenCalledTimes(1);
  fireEvent(dialog, new Event('cancel'));
  expect(close).toHaveBeenCalledTimes(2);
  await userEvent.click(dialog);
  expect(close).toHaveBeenCalledTimes(3);
});
