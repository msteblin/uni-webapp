/** Ошибка с HTTP-статусом и сообщением для пользователя */
export class HttpError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

export const notFound = (what = 'Публикация') => new HttpError(404, `${what} не найдена`);
