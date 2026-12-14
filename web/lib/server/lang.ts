import { LANGUAGES, type Book, translate } from "@/lib/i18n";
import texts from "@/lib/i18n/en";
import server from "@/lib/i18n/en-server";
import { db } from "./db";

// La langue d'une personne, pour ce que le serveur lui écrit hors de l'app : bots, notifications.
// Dans l'app, c'est l'affichage qui traduit (fromServer, lib/i18n.ts).
const BOOKS: Record<string, Book> = { en: { texts, server } };

export const langOf = (userId: number): string => (db().prepare("SELECT lang FROM users WHERE id = ?").get(userId) as any)?.lang ?? "fr";
export const inLang = (lang: string | null | undefined, text: string) => (BOOKS[lang ?? "fr"] ? translate(text, BOOKS[lang!]) : text);
export const say = (userId: number, text: string) => inLang(langOf(userId), text);

// Le nom de la langue, pour les consignes données au modèle.
export const languageName = (lang: string | null | undefined) => (lang && lang !== "fr" && LANGUAGES.some((l) => l.id === lang) ? "anglais" : "français");
