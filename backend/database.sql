CREATE DATABASE IF NOT EXISTS magyar_more_or_less CHARACTER SET utf8mb4 COLLATE utf8mb4_hungarian_ci;
USE magyar_more_or_less;

CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    best_streak INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(150) NOT NULL,
    category VARCHAR(50) NOT NULL,
    value BIGINT NOT NULL,
    unit VARCHAR(50) NOT NULL
);

INSERT IGNORE INTO items (title, category, value, unit) VALUES
('Budapest lakossága', 'Földrajz', 1685000, 'fő'),
('Debrecen lakossága', 'Földrajz', 201000, 'fő'),
('A Kékes magassága', 'Földrajz', 1014, 'méter'),
('A Balaton hossza', 'Földrajz', 77, 'km'),
('A Balaton legnagyobb mélysége', 'Földrajz', 12, 'méter'),
('A Duna magyarországi szakasza', 'Földrajz', 417, 'km'),
('A Tisza magyarországi szakasza', 'Földrajz', 597, 'km'),
('A Hortobágyi Nemzeti Park területe', 'Földrajz', 82000, 'hektár'),
('Magyarország területe', 'Földrajz', 93030, 'km²'),
('Puskás Aréna befogadóképessége', 'Sport', 67215, 'néző'),
('Magyar olimpiai aranyérmek száma (nyári)', 'Sport', 184, 'aranyérem'),
('Puskás Ferenc válogatott góljai', 'Sport', 84, 'gól'),
('Hungaroring pályahossza', 'Sport', 4381, 'méter'),
('Országház magassága', 'Építészet', 96, 'méter'),
('Országház helyiségeinek száma', 'Építészet', 691, 'helyiség'),
('Lánchíd hossza', 'Építészet', 375, 'méter'),
('Megyeri híd hossza', 'Építészet', 1862, 'méter'),
('Esztergomi bazilika magassága', 'Építészet', 100, 'méter'),
('Honfoglalás éve', 'Történelem', 895, 'év'),
('Szent István megkoronázása', 'Történelem', 1000, 'év'),
('Aranybulla kiadása', 'Történelem', 1222, 'év'),
('Nándorfehérvári diadal éve', 'Történelem', 1456, 'év'),
('1848-as forradalom éve', 'Történelem', 1848, 'év'),
('Magyar Nobel-díjasok száma', 'Tudomány & Kultúra', 16, 'fő'),
('Rubik-kocka feltalálásának éve', 'Tudomány & Kultúra', 1974, 'év'),
('Magyar ábécé betűinek száma (teljes)', 'Tudomány & Kultúra', 44, 'betű'),
('Szegedi Dóm harangjának tömege', 'Tudomány & Kultúra', 8537, 'kg'),
('Miskolci Lillafüredi vízesés magassága', 'Földrajz', 20, 'méter');
