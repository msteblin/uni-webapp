-- Пользователи: фрилансеры и компании
CREATE TABLE users (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  login         text NOT NULL CHECK (login ~ '^[A-Za-z0-9_.-]{3,32}$'),
  password_hash text NOT NULL,
  role          text NOT NULL CHECK (role IN ('freelancer', 'company')),
  name          text NOT NULL CHECK (length(name) BETWEEN 2 AND 80),
  city          text NOT NULL CHECK (length(city) BETWEEN 2 AND 60),
  avatar_url    text,
  -- Логотип компании: значок Material Symbols, цвет и короткая подпись
  logo_icon     text,
  logo_color    text CHECK (logo_color ~ '^#[0-9a-fA-F]{6}$'),
  logo_mark     text,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX users_login_key ON users (lower(login));

-- Сессии: храним только SHA-256 от токена
CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id    bigint NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

CREATE INDEX sessions_user_id_idx ON sessions (user_id);

-- Публикации: заказы компаний (order) и услуги фрилансеров (offer)
CREATE TABLE listings (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind        text NOT NULL CHECK (kind IN ('order', 'offer')),
  owner_id    bigint NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  title       text NOT NULL CHECK (length(title) BETWEEN 3 AND 80),
  level       text NOT NULL CHECK (level IN ('Junior', 'Middle', 'Senior')),
  category    text NOT NULL,
  city        text NOT NULL,
  work_mode   text NOT NULL CHECK (work_mode IN ('Удалённо', 'Гибрид', 'В офисе')),
  rate        text NOT NULL CHECK (rate IN ('Полная', 'Частичная', 'Проектная')),
  price       integer NOT NULL CHECK (price >= 0),
  -- Массив блоков: строка-абзац или {"title": "...", "items": ["..."]}
  description jsonb NOT NULL CHECK (jsonb_typeof(description) = 'array'),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX listings_kind_created_idx ON listings (kind, created_at DESC, id DESC);
CREATE INDEX listings_owner_idx ON listings (owner_id);

CREATE TABLE favorites (
  user_id    bigint NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  listing_id bigint NOT NULL REFERENCES listings (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, listing_id)
);

CREATE INDEX favorites_listing_idx ON favorites (listing_id);

-- Отклики на публикации
CREATE TABLE responses (
  user_id    bigint NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  listing_id bigint NOT NULL REFERENCES listings (id) ON DELETE CASCADE,
  message    text CHECK (length(message) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, listing_id)
);

CREATE INDEX responses_listing_idx ON responses (listing_id);
