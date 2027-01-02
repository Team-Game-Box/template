// Interface texts, Russian and English. Add a language: one more object, one more line in `LANGS`.
// The language follows the browser; `?lang=ru` or `?lang=en` in the address overrides it.

const en = {
  title: "Fastest Finger",
  rules: "Press the button as soon as it turns green. {rounds} rounds.",
  playingAs: "You play as",
  invitedTo: "You are invited to room",
  play: "Play",
  createRoom: "Create a room",
  createOwnRoom: "Create your own room",
  haveCode: "I have a code",
  codePlaceholder: "Room code",
  noRegistration: "No sign-up needed. You can save your name and scores later.",
  room: "Room",
  invite: "Invite",
  copied: "Link copied",
  leave: "Leave",
  reconnecting: "Reconnecting…",
  away: "away",
  you: "you",
  inviteFirst: "Invite friends, then start.",
  start: "Start",
  waitHost: "Waiting for the host to start…",
  round: "Round {round}/{rounds}.",
  waitGreen: "Wait for green…",
  tooEarly: "{name} was too early: −1",
  wait: "Wait…",
  press: "PRESS!",
  fastest: "{name} was the fastest!",
  wins: "{name} wins!",
  gameOver: "Game over",
  playAgain: "Play again",
  someone: "someone",
  noKey: "No Team Game Box key yet. Run <code>pnpm register</code>, then restart <code>pnpm dev</code>.",
  cannotConnect: "Cannot connect to Team Game Box",
  room_not_found: "There is no such room. Check the code.",
  room_full: "The room is full.",
  kicked: "The host removed you from this room.",
};

const ru: typeof en = {
  title: "Быстрый палец",
  rules: "Жмите кнопку, как только она станет зелёной. Раундов: {rounds}.",
  playingAs: "Вы играете как",
  invitedTo: "Вас зовут в комнату",
  play: "Играть",
  createRoom: "Создать комнату",
  createOwnRoom: "Создать свою комнату",
  haveCode: "У меня есть код",
  codePlaceholder: "Код комнаты",
  noRegistration: "Регистрация не нужна. Имя и очки можно сохранить позже.",
  room: "Комната",
  invite: "Пригласить",
  copied: "Ссылка скопирована",
  leave: "Выйти",
  reconnecting: "Переподключаемся…",
  away: "нет на связи",
  you: "вы",
  inviteFirst: "Позовите друзей, потом начинайте.",
  start: "Начать",
  waitHost: "Ждём, пока хозяин начнёт…",
  round: "Раунд {round} из {rounds}.",
  waitGreen: "Ждите зелёного…",
  tooEarly: "{name} поспешил(а): −1",
  wait: "Ждите…",
  press: "ЖМИ!",
  fastest: "{name} быстрее всех!",
  wins: "{name} побеждает!",
  gameOver: "Игра окончена",
  playAgain: "Ещё партию",
  someone: "кто-то",
  noKey: "Ключа Team Game Box ещё нет. Запустите <code>pnpm register</code> и перезапустите <code>pnpm dev</code>.",
  cannotConnect: "Не удалось подключиться к Team Game Box",
  room_not_found: "Такой комнаты нет. Проверьте код.",
  room_full: "В комнате нет мест.",
  kicked: "Хозяин убрал вас из комнаты.",
};

const LANGS = { en, ru };
export type StringKey = keyof typeof en;
export type Lang = keyof typeof LANGS;

export const lang: Lang = (() => {
  const wanted = new URLSearchParams(location.search).get("lang") ?? navigator.language;
  return wanted.toLowerCase().startsWith("ru") ? "ru" : "en";
})();

document.documentElement.lang = lang;
document.title = `${LANGS[lang].title} — Team Game Box`;

/** A text in the player's language; `{name}` in it is replaced from `values`. */
export function t(key: StringKey, values: Record<string, string | number> = {}): string {
  return LANGS[lang][key].replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));
}

/** A text for an error code if we have one (`room_not_found`, …). */
export function errorTextFor(code: string): string | null {
  return code in en ? t(code as StringKey) : null;
}
