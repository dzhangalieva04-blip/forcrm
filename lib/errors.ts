export type HumanError = {
  code?: string;
  what: string;   // что случилось
  why: string;    // почему
  fix: string;    // что сделать
  actionLabel?: string;
  actionHref?: string;
  details?: string;
};

export class AppError extends Error {
  status: number;
  human: HumanError;
  constructor(status: number, human: HumanError) {
    super(human.what);
    this.status = status;
    this.human = human;
  }
}

export const demoBlocked = () =>
  new AppError(403, {
    code: 'demo',
    what: 'Это демо — данные не сохраняются',
    why: 'Вы смотрите демонстрацию. В ней можно всё посмотреть, но нельзя ничего сохранить, в том числе ключи.',
    fix: 'Войдите в своё рабочее пространство.',
    actionLabel: 'Войти', actionHref: '/login',
  });
