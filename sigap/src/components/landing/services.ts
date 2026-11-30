// Shared definition of the three services offered inside the 3D "Ruang Izin".
// Both the Three.js scene (panel textures) and the HTML overlay (accessible
// controls) read from this single source so they never drift apart.

export type Service = {
  id: "register" | "login" | "verify";
  eyebrow: string;
  title: string;
  sub: string;
  desc: string;
  cta: string;
  href: string;
  /** Three.js hexadecimal colour for glow/lights. */
  accent: number;
  /** CSS/canvas colour string for the matching tint. */
  accentCss: string;
};

export const SERVICES: Service[] = [
  {
    id: "register",
    eyebrow: "01 · PENDAFTARAN",
    title: "Ajukan Izin",
    sub: "Daftarkan aplikasi & akun OPD",
    desc: "Ajukan akun operator OPD untuk mendaftarkan aplikasi, memulai asesmen keamanan, dan mengajukan sertifikasi.",
    cta: "Ajukan Akun OPD",
    href: "/register",
    accent: 0x6366f1,
    accentCss: "#818cf8",
  },
  {
    id: "login",
    eyebrow: "02 · PORTAL",
    title: "Masuk Portal",
    sub: "Kelola asesmen & sertifikasi",
    desc: "Masuk ke portal untuk memantau kerentanan, menindaklanjuti temuan, menerbitkan sertifikat, dan menandatangani dokumen.",
    cta: "Masuk ke Portal",
    href: "/login",
    accent: 0x22d3ee,
    accentCss: "#22d3ee",
  },
  {
    id: "verify",
    eyebrow: "03 · VERIFIKASI",
    title: "Verifikasi Sertifikat",
    sub: "Cek keaslian sertifikat OPD",
    desc: "Siapa pun dapat memeriksa keaslian sertifikat aplikasi lewat nomor sertifikat, lengkap dengan status dan masa berlakunya.",
    cta: "Cek Sertifikat",
    href: "#verifikasi",
    accent: 0xa855f7,
    accentCss: "#c084fc",
  },
];