// La page au repos : personne ne la regarde (une autre fenêtre est devant) ou personne n'y touche depuis un moment.
// Les mouvements sans fin (le souffle des Poks, la météo…) s'arrêtent là où ils en sont, et reprennent au premier
// geste. Le moteur de Nest sous Linux (WebKitGTK) redessine toute la fenêtre pour chaque image d'une animation : trois
// Poks qui respirent, c'était la moitié d'un cœur, sans arrêt. Les animations qui ont une fin, elles, vont au bout :
// un message qui arrive pendant ce temps s'affiche.
// `html[data-rest]` le dit au reste de l'app (lib/gaze.ts). Sous forme de texte : posé dans <head> par le layout.

export const REST_AFTER = 30_000;

export const REST_SCRIPT = `(() => {
  const root = document.documentElement, held = new Set();
  let last = Date.now(), sweep;
  const hush = () => {
    for (const a of document.getAnimations?.() ?? []) {
      if (a.playState === "running" && a.effect?.getComputedTiming().iterations === Infinity) { a.pause(); held.add(a); }
    }
  };
  const check = () => {
    const away = !document.hasFocus() || Date.now() - last > ${REST_AFTER};
    if (away === root.hasAttribute("data-rest")) return;
    root.toggleAttribute("data-rest", away);
    clearInterval(sweep);
    if (away) {
      hush();
      sweep = setInterval(hush, 2000); // un Pok arrivé entre-temps
    } else {
      // Une animation remplacée entre-temps (le Pok a changé d'état) n'est plus en pause : on la laisse.
      for (const a of held) if (a.playState === "paused") a.play();
      held.clear();
    }
  };
  const touched = () => { last = Date.now(); if (root.hasAttribute("data-rest")) check(); };
  for (const type of ["pointermove", "pointerdown", "keydown", "wheel", "touchstart"]) addEventListener(type, touched, { capture: true, passive: true });
  // Le focus qui part dans une mini-app (une iframe) fait aussi « blur » : on regarde un instant après.
  for (const type of ["focus", "blur"]) addEventListener(type, () => setTimeout(() => { last = Date.now(); check(); }, 50));
  document.addEventListener("visibilitychange", check);
  setInterval(check, 5000);
  check();
})();`;

export const resting = () => typeof document !== "undefined" && document.documentElement.hasAttribute("data-rest");
