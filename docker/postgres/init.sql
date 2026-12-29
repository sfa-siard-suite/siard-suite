-- Sample data, run by the postgres image on first start (empty data directory only).

CREATE ROLE librarian LOGIN PASSWORD 'librarian';
CREATE ROLE reader LOGIN PASSWORD 'reader';
CREATE ROLE auditor LOGIN PASSWORD 'auditor';

CREATE SCHEMA library AUTHORIZATION librarian;
SET ROLE librarian;

CREATE TABLE library.author (
    id         SERIAL PRIMARY KEY,
    first_name VARCHAR(100) NOT NULL,
    last_name  VARCHAR(100) NOT NULL,
    born       DATE,
    country    VARCHAR(100)
);

CREATE TABLE library.book (
    id        SERIAL PRIMARY KEY,
    author_id INTEGER NOT NULL REFERENCES library.author (id),
    title     VARCHAR(200) NOT NULL,
    published SMALLINT,
    isbn      VARCHAR(17) UNIQUE,
    pages     INTEGER CHECK (pages > 0),
    cover     BYTEA
);

INSERT INTO library.author (first_name, last_name, born, country) VALUES
    ('Friedrich', 'Dürrenmatt', '1921-01-05', 'Switzerland'),
    ('Max', 'Frisch', '1911-05-15', 'Switzerland'),
    ('Gottfried', 'Keller', '1819-07-19', 'Switzerland'),
    ('Johanna', 'Spyri', '1827-06-12', 'Switzerland'),
    ('Ursula K.', 'Le Guin', '1929-10-21', 'USA');

INSERT INTO library.book (author_id, title, published, isbn, pages) VALUES
    (1, 'Der Besuch der alten Dame', 1956, '978-3-257-23045-7', 156),
    (1, 'Die Physiker', 1962, '978-3-257-23047-1', 96),
    (1, 'Der Richter und sein Henker', 1952, '978-3-257-21435-8', 128),
    (2, 'Homo faber', 1957, '978-3-518-36854-4', 203),
    (2, 'Stiller', 1954, '978-3-518-36605-2', 438),
    (3, 'Der grüne Heinrich', 1855, NULL, 880),
    (4, 'Heidis Lehr- und Wanderjahre', 1880, NULL, 240),
    (5, 'A Wizard of Earthsea', 1968, '978-0-547-77374-2', 183),
    (5, 'The Left Hand of Darkness', 1969, '978-0-441-47812-5', 304);

CREATE VIEW library.book_overview AS
SELECT b.title, a.first_name || ' ' || a.last_name AS author, b.published, b.pages
FROM library.book b
JOIN library.author a ON a.id = b.author_id;

GRANT USAGE ON SCHEMA library TO reader, auditor;
GRANT SELECT, INSERT, UPDATE ON library.author, library.book TO reader;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA library TO reader;
GRANT SELECT ON library.book_overview TO auditor;

RESET ROLE;

-- Covers for testing large objects; the other books have none. Only a superuser can read files.
UPDATE library.book SET cover = pg_read_binary_file('/docker-entrypoint-initdb.d/claude.png')
WHERE title IN ('Homo faber', 'Stiller');
