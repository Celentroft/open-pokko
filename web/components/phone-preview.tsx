"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ExternalLink, Play, RotateCw, Smartphone } from "lucide-react";
import { t } from "@/lib/i18n";

// #/phone : l'application dans un cadre de téléphone, pour la tester sur un ordinateur. Le cadre contient la
// vraie page (même adresse, même session) à la taille d'un téléphone : ce qu'on y voit est ce que voit un
// téléphone, aux zones réservées près (barre d'état, barre de geste), dessinées autour.

type Device = {
  id: string;
  name: string;
  // Taille de l'écran en points CSS, en portrait.
  w: number;
  h: number;
  // Barre d'état et barre de geste : l'app ne dessine pas dessous.
  top: number;
  bottom: number;
  radius: number;
  cutout: "island" | "hole" | "none";
};

const DEVICES: Device[] = [
  { id: "iphone", name: "iPhone 16", w: 393, h: 852, top: 54, bottom: 34, radius: 55, cutout: "island" },
  { id: "iphone-pro-max", name: "iPhone 16 Pro Max", w: 440, h: 956, top: 62, bottom: 34, radius: 62, cutout: "island" },
  { id: "iphone-se", name: "iPhone SE", w: 375, h: 667, top: 20, bottom: 0, radius: 0, cutout: "none" },
  { id: "pixel", name: "Pixel 9", w: 412, h: 915, top: 40, bottom: 24, radius: 46, cutout: "hole" },
  { id: "galaxy", name: "Galaxy S24", w: 360, h: 780, top: 36, bottom: 24, radius: 40, cutout: "hole" },
];

const STORAGE = "pokko-phone-preview";
const BEZEL = 12;

const clock = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export function isPhoneRoute() {
  return typeof window !== "undefined" && /^#\/phone\/?$/.test(window.location.hash);
}

export function PhonePreview() {
  const saved = typeof window === "undefined" ? null : JSON.parse(localStorage.getItem(STORAGE) ?? "null");
  const [deviceId, setDeviceId] = useState<string>(saved?.device ?? "iphone");
  const [landscape, setLandscape] = useState<boolean>(saved?.landscape ?? false);
  const [fit, setFit] = useState<boolean>(saved?.fit ?? true);
  const [time, setTime] = useState(clock);
  const [scale, setScale] = useState(1);
  // Le lancement : l'écran d'accueil, un tap sur l'icône, l'icône qui grandit jusqu'à remplir l'écran.
  const [launch, setLaunch] = useState<"home" | "open" | "app">("home");
  const [run, setRun] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const device = DEVICES.find((d) => d.id === deviceId) ?? DEVICES[0];

  useEffect(() => {
    localStorage.setItem(STORAGE, JSON.stringify({ device: deviceId, landscape, fit }));
  }, [deviceId, landscape, fit]);

  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setLaunch("home");
    const open = setTimeout(() => setLaunch("open"), calm ? 0 : 700);
    const app = setTimeout(() => setLaunch("app"), calm ? 0 : 700 + 520);
    return () => {
      clearTimeout(open);
      clearTimeout(app);
    };
  }, [run]);

  useEffect(() => {
    document.title = t("Aperçu téléphone · Open-Pokko");
    const tick = setInterval(() => setTime(clock()), 10_000);
    return () => clearInterval(tick);
  }, []);

  // En paysage, la barre d'état disparaît et les zones réservées passent sur les côtés (encoche à gauche).
  const screenW = landscape ? device.h : device.w;
  const screenH = landscape ? device.w : device.h;
  const outerW = screenW + BEZEL * 2;
  const outerH = screenH + BEZEL * 2;

  // Tient dans la fenêtre, sans jamais agrandir : 1 point CSS du téléphone = 1 pixel de l'écran.
  useLayoutEffect(() => {
    const measure = () => {
      const box = stage.current?.getBoundingClientRect();
      if (!box) return;
      setScale(fit ? Math.min(1, (box.width - 32) / outerW, (box.height - 32) / outerH) : 1);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [fit, outerW, outerH]);

  const inset = landscape
    ? { top: 0, bottom: device.bottom ? 21 : 0, left: device.cutout === "none" ? 0 : device.top, right: device.cutout === "none" ? 0 : device.top }
    : { top: device.top, bottom: device.bottom, left: 0, right: 0 };

  // Le modèle ou le sens change : les zones réservées aussi.
  useEffect(() => {
    setInsets(frame.current, inset);
  }, [inset.top, inset.bottom, inset.left, inset.right]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="fixed inset-0 flex flex-col bg-[#0B0B0D] text-white">
      <header className="flex flex-wrap items-center gap-2 border-b border-white/10 px-4 py-2.5 text-sm">
        <Smartphone className="size-4 opacity-70" aria-hidden />
        <span className="mr-2 font-medium">{t("Aperçu téléphone")}</span>
        <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={t("Modèle")}>
          {DEVICES.map((d) => (
            <button
              key={d.id}
              role="radio"
              aria-checked={d.id === deviceId}
              onClick={() => setDeviceId(d.id)}
              className={`rounded-full px-3 py-1 transition-colors ${d.id === deviceId ? "bg-white text-black" : "bg-white/5 hover:bg-white/10"}`}
            >
              {d.name}
            </button>
          ))}
        </div>
        <span className="ml-1 tabular-nums opacity-60">
          {screenW} × {screenH}
        </span>
        <div className="ml-auto flex items-center gap-1">
          <button onClick={() => setLandscape((v) => !v)} className="flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1 hover:bg-white/10" aria-pressed={landscape}>
            <RotateCw className="size-3.5" aria-hidden />
            {landscape ? t("Paysage") : t("Portrait")}
          </button>
          <button onClick={() => setFit((v) => !v)} className="rounded-full bg-white/5 px-3 py-1 tabular-nums hover:bg-white/10" title={t("Taille réelle ou ajustée à la fenêtre")}>
            {fit ? `${Math.round(scale * 100)} %` : "100 %"}
          </button>
          <button onClick={() => setRun((n) => n + 1)} className="flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1 hover:bg-white/10">
            <Play className="size-3.5" aria-hidden />
            {t("Relancer l'app")}
          </button>
          <a href="/" className="flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1 hover:bg-white/10">
            <ExternalLink className="size-3.5" aria-hidden />
            {t("Quitter l'aperçu")}
          </a>
        </div>
      </header>

      <div ref={stage} className={`flex min-h-0 flex-1 justify-center p-4 ${fit ? "items-center overflow-hidden" : "items-start overflow-auto"}`}>
        {/* Le cadre garde sa vraie taille dans la mise en page réduite, pour que le défilement reste juste. */}
        <div style={{ width: outerW * scale, height: outerH * scale }} className="shrink-0">
          <div
            style={{ width: outerW, height: outerH, transform: `scale(${scale})`, transformOrigin: "top left", borderRadius: device.radius ? device.radius + BEZEL : 18, padding: BEZEL }}
            className="bg-[#1c1c1f] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8),inset_0_0_0_2px_#2c2c30]"
          >
            <div style={{ width: screenW, height: screenH, borderRadius: device.radius }} className="relative overflow-hidden bg-black">
              
              {/* Rechargée à chaque lancement : l'écran de lancement de l'app joue sous l'icône qui grandit. */}
              {launch !== "home" && (
              <iframe
                key={run}
                ref={frame}
                src="/#/"
                title={t("Open-Pokko sur téléphone")}
                allow="microphone; clipboard-write"
                // Plein écran, comme une app installée : la page passe sous la barre d'état et la barre de geste, et
                // reçoit leurs tailles comme le ferait env(safe-area-inset-*) sur un vrai téléphone.
                onLoad={() => setInsets(frame.current, inset)}
                className="absolute inset-0 size-full border-0 bg-black"
              />
              )}
              {launch !== "app" && <HomeScreen opening={launch === "open"} landscape={landscape} top={landscape ? 0 : device.top} />}
              {!landscape && <StatusBar device={device} time={time} home={launch !== "app"} />}
              {device.bottom > 0 && <div className="pointer-events-none absolute bottom-2 left-1/2 z-20 h-[5px] w-[134px] -translate-x-1/2 rounded-full bg-white mix-blend-difference" />}
            </div>
          </div>
        </div>
      </div>
      <p className="px-4 pb-3 text-center text-xs opacity-50">{t("Pour tester l'installation, les notifications et le micro, il faut un vrai téléphone.")}</p>
    </div>
  );
}

function setInsets(frame: HTMLIFrameElement | null, inset: { top: number; bottom: number; left: number; right: number }) {
  const root = frame?.contentDocument?.documentElement;
  if (!root) return;
  for (const side of ["top", "bottom", "left", "right"] as const) root.style.setProperty(`--safe-${side}`, `${inset[side]}px`);
}

function StatusBar({ device, time, home }: { device: Device; time: string; home: boolean }) {
  return (
    <div style={{ height: device.top }} className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between px-7 text-[15px] font-semibold text-white [text-shadow:0_0_8px_rgb(0_0_0/0.45)]">
      <span className="tabular-nums">{time}</span>
      {device.cutout === "island" && <span className="absolute left-1/2 top-[11px] h-[34px] w-[124px] -translate-x-1/2 rounded-full bg-black ring-1 ring-white/5" />}
      {device.cutout === "hole" && <span className="absolute left-1/2 top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#111] ring-1 ring-white/10" />}
      <span className="flex items-center gap-1.5" aria-hidden>
        <svg width="18" height="11" viewBox="0 0 18 11" fill="currentColor">
          <rect x="0" y="7" width="3" height="4" rx="1" />
          <rect x="5" y="5" width="3" height="6" rx="1" />
          <rect x="10" y="2.5" width="3" height="8.5" rx="1" />
          <rect x="15" y="0" width="3" height="11" rx="1" />
        </svg>
        <svg width="25" height="12" viewBox="0 0 25 12" fill="none" stroke="currentColor">
          <rect x="0.5" y="0.5" width="21" height="11" rx="3" opacity="0.5" />
          <rect x="2" y="2" width="15" height="8" rx="1.5" fill="currentColor" stroke="none" />
          <path d="M23 4v4" strokeLinecap="round" opacity="0.5" />
        </svg>
      </span>
    </div>
  );
}

// Un écran d'accueil de téléphone, l'icône d'Open-Pokko au milieu des autres. `opening` : touchée, elle grandit
// jusqu'à remplir l'écran, dans la couleur de fond de l'app.
function HomeScreen({ opening, landscape, top }: { opening: boolean; landscape: boolean; top: number }) {
  const others = landscape ? 11 : 15;
  return (
    <div className="phone-home absolute inset-0" style={{ paddingTop: top + 24 }}>
      <div className={`mx-auto grid gap-x-5 gap-y-6 px-6 ${landscape ? "grid-cols-6" : "grid-cols-4"}`}>
        {Array.from({ length: others + 1 }, (_, i) =>
          i === 5 ? (
            <div key={i} className="flex flex-col items-center gap-1.5">
              <div className={`phone-icon relative size-[60px] ${opening ? "phone-icon-open" : ""}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/icon-192.png" alt="" className="size-full rounded-[14px]" />
              </div>
              <span className={`text-[11px] text-white/90 transition-opacity ${opening ? "opacity-0" : ""}`}>Open-Pokko</span>
            </div>
          ) : (
            <div key={i} className={`flex flex-col items-center gap-1.5 transition-all duration-300 ${opening ? "scale-90 opacity-0" : ""}`}>
              <div className="size-[60px] rounded-[14px] bg-white/10 backdrop-blur" style={{ background: `hsl(${(i * 47) % 360} 30% 30% / 0.55)` }} />
              <span className="h-2 w-10 rounded-full bg-white/15" />
            </div>
          ),
        )}
      </div>
    </div>
  );
}
