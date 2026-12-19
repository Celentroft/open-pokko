// « Partager » sur Android arrive ici. D'habitude, sw.js garde le partage sur le téléphone et rien n'atteint le serveur.
// S'il n'est pas encore prêt, on ouvre l'app, qui dira de recommencer.
const open = () => new Response(null, { status: 303, headers: { Location: "/#/share" } });

export const GET = open;
export const POST = open;
