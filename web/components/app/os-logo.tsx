import { ConnectorLogo } from "@/components/app/connector-logo";
import almalinux from "./logos/os/almalinux.svg";
import alpine from "./logos/os/alpine.svg";
import arch from "./logos/os/arch.svg";
import cachyos from "./logos/os/cachyos.svg";
import centos from "./logos/os/centos.svg";
import debian from "./logos/os/debian.svg";
import endeavouros from "./logos/os/endeavouros.svg";
import fedora from "./logos/os/fedora.svg";
import freebsd from "./logos/os/freebsd.svg";
import gentoo from "./logos/os/gentoo.svg";
import kali from "./logos/os/kali.svg";
import linux from "./logos/os/linux.svg";
import linuxmint from "./logos/os/linuxmint.svg";
import macos from "./logos/os/macos.svg";
import manjaro from "./logos/os/manjaro.svg";
import nixos from "./logos/os/nixos.svg";
import opensuse from "./logos/os/opensuse.svg";
import openwrt from "./logos/os/openwrt.svg";
import pop from "./logos/os/pop.svg";
import proxmox from "./logos/os/proxmox.svg";
import raspbian from "./logos/os/raspbian.svg";
import rhel from "./logos/os/rhel.svg";
import rocky from "./logos/os/rocky.svg";
import ubuntu from "./logos/os/ubuntu.svg";
import voidLinux from "./logos/os/void.svg";
import zorin from "./logos/os/zorin.svg";

// Les logos des systèmes, rangés sous l'« ID » de /etc/os-release (tracés : gilbarbara/logos et Simple Icons, CC0).
const LOGOS: Record<string, { src: string }> = { almalinux, alpine, arch, cachyos, centos, debian, endeavouros, fedora, freebsd, gentoo, kali, linux, linuxmint, macos, manjaro, nixos, opensuse, openwrt, pop, proxmox, raspbian, rhel, rocky, ubuntu, void: voidLinux, zorin };

// Le logo du système d'un serveur ; le manchot pour un Linux sans logo, l'icône habituelle tant qu'on ne sait pas.
export function OsLogo({ id, size = 32 }: { id?: string; size?: number }) {
  if (!id) return <ConnectorLogo id="servers" size={size} />;
  const logo = LOGOS[id.startsWith("opensuse") ? "opensuse" : id] ?? linux;
  return (
    <span aria-hidden className="grid shrink-0 place-items-center overflow-hidden rounded-control bg-[#F4F4F5]" style={{ width: size, height: size }}>
      <img src={logo.src} alt="" className="size-full object-contain" style={{ padding: size * 0.16 }} />
    </span>
  );
}
