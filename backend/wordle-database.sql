CREATE DATABASE IF NOT EXISTS magyar_wordle CHARACTER SET utf8mb4 COLLATE utf8mb4_hungarian_ci;
USE magyar_wordle;

CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS words (
    id INT AUTO_INCREMENT PRIMARY KEY,
    word VARCHAR(20) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS scores (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    word_id INT NOT NULL,
    attempts INT NOT NULL,
    won BOOLEAN NOT NULL,
    played_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (word_id) REFERENCES words(id) ON DELETE CASCADE
);

INSERT IGNORE INTO words (word) VALUES
('CSALÁD'), ('GYEREK'), ('SZERET'), ('GYÖNYÖR'), ('CSILLAG'),
('SZIVAR'), ('NYUSZI'), ('KUTYA'), ('MACSKA'), ('TAVASZ'),
('VIRÁG'), ('ALMAFA'), ('BARACK'), ('SZŐLŐS'), ('CSOKIS'),
('KÁVÉZÓ'), ('FARKAS'), ('MEDVÉS'), ('TENGER'), ('FELHŐS');


-- További öt magyar betűre bontható megfejtések.
INSERT IGNORE INTO words (word) VALUES
('ABLAK'),
('ALKAT'),
('BÁNAT'),
('BÉRES'),
('BIRKA'),
('CÉLBA'),
('DIÓFA'),
('DUNÁN'),
('ERDŐS'),
('FENÉK'),
('HÁZAK'),
('HÍDAS'),
('KABÁT'),
('KALAP'),
('KAPAR'),
('KAPUS'),
('KERET'),
('KÉPES'),
('KÍVÜL'),
('KÖRÖM'),
('LÁMPA'),
('LEHET'),
('MAGAS'),
('MÁGIA'),
('MAJOM'),
('MALAC'),
('MAMUT'),
('MEDVE'),
('MELEG'),
('MINTA'),
('NAPOS'),
('NEHÉZ'),
('NEMES'),
('PATAK'),
('PÉLDA'),
('PEREM'),
('PIROS'),
('POKOL'),
('RÁDIÓ'),
('RÉTES'),
('SÁROS'),
('SÁTOR'),
('SIKER'),
('SOKAN'),
('SZABAD'),
('SZÁMOL'),
('SZEMES'),
('SZERDA'),
('SZÍNES'),
('TÁBOR'),
('TALÁN'),
('TÉGLA'),
('TEHÉN'),
('TÖRÖK'),
('TÖVIS'),
('ÚJABB'),
('VADON'),
('VÁGÁS'),
('VÁLASZ'),
('VÁROS'),
('VÁSÁR'),
('VÉRES'),
('VIDÉK'),
('VILÁG'),
('ZABOS'),
('ZÁLOG'),
('ZEBRA'),
('ZENÉL');
