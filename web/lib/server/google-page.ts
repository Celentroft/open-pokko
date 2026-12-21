import { inLang } from "./lang";

// Les pages d'un lien Google : ouvertes dans n'importe quel navigateur, sans être connecté à Open-Pokko.
const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`).replaceAll("« ", "«\u00a0").replace(/ ([»:;?!])/g, "\u00a0$1");
const HEADERS = { "Content-Type": "text/html; charset=utf-8", "Referrer-Policy": "no-referrer", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

const page = (lang: string, body: string, status = 200) =>
  new Response(
    `<!doctype html><html lang="${lang === "en" ? "en" : "fr"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Open-Pokko</title>
<style>:root{color-scheme:light dark;--bg:#fafafa;--ink:#161618;--soft:#5c5c66;--card:#fff;--line:#e4e4e7;--go:#161618;--on:#fff}@media(prefers-color-scheme:dark){:root{--bg:#0e0e10;--ink:#f4f4f5;--soft:#a1a1aa;--card:#1a1a1d;--line:#2e2e33;--go:#f4f4f5;--on:#161618}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:20px;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,sans-serif}main{width:100%;max-width:440px;background:var(--card);border:1px solid var(--line);border-radius:22px;padding:28px 24px}svg{display:block;margin-bottom:16px}h1{font-size:21px;line-height:1.25;margin:0 0 8px;letter-spacing:-.01em}p{margin:0 0 16px;color:var(--soft)}b{color:var(--ink);overflow-wrap:anywhere}ol{margin:0;padding-left:20px;color:var(--soft)}li{margin-bottom:18px}li::marker{color:var(--ink);font-weight:600}a.go,button{display:block;width:100%;min-height:46px;margin-top:10px;padding:11px 16px;border:0;border-radius:99px;background:var(--go);color:var(--on);font:600 15px system-ui,sans-serif;text-align:center;text-decoration:none;cursor:pointer}button:disabled{opacity:.5}input{width:100%;height:46px;margin-top:10px;padding:0 14px;border:1px solid var(--line);border-radius:12px;background:var(--bg);color:var(--ink);font:16px system-ui,sans-serif}:focus-visible{outline:2px solid #ff6b4a;outline-offset:2px}.no{color:#d92d20;margin:10px 0 0}@media(prefers-color-scheme:dark){.no{color:#f87171}}</style>
<main><svg width="44" height="44" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 14c26 0 42 18 42 42 0 23-16 34-42 34S8 79 8 56c0-24 16-42 42-42Z" fill="#FF6B4A"/><path d="M50 15c0-8 5-12 12-12-1 8-5 12-12 12Z" fill="#FF6B4A"/><g fill="#161210" transform="rotate(-8 60 48)"><ellipse cx="50" cy="48" rx="5.5" ry="8.5"/><ellipse cx="72" cy="48" rx="5.5" ry="8.5"/></g></svg>${body}</main></html>`,
    { status, headers: HEADERS },
  );

// Les textes sont des phrases entières : la traduction se fait dessus, puis l'adresse est mise en valeur.
export const donePage = (lang: string, email: string, services: string[]) =>
  page(lang, `<h1>${escape(inLang(lang, "C’est branché."))}</h1><p><b>${escape(email)}</b><br>${escape(services.map((s) => inLang(lang, s)).join(", "))}</p><p style="margin:0">${escape(inLang(lang, "Tu peux fermer cette page. Pour un autre compte, ouvre son lien."))}</p>`);

export const errorPage = (lang: string, message: string, status = 400) => page(lang, `<h1>${escape(inLang(lang, "Ça n’a pas marché."))}</h1><p style="margin:0" role="alert">${escape(inLang(lang, message))}</p>`, status);

// Sans adresse https, Google ne peut pas revenir ici : la personne recopie l'adresse de la page qui ne s'ouvre pas.
export function pastePage(lang: string, email: string, url: string, state: string) {
  const s = (text: string) => escape(inLang(lang, text));
  return page(
    lang,
    `<h1>${s("Brancher un compte Google")}</h1><p><b>${escape(email)}</b></p>
<ol><li>${s("Choisis ce compte et clique « Autoriser ». Si Google dit que l’appli n’est pas vérifiée : « Paramètres avancés », puis « Accéder à Open-Pokko ». C’est la tienne.")}<a class="go" href="${escape(url)}" target="_blank" rel="noreferrer">${s("Ouvrir Google")}</a></li>
<li style="margin:0">${s("À la fin, une page ne s’ouvre pas : c’est normal. Copie son adresse, tout en haut, et colle-la ici.")}<form><input name="address" required autocomplete="off" inputmode="url" placeholder="http://127.0.0.1:53682/…" aria-label="${s("L’adresse de la page")}"><button>${s("Terminer")}</button><p class="no" role="alert" hidden></p></form></li></ol>
<script>const f=document.forms[0],e=f.querySelector(".no"),b=f.querySelector("button");f.onsubmit=async(v)=>{v.preventDefault();b.disabled=true;e.hidden=true;try{const r=await fetch("/api/google/link",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({state:${JSON.stringify(state).replace(/</g, "\\u003c")},address:f.address.value})});const h=await r.json();if(!r.ok)throw Error(h.error);document.querySelector("main").innerHTML=h.html}catch(x){e.textContent=x.message;e.hidden=false}b.disabled=false}</script>`,
  );
}

export const mainOf = async (response: Response) => (await response.text()).match(/<main>([\s\S]*)<\/main>/)![1];
