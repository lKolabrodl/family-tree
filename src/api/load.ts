/**
 * Загружает JSON с деревом, данными карточки человека или подложкой карты.
 *
 * @template T Ожидаемая структура ответа. При загрузке схема данных не проверяется.
 * @param path Адрес JSON-файла.
 * @param signal Сигнал отмены запроса при смене карточки или закрытии компонента.
 * @returns Данные из ответа после разбора JSON.
 * @throws При ошибке HTTP создаёт ошибку с сообщением для пользователя.
 * Ошибки сети, отмены и разбора JSON передаёт вызывающему коду без изменений.
 */
export async function get<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(path, {signal});
  if (!response.ok) throw new Error('Не удалось загрузить данные. Обновите страницу.');
  return response.json();
}
