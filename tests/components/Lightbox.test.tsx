import {expect, jest, test} from '@jest/globals';
import {fireEvent, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {Lightbox, LightboxFrame} from '../../src/components/Lightbox/Lightbox';
import {profile} from './fixtures';

test('листит снимки с клавиатуры и закрывается по кнопке', async () => {
  const select = jest.fn();
  const close = jest.fn();
  render(<Lightbox profile={profile} index={2} select={select} close={close} />);
  const dialog = screen.getByRole('dialog', {name: 'Просмотр фотографий'});
  expect(dialog).toHaveAttribute('open');
  expect(screen.queryByRole('button', {name: 'Увеличить фото'})).not.toBeInTheDocument();
  fireEvent.keyDown(dialog, {key: 'ArrowRight'});
  expect(select).toHaveBeenCalledWith(0);
  await userEvent.click(screen.getByRole('button', {name: 'Закрыть фото'}));
  expect(close).toHaveBeenCalledTimes(1);
});

test('рамка перехватывает отмену вложенного диалога и отличает фон от содержимого', async () => {
  const close = jest.fn();
  const outerClose = jest.fn();
  render(
    <dialog open onCancel={outerClose}>
      <LightboxFrame title="Документ" closeLabel="Закрыть документ" close={close}><p>Текст</p></LightboxFrame>
    </dialog>,
  );
  const dialog = screen.getByRole('dialog', {name: 'Документ'});
  await userEvent.click(screen.getByText('Текст'));
  expect(close).not.toHaveBeenCalled();
  fireEvent(dialog, new Event('cancel', {cancelable: true}));
  expect(close).toHaveBeenCalledTimes(1);
  expect(outerClose).not.toHaveBeenCalled();
  await userEvent.click(dialog);
  expect(close).toHaveBeenCalledTimes(2);
});
