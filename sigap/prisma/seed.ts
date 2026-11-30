import { PrismaClient, Role, AppType, AppEnv, AppStatus, AssessmentType, AssessmentStatus, Severity, VulnStatus } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const now = new Date();
const daysAgo = (n: number) => new Date(now.getTime() - n * 86400000);
const daysAhead = (n: number) => new Date(now.getTime() + n * 86400000);

function mulberry32(a: number) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(2026);

const colors = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#14b8a6", "#ec4899", "#84cc16", "#f97316"];

const opds = [
  { name: "Dinas Komunikasi dan Informatika", slug: "diskominfo", code: "1.01", head: "Dr. H. Asep Setiawan, S.Sos., M.Si.", email: "diskominfo@ciamiskab.go.id", phone: "(0265) 771-101", address: "Jl. Jenderal Sudirman No. 1, Ciamis", website: "https://diskominfo.ciamiskab.go.id" },
  { name: "Dinas Pendidikan", slug: "disdik", code: "1.02", head: "H. Usep Saepuloh, S.Pd., M.Pd.", email: "disdik@ciamiskab.go.id", phone: "(0265) 771-102", address: "Jl. Dr. Sutomo No. 12, Ciamis", website: "https://disdik.ciamiskab.go.id" },
  { name: "Dinas Kesehatan", slug: "dinkes", code: "1.03", head: "dr. Hj. Siti Nurjanah, M.Kes.", email: "dinkes@ciamiskab.go.id", phone: "(0265) 771-103", address: "Jl. Cilacap No. 45, Ciamis", website: "https://dinkes.ciamiskab.go.id" },
  { name: "Dinas Pekerjaan Umum dan Penataan Ruang", slug: "dpupr", code: "1.04", head: "Ir. H. Dedi Mulyana, M.T.", email: "dpupr@ciamiskab.go.id", phone: "(0265) 771-104", address: "Jl. Raya Ciamis No. 88, Ciamis", website: "https://dpupr.ciamiskab.go.id" },
  { name: "Dinas Sosial", slug: "dinsos", code: "1.05", head: "Hj. Euis Komariah, S.E., M.M.", email: "dinsos@ciamiskab.go.id", phone: "(0265) 771-105", address: "Jl. Ahmad Dahlan No. 7, Ciamis", website: "https://dinsos.ciamiskab.go.id" },
  { name: "Dinas Perhubungan", slug: "dishub", code: "1.06", head: "H. Dadang Supriatna, S.H., M.Si.", email: "dishub@ciamiskab.go.id", phone: "(0265) 771-106", address: "Jl. Ir. H. Juanda No. 21, Ciamis", website: "https://dishub.ciamiskab.go.id" },
  { name: "Dinas Lingkungan Hidup", slug: "dlh", code: "1.07", head: "Ir. Hj. Nining Suryani, M.P.", email: "dlh@ciamiskab.go.id", phone: "(0265) 771-107", address: "Jl. Cikunten No. 3, Ciamis", website: "https://dlh.ciamiskab.go.id" },
  { name: "Dinas Pertanian dan Ketahanan Pangan", slug: "distan", code: "1.08", head: "Ir. H. Suparman, M.P.", email: "distan@ciamiskab.go.id", phone: "(0265) 771-108", address: "Jl. Raya Banjar No. 56, Ciamis", website: "https://distan.ciamiskab.go.id" },
  { name: "Dinas Perikanan dan Peternakan", slug: "diskanak", code: "1.09", head: "H. Iwan Ridwan, S.Pi., M.Si.", email: "diskanak@ciamiskab.go.id", phone: "(0265) 771-109", address: "Jl. Raya Ciamis No. 90, Ciamis", website: "https://diskanak.ciamiskab.go.id" },
  { name: "Dinas Pariwisata dan Kebudayaan", slug: "disparbud", code: "1.10", head: "H. Asep Saeful Millah, S.Sos.", email: "disparbud@ciamiskab.go.id", phone: "(0265) 771-110", address: "Jl. Jenderal Sudirman No. 45, Ciamis", website: "https://disparbud.ciamiskab.go.id" },
  { name: "Dinas Perindustrian dan Perdagangan", slug: "disperindag", code: "1.11", head: "Hj. Yani Suryani, S.E., M.M.", email: "disperindag@ciamiskab.go.id", phone: "(0265) 771-111", address: "Jl. Ahmad Dahlan No. 12, Ciamis", website: "https://disperindag.ciamiskab.go.id" },
  { name: "Dinas Kependudukan dan Catatan Sipil", slug: "disdukcapil", code: "1.12", head: "H. Budi Hermawan, S.Sos., M.Si.", email: "disdukcapil@ciamiskab.go.id", phone: "(0265) 771-112", address: "Jl. Raya Ciamis No. 1, Ciamis", website: "https://disdukcapil.ciamiskab.go.id" },
  { name: "Dinas Tenaga Kerja", slug: "disnaker", code: "1.13", head: "H. Kurniawan, S.E.", email: "disnaker@ciamiskab.go.id", phone: "(0265) 771-113", address: "Jl. Cilacap No. 10, Ciamis", website: "https://disnaker.ciamiskab.go.id" },
  { name: "Dinas Pemberdayaan Masyarakat dan Desa", slug: "dpmd", code: "1.14", head: "H. Tatang Sutiana, S.Sos.", email: "dpmd@ciamiskab.go.id", phone: "(0265) 771-114", address: "Jl. Jenderal Sudirman No. 88, Ciamis", website: "https://dpmd.ciamiskab.go.id" },
  { name: "Dinas Pengendalian Penduduk dan KB", slug: "dppkb", code: "1.15", head: "dr. Hj. Lilis Suryani", email: "dppkb@ciamiskab.go.id", phone: "(0265) 771-115", address: "Jl. Ahmad Dahlan No. 5, Ciamis", website: "https://dppkb.ciamiskab.go.id" },
  { name: "Dinas Pemuda dan Olahraga", slug: "dispora", code: "1.16", head: "H. Asep Kurnia, S.Pd.", email: "dispora@ciamiskab.go.id", phone: "(0265) 771-116", address: "Jl. Ir. H. Juanda No. 50, Ciamis", website: "https://dispora.ciamiskab.go.id" },
  { name: "Badan Perencanaan Pembangunan Daerah", slug: "bappeda", code: "2.01", head: "Ir. H. Agus Kusnadi, M.M.", email: "bappeda@ciamiskab.go.id", phone: "(0265) 771-201", address: "Jl. Jenderal Sudirman No. 2, Ciamis", website: "https://bappeda.ciamiskab.go.id" },
  { name: "Badan Pengelolaan Keuangan dan Aset Daerah", slug: "bpkad", code: "2.02", head: "H. Dedi Suryadi, S.E., M.Si.", email: "bpkad@ciamiskab.go.id", phone: "(0265) 771-202", address: "Jl. Jenderal Sudirman No. 3, Ciamis", website: "https://bpkad.ciamiskab.go.id" },
  { name: "Badan Kepegawaian dan Pengembangan SDM", slug: "bkpsdm", code: "2.03", head: "H. Asep Suryana, S.Sos., M.Si.", email: "bkpsdm@ciamiskab.go.id", phone: "(0265) 771-203", address: "Jl. Jenderal Sudirman No. 4, Ciamis", website: "https://bkpsdm.ciamiskab.go.id" },
  { name: "Inspektorat Daerah", slug: "inspektorat", code: "3.01", head: "H. Asep Dadang, S.E., M.M.", email: "inspektorat@ciamiskab.go.id", phone: "(0265) 771-301", address: "Jl. Jenderal Sudirman No. 5, Ciamis", website: "https://inspektorat.ciamiskab.go.id" },
  { name: "Badan Penanggulangan Bencana Daerah", slug: "bpbd", code: "2.04", head: "H. Asep Suherman, S.Sos.", email: "bpbd@ciamiskab.go.id", phone: "(0265) 771-204", address: "Jl. Cilacap No. 99, Ciamis", website: "https://bpbd.ciamiskab.go.id" },
  { name: "Satuan Polisi Pamong Praja", slug: "satpolpp", code: "4.01", head: "H. Asep Saepudin, S.H., M.H.", email: "satpolpp@ciamiskab.go.id", phone: "(0265) 771-401", address: "Jl. Jenderal Sudirman No. 6, Ciamis", website: "https://satpolpp.ciamiskab.go.id" },
  { name: "Dinas Pemadam Kebakaran dan Penyelamatan", slug: "damkar", code: "4.02", head: "H. Asep Rahmat, S.Sos.", email: "damkar@ciamiskab.go.id", phone: "(0265) 771-402", address: "Jl. Raya Ciamis No. 200, Ciamis", website: "https://damkar.ciamiskab.go.id" },
  { name: "Sekretariat Daerah", slug: "setda", code: "5.01", head: "H. Asep Setiadi, S.Sos., M.Si.", email: "setda@ciamiskab.go.id", phone: "(0265) 771-501", address: "Komplek Pendopo Kabupaten Ciamis", website: "https://ciamiskab.go.id" },
  { name: "Sekretariat DPRD", slug: "setdprd", code: "5.02", head: "H. Asep Sunarya, S.H.", email: "setdprd@ciamiskab.go.id", phone: "(0265) 771-502", address: "Jl. Jenderal Sudirman No. 10, Ciamis", website: "https://dprd.ciamiskab.go.id" },
  { name: "Rumah Sakit Umum Daerah Ciamis", slug: "rsud", code: "6.01", head: "dr. H. Asep Hendra, Sp.PD.", email: "rsud@ciamiskab.go.id", phone: "(0265) 771-601", address: "Jl. Rumah Sakit No. 1, Ciamis", website: "https://rsud.ciamiskab.go.id" },
  { name: "Dinas Arsip dan Perpustakaan", slug: "disarpus", code: "1.17", head: "Hj. Euis Ratnasari, S.IP.", email: "disarpus@ciamiskab.go.id", phone: "(0265) 771-117", address: "Jl. Cikunten No. 8, Ciamis", website: "https://disarpus.ciamiskab.go.id" },
  { name: "Kecamatan Ciamis", slug: "kec-ciamis", code: "7.01", head: "H. Asep Gunawan, S.Sos.", email: "kec.ciamis@ciamiskab.go.id", phone: "(0265) 771-701", address: "Jl. Jenderal Sudirman No. 15, Ciamis", website: "https://kec-ciamis.ciamiskab.go.id" },
  { name: "Kecamatan Banjar", slug: "kec-banjar", code: "7.02", head: "H. Asep Saeful, S.Sos.", email: "kec.banjar@ciamiskab.go.id", phone: "(0265) 771-702", address: "Jl. Raya Banjar No. 1, Banjar", website: "https://kec-banjar.ciamiskab.go.id" },
  { name: "Kecamatan Kawali", slug: "kec-kawali", code: "7.03", head: "H. Asep Kurniawan, S.Sos.", email: "kec.kawali@ciamiskab.go.id", phone: "(0265) 771-703", address: "Jl. Raya Kawali No. 2, Kawali", website: "https://kec-kawali.ciamiskab.go.id" },
];

type AppSeed = {
  name: string;
  opd: string;
  description: string;
  url: string;
  type: AppType;
  status: AppStatus;
  tech: string;
  dataClass: string;
  submitted: number;
  pic: string;
  picPhone: string;
  reviewNote?: string;
  submissionNote?: string;
  repoUrl?: string;
};

const apps: AppSeed[] = [
  { name: "SIMPEG Ciamis", opd: "bkpsdm", description: "Sistem Informasi Manajemen Kepegawaian terintegrasi untuk seluruh ASN di lingkungan Pemerintah Kabupaten Ciamis.", url: "https://simpeg.ciamiskab.go.id", type: "APLIKASI_API", status: "CERTIFIED", tech: "Laravel 10, MySQL, Bootstrap", dataClass: "TERBATAS", submitted: 210, pic: "Rina Marlina, S.Kom.", picPhone: "0812-3456-7801", reviewNote: "Aplikasi telah lulus asesmen keamanan dan tersertifikasi." },
  { name: "e-Office Ciamis", opd: "setda", description: "Aplikasi persuratan dan tata naskah dinas elektronik untuk seluruh perangkat daerah.", url: "https://eoffice.ciamiskab.go.id", type: "WEBSITE", status: "CERTIFIED", tech: "Node.js, PostgreSQL, React", dataClass: "TERBATAS", submitted: 190, pic: "Dedi Kurnia, S.Kom.", picPhone: "0812-3456-7802", reviewNote: "Sertifikat aktif, evaluasi berikutnya 12 bulan." },
  { name: "SIAK Terpadu", opd: "disdukcapil", description: "Sistem Informasi Administrasi Kependudukan dan pelayanan akta kelahiran daring.", url: "https://siak.ciamiskab.go.id", type: "APLIKASI_API", status: "CERTIFIED", tech: "Java Spring Boot, Oracle, Angular", dataClass: "RAHASIA", submitted: 230, pic: "Hendra Gunawan, S.Kom.", picPhone: "0812-3456-7803", reviewNote: "Lulus asesmen dengan catatan perbaikan minor yang telah ditutup." },
  { name: "SIMPUS", opd: "dinkes", description: "Sistem Informasi Manajemen Puskesmas untuk 32 puskesmas di Kabupaten Ciamis.", url: "https://simpus.ciamiskab.go.id", type: "APLIKASI_API", status: "CERTIFIED", tech: "PHP CodeIgniter, MySQL", dataClass: "RAHASIA", submitted: 200, pic: "dr. Nia Kurniasih", picPhone: "0812-3456-7804", reviewNote: "Data medis terenkripsi, kontrol akses terverifikasi." },
  { name: "SIDESA", opd: "dpmd", description: "Sistem Informasi Desa untuk pengelolaan keuangan dan aset desa di 258 desa.", url: "https://sidesa.ciamiskab.go.id", type: "WEBSITE", status: "CERTIFIED", tech: "Laravel 9, MySQL, Livewire", dataClass: "TERBATAS", submitted: 175, pic: "Asep Saepudin, S.Kom.", picPhone: "0812-3456-7805", reviewNote: "Lulus asesmen, watermark terpasang di footer aplikasi." },
  { name: "SIMBADA", opd: "bpkad", description: "Sistem Informasi Manajemen Barang Daerah untuk inventarisasi aset pemerintah daerah.", url: "https://simbada.ciamiskab.go.id", type: "WEBSITE", status: "CERTIFIED", tech: "Laravel 10, MySQL, Tailwind", dataClass: "TERBATAS", submitted: 160, pic: "Yudi Herdiana, S.E.", picPhone: "0812-3456-7806", reviewNote: "Tersertifikasi tanpa temuan kritis." },
  { name: "SILAPAR", opd: "diskominfo", description: "Sistem Layanan Pengaduan Masyarakat Kabupaten Ciamis berbasis web dan mobile.", url: "https://silapar.ciamiskab.go.id", type: "APLIKASI_API", status: "CERTIFIED", tech: "Next.js, PostgreSQL, Prisma", dataClass: "PUBLIK", submitted: 120, pic: "Taufik Hidayat, S.Kom.", picPhone: "0812-3456-7807", reviewNote: "Aplikasi unggulan, lulus asesmen dengan skor risiko rendah." },
  { name: "Portal Ciamis", opd: "diskominfo", description: "Portal resmi Pemerintah Kabupaten Ciamis dan pusat informasi publik.", url: "https://ciamiskab.go.id", type: "WEBSITE", status: "CERTIFIED", tech: "WordPress, PHP, MySQL", dataClass: "PUBLIK", submitted: 300, pic: "Dewi Anggraeni, S.Kom.", picPhone: "0812-3456-7808", reviewNote: "Tersertifikasi, hardening WordPress telah dilakukan." },
  { name: "e-PPID", opd: "diskominfo", description: "Layanan Keterbukaan Informasi Publik daring Pemerintah Kabupaten Ciamis.", url: "https://ppid.ciamiskab.go.id", type: "WEBSITE", status: "CERTIFIED", tech: "Laravel 11, MySQL", dataClass: "PUBLIK", submitted: 100, pic: "Taufik Hidayat, S.Kom.", picPhone: "0812-3456-7807", reviewNote: "Sertifikat aktif hingga tahun depan." },
  { name: "SPMB Online", opd: "disdik", description: "Sistem Penerimaan Murid Baru jenjang SD dan SMP secara daring.", url: "https://spmb.ciamiskab.go.id", type: "WEBSITE", status: "APPROVED", tech: "Laravel 10, MySQL, Vue.js", dataClass: "TERBATAS", submitted: 45, pic: "Iwan Setiawan, S.Kom.", picPhone: "0812-3456-7810", reviewNote: "Lulus asesmen, menunggu penerbitan sertifikat." },
  { name: "e-Katalog Lokal", opd: "disperindag", description: "Katalog produk UMKM dan pengadaan lokal Kabupaten Ciamis.", url: "https://ekatalog.ciamiskab.go.id", type: "WEBSITE", status: "APPROVED", tech: "Next.js, MySQL, Prisma", dataClass: "PUBLIK", submitted: 60, pic: "Lina Marlina, S.E.", picPhone: "0812-3456-7811", reviewNote: "Lulus asesmen dengan 2 temuan rendah yang telah diperbaiki." },
  { name: "SIMAK", opd: "inspektorat", description: "Sistem Informasi Manajemen Audit dan pengawasan internal pemerintah daerah.", url: "https://simak.ciamiskab.go.id", type: "APLIKASI_API", status: "APPROVED", tech: "Laravel 9, MySQL", dataClass: "RAHASIA", submitted: 75, pic: "Bambang Suryana, S.E.", picPhone: "0812-3456-7812", reviewNote: "Lulus asesmen, sertifikat dalam proses penerbitan." },
  { name: "SIMBA", opd: "dlh", description: "Sistem Informasi Monitoring Baku Mutu Air dan Udara Daerah.", url: "https://simba.ciamiskab.go.id", type: "WEBSITE", status: "APPROVED", tech: "CodeIgniter 4, MySQL", dataClass: "PUBLIK", submitted: 55, pic: "Rina Herlina, S.Si.", picPhone: "0812-3456-7813", reviewNote: "Lulus asesmen dengan skor risiko sedang-rendah." },
  { name: "SIRANCA", opd: "bappeda", description: "Sistem Informasi Perencanaan Pembangunan Daerah dan musrenbang.", url: "https://siranca.ciamiskab.go.id", type: "APLIKASI_API", status: "REVIEW", tech: "Laravel 10, PostgreSQL", dataClass: "TERBATAS", submitted: 20, pic: "Ahmad Fauzi, S.T.", picPhone: "0812-3456-7814", submissionNote: "Mohon dilakukan asesmen keamanan sebelum peluncuran." },
  { name: "e-HRD RSUD", opd: "rsud", description: "Sistem manajemen SDM dan jadwal tenaga kesehatan RSUD Ciamis.", url: "https://hrd.rsud.ciamiskab.go.id", type: "WEBSITE", status: "REVIEW", tech: "Laravel 10, MySQL", dataClass: "RAHASIA", submitted: 18, pic: "Tri Wahyuni, S.Kom.", picPhone: "0812-3456-7815", submissionNote: "Terintegrasi dengan SIMPEG, memerlukan review akses." },
  { name: "SIAGA Bencana", opd: "bpbd", description: "Sistem Informasi Peringatan Dini dan Pelaporan Bencana Daerah.", url: "https://siaga.ciamiskab.go.id", type: "APLIKASI_API", status: "REVIEW", tech: "Node.js, MongoDB, React Native", dataClass: "PUBLIK", submitted: 14, pic: "Hendra Saputra, S.Kom.", picPhone: "0812-3456-7816", submissionNote: "Aplikasi mobile dan dashboard web untuk pelaporan bencana." },
  { name: "SIMPPEL", opd: "dishub", description: "Sistem Informasi Manajemen Perparkiran dan retribusi daerah.", url: "https://simppel.ciamiskab.go.id", type: "APLIKASI_API", status: "SUBMITTED", tech: "Laravel 11, MySQL", dataClass: "TERBATAS", submitted: 6, pic: "Dadan Ramdan, S.Kom.", picPhone: "0812-3456-7817", submissionNote: "Pengajuan baru untuk menggantikan sistem manual." },
  { name: "SIBANSOS", opd: "dinsos", description: "Sistem Informasi Bantuan Sosial dan Data Terpadu Kesejahteraan Sosial.", url: "https://sibansos.ciamiskab.go.id", type: "WEBSITE", status: "REVISION", tech: "PHP Native, MySQL", dataClass: "RAHASIA", submitted: 40, pic: "Euis Komala, S.Sos.", picPhone: "0812-3456-7818", reviewNote: "Ditemukan kerentanan kritis (SQL Injection & IDOR). Perbaiki lalu ajukan ulang." },
  { name: "SIPERIKAN", opd: "diskanak", description: "Sistem Informasi Perizinan dan Data Perikanan Kabupaten Ciamis.", url: "https://siperikan.ciamiskab.go.id", type: "WEBSITE", status: "REVISION", tech: "CodeIgniter 3, MySQL", dataClass: "TERBATAS", submitted: 35, pic: "Wawan Setiawan, S.Pi.", picPhone: "0812-3456-7819", reviewNote: "Komponen usang dan XSS stored perlu diperbaiki." },
  { name: "SIMANIS", opd: "distan", description: "Sistem Informasi Pertanian dan Ketahanan Pangan Daerah.", url: "https://simanis.ciamiskab.go.id", type: "WEBSITE", status: "SUBMITTED", tech: "Laravel 10, MySQL", dataClass: "PUBLIK", submitted: 9, pic: "Asep Taufik, S.P.", picPhone: "0812-3456-7820", submissionNote: "Pengajuan aplikasi baru untuk pendataan kelompok tani." },
  { name: "Pasar Digital Ciamis", opd: "disperindag", description: "Platform digital pemasaran produk UMKM dan pasar rakyat Ciamis.", url: "https://pasardigital.ciamiskab.go.id", type: "WEBSITE", status: "SUBMITTED", tech: "Next.js, PostgreSQL", dataClass: "PUBLIK", submitted: 4, pic: "Lina Marlina, S.E.", picPhone: "0812-3456-7811", submissionNote: "Aplikasi baru hasil kolaborasi dengan vendor." },
  { name: "TAMAN DIGITAL", opd: "disparbud", description: "Sistem Informasi Pariwisata dan Promosi Destinasi Wisata Ciamis.", url: "https://wisata.ciamiskab.go.id", type: "WEBSITE", status: "SUBMITTED", tech: "WordPress, MySQL", dataClass: "PUBLIK", submitted: 12, pic: "Yanti Suryanti, S.Par.", picPhone: "0812-3456-7821", submissionNote: "Website promosi wisata dengan integrasi media sosial." },
  { name: "SITARU", opd: "disarpus", description: "Sistem Informasi Arsip dan Perpustakaan Digital Daerah.", url: "https://sitaru.ciamiskab.go.id", type: "WEBSITE", status: "SUBMITTED", tech: "Laravel 10, MySQL", dataClass: "PUBLIK", submitted: 25, pic: "Nina Kurnia, S.IP.", picPhone: "0812-3456-7822", submissionNote: "Digitalisasi arsip dan katalog buku perpustakaan." },
  { name: "SIAGA DAMKAR", opd: "damkar", description: "Sistem Informasi Layanan Darurat Kebakaran dan Penyelamatan.", url: "https://damkar.ciamiskab.go.id", type: "APLIKASI_API", status: "SUBMITTED", tech: "Node.js, MySQL, React Native", dataClass: "PUBLIK", submitted: 3, pic: "Asep Rahmat, S.Kom.", picPhone: "0812-3456-7823", submissionNote: "Aplikasi pelaporan darurat dengan pelacakan lokasi." },
  { name: "SIMPERLAP", opd: "satpolpp", description: "Sistem Informasi Penertiban dan Ketertiban Umum Daerah.", url: "https://simperlap.ciamiskab.go.id", type: "WEBSITE", status: "REJECTED", tech: "PHP Native, MySQL", dataClass: "RAHASIA", submitted: 50, pic: "Dedi Supriadi, S.H.", picPhone: "0812-3456-7824", reviewNote: "Ditolak: tidak memenuhi standar keamanan minimum dan tidak ada dokumentasi teknis. Silakan ajukan ulang." },
  { name: "SIMPELKAT", opd: "dppkb", description: "Sistem Informasi Pelayanan Keluarga Berencana dan KB Daerah.", url: "https://simpelkat.ciamiskab.go.id", type: "WEBSITE", status: "SUBMITTED", tech: "Laravel 9, MySQL", dataClass: "TERBATAS", submitted: 16, pic: "Lilis Suryani, S.Kom.", picPhone: "0812-3456-7825", submissionNote: "Pendataan peserta KB dan pelayanan kontrasepsi." },
  { name: "SIPEMUDA", opd: "dispora", description: "Sistem Informasi Kepemudaan dan Keolahragaan Daerah.", url: "https://sipemuda.ciamiskab.go.id", type: "WEBSITE", status: "DRAFT", tech: "Laravel 10, MySQL", dataClass: "PUBLIK", submitted: 2, pic: "Asep Kurnia, S.Pd.", picPhone: "0812-3456-7826" },
  { name: "SIPELAYAN KECAMATAN", opd: "kec-ciamis", description: "Aplikasi pelayanan administrasi kependudukan tingkat kecamatan.", url: "https://pelayanan.ciamiskab.go.id", type: "WEBSITE", status: "SUBMITTED", tech: "Laravel 8, MySQL", dataClass: "TERBATAS", submitted: 11, pic: "Asep Gunawan, S.Sos.", picPhone: "0812-3456-7827", submissionNote: "Pengajuan aplikasi pelayanan kecamatan." },
  { name: "SIPENATA RUANG", opd: "dpupr", description: "Sistem Informasi Penataan Ruang dan Informasi Tata Kota.", url: "https://tataruang.ciamiskab.go.id", type: "WEBSITE", status: "SUBMITTED", tech: "GeoServer, PHP, PostgreSQL", dataClass: "PUBLIK", submitted: 8, pic: "Dedi Mulyana, S.T.", picPhone: "0812-3456-7828", submissionNote: "WebGIS tata ruang daerah." },
  { name: "SIPERIZINAN", opd: "dpupr", description: "Sistem Perizinan Bangunan dan Izin Mendirikan Bangunan (IMB) daring.", url: "https://perizinan.ciamiskab.go.id", type: "WEBSITE", status: "SUBMITTED", tech: "Laravel 10, MySQL", dataClass: "TERBATAS", submitted: 13, pic: "Rudi Hartono, S.T.", picPhone: "0812-3456-7829", submissionNote: "Integrasi dengan OSS dan DPMPTSP." },
  { name: "SIKAWALI", opd: "kec-kawali", description: "Sistem Informasi Pelayanan Kecamatan Kawali berbasis web.", url: "https://kec-kawali.ciamiskab.go.id", type: "WEBSITE", status: "SUBMITTED", tech: "WordPress, MySQL", dataClass: "PUBLIK", submitted: 19, pic: "Asep Kurniawan, S.Sos.", picPhone: "0812-3456-7830", submissionNote: "Website profil dan pelayanan kecamatan." },
  { name: "SIBANJAR", opd: "kec-banjar", description: "Sistem Informasi Pelayanan Kecamatan Banjar.", url: "https://kec-banjar.ciamiskab.go.id", type: "WEBSITE", status: "SUBMITTED", tech: "WordPress, MySQL", dataClass: "PUBLIK", submitted: 22, pic: "Asep Saeful, S.Sos.", picPhone: "0812-3456-7831", submissionNote: "Website profil kecamatan Banjar." },
  { name: "SIMPEG AWARD", opd: "bkpsdm", description: "Modul tambahan penilaian kinerja ASN dan penghargaan pegawai.", url: "https://simpeg.ciamiskab.go.id/award", type: "APLIKASI_API", status: "REVISION", tech: "Laravel 10, MySQL", dataClass: "TERBATAS", submitted: 30, pic: "Rina Marlina, S.Kom.", picPhone: "0812-3456-7801", reviewNote: "Perlu perbaikan kontrol akses pada endpoint penilaian." },
];

type VulnSeed = {
  title: string;
  category: string;
  severity: Severity;
  cwe?: string;
  cvss?: number;
  surface: string;
  description: string;
  impact: string;
  remediation: string;
  tags: string;
};

const vulnPool: VulnSeed[] = [
  { title: "SQL Injection pada parameter login", category: "A03:2021 Injection", severity: "CRITICAL", cwe: "CWE-89", cvss: 9.8, surface: "/login", description: "Parameter `username` pada form login tidak disanitasi dan langsung dikonkatenasi ke query SQL. Payload boolean-based blind injection berhasil mengekstrak data pengguna.", impact: "Penyerang dapat membaca seluruh basis data termasuk kredensial pengguna, data pegawai, dan informasi sensitif lainnya.", remediation: "Gunakan prepared statement / parameterized query, validasi input, dan terapkan WAF. Rotasi seluruh kredensial basis data.", tags: "Injection,OWASP,Web" },
  { title: "IDOR pada endpoint pengguna", category: "A01:2021 Broken Access Control", severity: "CRITICAL", cwe: "CWE-639", cvss: 9.1, surface: "/api/v1/pengguna/{id}", description: "Endpoint mengembalikan data pengguna lain hanya dengan mengganti nilai ID pada path tanpa verifikasi kepemilikan.", impact: "Kebocoran data pribadi seluruh pengguna dan potensi pengambilalihan akun.", remediation: "Terapkan otorisasi tingkat objek (object-level authorization) dan gunakan ID acak yang tidak dapat diprediksi.", tags: "BOLA,IDOR,API" },
  { title: "Remote Code Execution melalui unggah berkas", category: "A05:2021 Security Misconfiguration", severity: "CRITICAL", cwe: "CWE-434", cvss: 9.8, surface: "/upload/avatar", description: "Validasi tipe berkas hanya berbasis ekstensi. Berkas PHP dengan ekstensi ganda berhasil diunggah dan dieksekusi oleh server.", impact: "Eksekusi kode jarak jauh dan pengambilalihan penuh server aplikasi.", remediation: "Validasi MIME type di server, simpan berkas di luar document root, nonaktifkan eksekusi pada direktori unggahan.", tags: "RCE,Upload" },
  { title: "Broken Access Control pada API admin", category: "A01:2021 Broken Access Control", severity: "CRITICAL", cwe: "CWE-285", cvss: 9.4, surface: "/api/admin/users", description: "Endpoint administratif tidak memeriksa peran pengguna. Token pengguna biasa dapat mengakses seluruh fungsi admin.", impact: "Pengguna tanpa hak dapat mengelola akun, mengubah konfigurasi, dan mengakses data sensitif.", remediation: "Terapkan middleware otorisasi berbasis peran pada seluruh endpoint admin dan lakukan audit akses.", tags: "Auth,API" },
  { title: "Stored XSS pada kolom pengaduan", category: "A03:2021 Injection", severity: "HIGH", cwe: "CWE-79", cvss: 8.2, surface: "/pengaduan", description: "Isi pengaduan dirender tanpa encoding sehingga payload JavaScript tersimpan dan dieksekusi pada browser petugas.", impact: "Pencurian sesi petugas, defacement, dan eksekusi aksi atas nama pengguna.", remediation: "Escape output sesuai konteks, terapkan Content-Security-Policy, dan sanitasi HTML masukan.", tags: "XSS,OWASP" },
  { title: "Exposure of Sensitive Information (PII) pada API", category: "A01:2021 Broken Access Control", severity: "HIGH", cwe: "CWE-200", cvss: 7.5, surface: "/api/v1/pegawai", description: "Endpoint mengembalikan NIK, nomor telepon, dan alamat lengkap tanpa pembatasan field dan tanpa autentikasi.", impact: "Kebocoran data pribadi massal yang berpotensi melanggar UU PDP.", remediation: "Terapkan autentikasi, field-level authorization, dan minimalkan data yang dikembalikan.", tags: "PII,API,Privacy" },
  { title: "JWT tanpa validasi signature", category: "A07:2021 Identification and Authentication Failures", severity: "HIGH", cwe: "CWE-347", cvss: 8.8, surface: "/api/auth/verify", description: "Aplikasi menerima token JWT dengan algoritma `none` dan tidak memverifikasi signature secara konsisten.", impact: "Pemalsuan token untuk mengambil alih akun pengguna mana pun, termasuk administrator.", remediation: "Tetapkan algoritma yang diizinkan, verifikasi signature dan klaim, rotasi secret.", tags: "JWT,Auth" },
  { title: "Unrestricted File Upload", category: "A05:2021 Security Misconfiguration", severity: "HIGH", cwe: "CWE-434", cvss: 7.8, surface: "/dokumen/upload", description: "Tidak ada pembatasan ukuran, tipe, dan jumlah berkas. Berkas SVG berisi skrip berhasil diunggah.", impact: "XSS berbasis berkas, penyalahgunaan penyimpanan, dan potensi eksekusi kode.", remediation: "Batasi tipe berkas yang diizinkan, validasi konten, dan gunakan pemindai antivirus.", tags: "Upload,XSS" },
  { title: "Weak Password Policy pada autentikasi", category: "A07:2021 Identification and Authentication Failures", severity: "HIGH", cwe: "CWE-521", cvss: 7.2, surface: "/register", description: "Aplikasi menerima password 4 karakter dan tidak ada pemeriksaan kompleksitas maupun daftar password umum.", impact: "Peningkatan risiko credential stuffing dan brute force.", remediation: "Terapkan kebijakan password minimal 12 karakter, cek terhadap daftar password bocor, dan aktifkan MFA.", tags: "Auth,Password" },
  { title: "Missing Authorization pada endpoint profil", category: "A01:2021 Broken Access Control", severity: "HIGH", cwe: "CWE-862", cvss: 8.1, surface: "/api/profile/update", description: "Endpoint pembaruan profil tidak memverifikasi kepemilikan akun sehingga pengguna dapat mengubah profil pengguna lain.", impact: "Pengambilalihan akun melalui perubahan email dan nomor telepon.", remediation: "Verifikasi identitas pemilik objek dan terapkan re-autentikasi untuk perubahan sensitif.", tags: "BOLA,Auth" },
  { title: "TLS 1.0 dan cipher lemah masih aktif", category: "A02:2021 Cryptographic Failures", severity: "HIGH", cwe: "CWE-326", cvss: 7.4, surface: "https://*.ciamiskab.go.id", description: "Server masih menerima TLS 1.0/1.1 dan cipher suite 3DES yang rentan terhadap downgrade.", impact: "Intersepsi lalu lintas dan dekripsi data sensitif pada jaringan yang tidak aman.", remediation: "Nonaktifkan TLS < 1.2, gunakan cipher suite modern, dan terapkan HSTS.", tags: "TLS,Crypto" },
  { title: "Cleartext Transmission of Sensitive Information", category: "A02:2021 Cryptographic Failures", severity: "MEDIUM", cwe: "CWE-319", cvss: 6.5, surface: "/api/v1/auth", description: "Kredensial dikirim melalui HTTP pada lingkungan staging tanpa enkripsi.", impact: "Penyadapan kredensial pada jaringan lokal.", remediation: "Paksa HTTPS, arahkan ulang seluruh trafik HTTP, dan aktifkan HSTS.", tags: "TLS,Crypto" },
  { title: "Security Misconfiguration: Directory Listing", category: "A05:2021 Security Misconfiguration", severity: "MEDIUM", cwe: "CWE-548", cvss: 5.3, surface: "/uploads/", description: "Directory listing aktif menampilkan seluruh berkas unggahan termasuk dokumen internal.", impact: "Pengungkapan dokumen dan struktur direktori internal.", remediation: "Nonaktifkan directory listing dan batasi akses direktori unggahan.", tags: "Misconfig" },
  { title: "Vulnerable Outdated Component (jQuery 1.12)", category: "A06:2021 Vulnerable and Outdated Components", severity: "MEDIUM", cwe: "CWE-1104", cvss: 6.1, surface: "/assets/js/jquery.js", description: "Aplikasi menggunakan jQuery 1.12.4 yang memiliki kerentanan XSS yang diketahui (CVE-2020-11022/11023).", impact: "Eksekusi skrip lintas situs melalui manipulasi DOM.", remediation: "Perbarui jQuery ke versi 3.7+ dan lakukan pemindaian dependensi secara berkala.", tags: "Dependency,OWASP" },
  { title: "Missing Rate Limit pada verifikasi OTP", category: "A07:2021 Identification and Authentication Failures", severity: "MEDIUM", cwe: "CWE-307", cvss: 6.8, surface: "/api/otp/verify", description: "Tidak ada pembatasan percobaan OTP 6 digit. Pengujian 1.000 percobaan tidak diblokir.", impact: "Brute force OTP dan pengambilalihan akun.", remediation: "Terapkan rate limit, lockout bertahap, dan masa berlaku OTP yang singkat.", tags: "Auth,Bruteforce" },
  { title: "CORS Misconfiguration dengan origin reflection", category: "A05:2021 Security Misconfiguration", severity: "MEDIUM", cwe: "CWE-346", cvss: 6.5, surface: "/api/v1/*", description: "Server merefleksikan header Origin dan mengizinkan credentials dari origin mana pun.", impact: "Pembacaan data lintas origin menggunakan sesi korban.", remediation: "Gunakan allowlist origin yang tegas dan jangan refleksikan origin arbitrer.", tags: "CORS,API" },
  { title: "Session Cookie tanpa flag HttpOnly dan Secure", category: "A02:2021 Cryptographic Failures", severity: "MEDIUM", cwe: "CWE-1004", cvss: 5.4, surface: "/login", description: "Cookie sesi tidak memiliki atribut HttpOnly, Secure, dan SameSite.", impact: "Pencurian sesi melalui XSS dan pengiriman cookie pada koneksi tidak aman.", remediation: "Set atribut HttpOnly, Secure, SameSite=Lax/Strict pada seluruh cookie sesi.", tags: "Session,Cookie" },
  { title: "Insecure Direct Object Reference pada unduhan dokumen", category: "A01:2021 Broken Access Control", severity: "MEDIUM", cwe: "CWE-639", cvss: 6.5, surface: "/dokumen/download?id=", description: "ID dokumen berurutan memungkinkan pengguna mengunduh dokumen milik instansi lain.", impact: "Kebocoran dokumen internal antar perangkat daerah.", remediation: "Gunakan pemetaan akses per pengguna dan ID tidak berurutan.", tags: "IDOR" },
  { title: "Server-Side Request Forgery pada fitur impor URL", category: "A10:2021 Server-Side Request Forgery (SSRF)", severity: "HIGH", cwe: "CWE-918", cvss: 8.6, surface: "/api/import-url", description: "Fitur impor gambar menerima URL arbitrer dan mengakses alamat internal termasuk metadata cloud.", impact: "Akses layanan internal dan kredensial cloud.", remediation: "Gunakan allowlist domain, blokir alamat privat, dan validasi respons.", tags: "SSRF,API" },
  { title: "Missing Security Headers (CSP, X-Frame-Options)", category: "A05:2021 Security Misconfiguration", severity: "LOW", cwe: "CWE-693", cvss: 3.7, surface: "/", description: "Header Content-Security-Policy, X-Frame-Options, dan X-Content-Type-Options tidak ditemukan.", impact: "Meningkatnya risiko clickjacking dan XSS.", remediation: "Terapkan security header melalui reverse proxy atau middleware aplikasi.", tags: "Headers,Misconfig" },
  { title: "Banner Disclosure (Server Version)", category: "A05:2021 Security Misconfiguration", severity: "LOW", cwe: "CWE-200", cvss: 3.1, surface: "HTTP Response Header", description: "Header Server mengungkap versi Apache dan PHP yang digunakan.", impact: "Mempermudah penyerang memetakan kerentanan yang sesuai.", remediation: "Sembunyikan versi server dan perbarui komponen secara berkala.", tags: "InfoLeak" },
  { title: "Autocomplete pada form password", category: "A07:2021 Identification and Authentication Failures", severity: "LOW", cwe: "CWE-522", cvss: 2.6, surface: "/login", description: "Atribut autocomplete tidak dinonaktifkan pada form login dan form ubah password.", impact: "Password tersimpan pada browser perangkat bersama.", remediation: "Set autocomplete=\"off\" pada field sensitif dan terapkan kebijakan perangkat.", tags: "Auth" },
  { title: "Informasi versi aplikasi terungkap pada halaman error", category: "A05:2021 Security Misconfiguration", severity: "LOW", cwe: "CWE-209", cvss: 3.5, surface: "/error", description: "Halaman error menampilkan stack trace dan path server internal.", impact: "Membantu penyerang memahami struktur aplikasi.", remediation: "Nonaktifkan mode debug di produksi dan tampilkan pesan error generik.", tags: "InfoLeak,Misconfig" },
  { title: "robots.txt mengungkap path administratif", category: "A05:2021 Security Misconfiguration", severity: "INFO", cwe: "CWE-200", cvss: 0, surface: "/robots.txt", description: "robots.txt mencantumkan direktori /admin dan /backup yang tidak seharusnya diungkap.", impact: "Mempermudah enumerasi panel administratif.", remediation: "Hapus path sensitif dari robots.txt dan lindungi dengan autentikasi.", tags: "InfoLeak" },
  { title: "Software Version Disclosure melalui header X-Powered-By", category: "A05:2021 Security Misconfiguration", severity: "INFO", cwe: "CWE-200", cvss: 0, surface: "HTTP Response Header", description: "Header X-Powered-By mengungkap framework dan versi yang digunakan.", impact: "Informasi tambahan untuk pemetaan kerentanan.", remediation: "Nonaktifkan header X-Powered-By.", tags: "InfoLeak" },
  { title: "Absence of Anti-CSRF Token pada form transaksi", category: "A01:2021 Broken Access Control", severity: "MEDIUM", cwe: "CWE-352", cvss: 6.5, surface: "/transaksi/simpan", description: "Form transaksi tidak menyertakan token anti-CSRF dan tidak memvalidasi Origin/Referer.", impact: "Penyerang dapat memaksa korban melakukan transaksi yang tidak diinginkan.", remediation: "Terapkan token CSRF unik per sesi dan validasi Origin/Referer.", tags: "CSRF" },
  { title: "Insecure Deserialization pada cookie sesi", category: "A08:2021 Software and Data Integrity Failures", severity: "HIGH", cwe: "CWE-502", cvss: 8.1, surface: "Cookie: session", description: "Objek PHP diserialisasi langsung dari cookie tanpa validasi integritas.", impact: "Eksekusi kode jarak jauh melalui gadget chain.", remediation: "Gunakan sesi server-side bertanda tangan dan hindari unserialize data pengguna.", tags: "Deserialization,RCE" },
  { title: "NoSQL Injection pada filter pencarian", category: "A03:2021 Injection", severity: "HIGH", cwe: "CWE-943", cvss: 7.5, surface: "/api/search", description: "Operator MongoDB `$ne` dan `$regex` diterima dari input pengguna sehingga filter dapat dimanipulasi.", impact: "Bypass autentikasi dan ekstraksi data.", remediation: "Validasi tipe input, gunakan query builder, dan tolak operator mentah.", tags: "NoSQL,Injection" },
  { title: "Sensitive Data Exposure pada log aplikasi", category: "A09:2021 Security Logging and Monitoring Failures", severity: "MEDIUM", cwe: "CWE-532", cvss: 5.5, surface: "/storage/logs/laravel.log", description: "Log aplikasi dapat diakses publik dan memuat token, password, serta data pribadi.", impact: "Kebocoran kredensial dan data pribadi.", remediation: "Pindahkan log dari document root, redaksi data sensitif, dan batasi akses.", tags: "Logging,InfoLeak" },
  { title: "Broken Function Level Authorization pada manajemen pengguna", category: "A01:2021 Broken Access Control", severity: "HIGH", cwe: "CWE-285", cvss: 7.7, surface: "/api/users/{id}/role", description: "Pengguna biasa dapat memanggil endpoint perubahan peran dan meningkatkan hak akses menjadi admin.", impact: "Eskalasi hak akses dan pengambilalihan sistem.", remediation: "Terapkan pemeriksaan peran pada level fungsi dan audit perubahan peran.", tags: "Auth,API" },
];

const statusFor = (appStatus: AppStatus, i: number): VulnStatus => {
  if (appStatus === "CERTIFIED") {
    const seq: VulnStatus[] = ["CLOSED", "VERIFIED", "REMEDIATED", "CLOSED", "VERIFIED"];
    return seq[i % seq.length];
  }
  if (appStatus === "APPROVED") {
    const seq: VulnStatus[] = ["REMEDIATED", "VERIFIED", "CLOSED", "REMEDIATED"];
    return seq[i % seq.length];
  }
  const seq: VulnStatus[] = ["NEW", "TRIAGE", "IN_PROGRESS", "NEW", "TRIAGE", "REMEDIATED"];
  return seq[i % seq.length];
};

function slaDays(s: Severity) {
  return s === "CRITICAL" ? 7 : s === "HIGH" ? 14 : s === "MEDIUM" ? 30 : s === "LOW" ? 60 : 90;
}

async function main() {
  console.log("Membersihkan data lama...");
  await prisma.report.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.activityLog.deleteMany();
  await prisma.certificate.deleteMany();
  await prisma.vulnerability.deleteMany();
  await prisma.assessment.deleteMany();
  await prisma.application.deleteMany();
  await prisma.user.deleteMany();
  await prisma.opd.deleteMany();

  console.log("Membuat OPD...");
  const opdMap = new Map<string, string>();
  for (let i = 0; i < opds.length; i++) {
    const o = opds[i];
    const created = await prisma.opd.create({
      data: { ...o, color: colors[i % colors.length] },
    });
    opdMap.set(o.slug, created.id);
  }

  console.log("Membuat pengguna...");
  const pass = (p: string) => bcrypt.hashSync(p, 10);
  const admin = await prisma.user.create({
    data: { name: "Admin Diskominfo", email: "admin@ciamiskab.go.id", passwordHash: pass("Admin#123"), role: Role.SUPER_ADMIN, jobTitle: "Pranata Komputer Ahli Muda", phone: "0812-3456-7890", avatarColor: "#6366f1", opdId: opdMap.get("diskominfo") },
  });
  const auditor = await prisma.user.create({
    data: { name: "Rangga Pratama", email: "auditor@ciamiskab.go.id", passwordHash: pass("Auditor#123"), role: Role.AUDITOR, jobTitle: "Security Analyst", phone: "0812-3456-7891", avatarColor: "#10b981", opdId: opdMap.get("diskominfo") },
  });
  const auditor2 = await prisma.user.create({
    data: { name: "Sinta Lestari", email: "sinta@ciamiskab.go.id", passwordHash: pass("Auditor#123"), role: Role.AUDITOR, jobTitle: "Penetration Tester", phone: "0812-3456-7892", avatarColor: "#f59e0b", opdId: opdMap.get("diskominfo") },
  });
  await prisma.user.create({
    data: { name: "Operator Dinas Pendidikan", email: "disdik@ciamiskab.go.id", passwordHash: pass("Opd#1234"), role: Role.OPD, jobTitle: "Operator SIM", phone: "0812-3456-7893", avatarColor: "#0ea5e9", opdId: opdMap.get("disdik") },
  });

  console.log("Membuat aplikasi...");
  const appIds: { id: string; name: string; status: AppStatus; opdId: string }[] = [];
  for (let i = 0; i < apps.length; i++) {
    const a = apps[i];
    const opdId = opdMap.get(a.opd)!;
    const reviewerId = a.status === "SUBMITTED" || a.status === "DRAFT" ? null : admin.id;
    const app = await prisma.application.create({
      data: {
        name: a.name,
        description: a.description,
        url: a.url,
        type: a.type,
        environment: AppEnv.PRODUCTION,
        status: a.status,
        techStack: a.tech,
        dataClass: a.dataClass,
        picName: a.pic,
        picPhone: a.picPhone,
        submissionNote: a.submissionNote ?? "Pengajuan aplikasi untuk asesmen keamanan oleh Diskominfo.",
        reviewNote: a.reviewNote,
        opdId,
        reviewerId,
        createdById: admin.id,
        submittedAt: a.status === "DRAFT" ? null : daysAgo(a.submitted),
        reviewedAt: ["REVIEW", "REVISION", "APPROVED", "REJECTED", "CERTIFIED"].includes(a.status) ? daysAgo(Math.max(1, a.submitted - 5)) : null,
        certifiedAt: a.status === "CERTIFIED" ? daysAgo(Math.max(1, a.submitted - 20)) : null,
      },
    });
    appIds.push({ id: app.id, name: app.name, status: app.status, opdId });

    if (["CERTIFIED", "APPROVED", "REVIEW", "REVISION"].includes(a.status)) {
      const code = `ASM-2026-${String(i + 1).padStart(4, "0")}`;
      const completed = a.status === "CERTIFIED" || a.status === "APPROVED";
      const vulnCount = a.status === "CERTIFIED" ? 4 : a.status === "APPROVED" ? 4 : 3;
      const assessment = await prisma.assessment.create({
        data: {
          code,
          title: `Asesmen Keamanan ${a.name}`,
          type: i % 3 === 0 ? AssessmentType.VULNERABILITY_ASSESSMENT : AssessmentType.PENTEST,
          status: completed ? AssessmentStatus.COMPLETED : AssessmentStatus.ONGOING,
          scope: `${a.url} — autentikasi, otorisasi, manajemen sesi, validasi input, konfigurasi server.`,
          methodology: "OWASP Testing Guide v4.2, OWASP ASVS 4.0, dan PTES. Pengujian black-box dengan validasi manual.",
          summary: completed
            ? `Asesmen selesai. Ditemukan ${vulnCount} temuan dengan skor risiko ${a.status === "CERTIFIED" ? "rendah" : "sedang"}. Seluruh temuan kritis telah ditutup sebelum sertifikasi.`
            : "Asesmen sedang berjalan. Pengujian autentikasi dan otorisasi sedang dilakukan.",
          riskScore: completed ? (a.status === "CERTIFIED" ? 28 + (i % 10) : 45 + (i % 15)) : null,
          startedAt: daysAgo(Math.max(1, a.submitted - 6)),
          completedAt: completed ? daysAgo(Math.max(1, a.submitted - 18)) : null,
          applicationId: app.id,
          assessorId: i % 2 === 0 ? auditor.id : auditor2.id,
        },
      });

      for (let v = 0; v < vulnCount; v++) {
        const t = vulnPool[(i * 3 + v) % vulnPool.length];
        const status = statusFor(a.status, v);
        const published = daysAgo(Math.max(1, a.submitted - 10 - v * 3));
        const late = status === "NEW" || status === "TRIAGE" || status === "IN_PROGRESS";
        await prisma.vulnerability.create({
          data: {
            code: `VULN-2026-${String(i * 10 + v + 1).padStart(4, "0")}`,
            title: t.title,
            category: t.category,
            cwe: t.cwe,
            cvss: t.cvss,
            severity: t.severity,
            status,
            surface: `${new URL(a.url).hostname}${t.surface}`,
            description: t.description,
            impact: t.impact,
            remediation: t.remediation,
            reference: "https://owasp.org/Top10/",
            tags: t.tags,
            publishedAt: published,
            dueDate: new Date(published.getTime() + slaDays(t.severity) * 86400000),
            remediatedAt: !late ? new Date(published.getTime() + 3 * 86400000) : null,
            verifiedAt: status === "VERIFIED" || status === "CLOSED" ? new Date(published.getTime() + 4 * 86400000) : null,
            applicationId: app.id,
            assessmentId: assessment.id,
            assigneeId: v % 2 === 0 ? auditor.id : auditor2.id,
          },
        });
      }

      if (a.status === "CERTIFIED") {
        await prisma.certificate.create({
          data: {
            code: `LINMAS-2026-${String(i + 1).padStart(4, "0")}`,
            watermarkKey: `linmas_${Math.random().toString(36).slice(2, 12)}${Math.random().toString(36).slice(2, 8)}`,
            status: "ACTIVE",
            issuedAt: daysAgo(Math.max(1, a.submitted - 20)),
            expiresAt: daysAhead(365 - (i * 5)),
            applicationId: app.id,
            issuedById: admin.id,
            notes: "Sertifikat keamanan aplikasi diterbitkan setelah lulus asesmen Diskominfo Kabupaten Ciamis.",
            verificationCount: 12 + i * 7,
          },
        });
      }
    }
  }

  console.log("Menambah temuan pada aplikasi yang belum lulus...");
  const sibansos = appIds.find((a) => a.name === "SIBANSOS")!;
  const siperikan = appIds.find((a) => a.name === "SIPERIKAN")!;
  const simpegaward = appIds.find((a) => a.name === "SIMPEG AWARD")!;
  const extra = [
    { app: sibansos, t: vulnPool[1], status: "NEW" as VulnStatus, days: 4 },
    { app: sibansos, t: vulnPool[0], status: "TRIAGE" as VulnStatus, days: 6 },
    { app: sibansos, t: vulnPool[5], status: "IN_PROGRESS" as VulnStatus, days: 9 },
    { app: siperikan, t: vulnPool[4], status: "NEW" as VulnStatus, days: 5 },
    { app: siperikan, t: vulnPool[13], status: "TRIAGE" as VulnStatus, days: 7 },
    { app: simpegaward, t: vulnPool[9], status: "IN_PROGRESS" as VulnStatus, days: 8 },
  ];
  let extraIdx = 900;
  for (const e of extra) {
    const published = daysAgo(e.days);
    await prisma.vulnerability.create({
      data: {
        code: `VULN-2026-${extraIdx++}`,
        title: e.t.title,
        category: e.t.category,
        cwe: e.t.cwe,
        cvss: e.t.cvss,
        severity: e.t.severity,
        status: e.status,
        surface: "aplikasi.ciamiskab.go.id" + e.t.surface,
        description: e.t.description,
        impact: e.t.impact,
        remediation: e.t.remediation,
        reference: "https://owasp.org/Top10/",
        tags: e.t.tags,
        publishedAt: published,
        dueDate: new Date(published.getTime() + slaDays(e.t.severity) * 86400000),
        applicationId: e.app.id,
        assigneeId: auditor.id,
      },
    });
  }

  console.log("Membuat log aktivitas & notifikasi...");
  const activities = [
    { action: "Sertifikat diterbitkan", detail: "Sertifikat LINMAS-2026-0007 diterbitkan untuk SILAPAR", icon: "award" },
    { action: "Pengajuan baru", detail: "Dinas Pemadam Kebakaran mengajukan SIAGA DAMKAR", icon: "file-plus" },
    { action: "Asesmen selesai", detail: "Asesmen keamanan SPMB Online selesai dengan skor risiko 52", icon: "shield-check" },
    { action: "Kerentanan kritis ditemukan", detail: "SQL Injection pada SIBANSOS memerlukan perbaikan segera", icon: "alert-triangle" },
    { action: "Status diperbarui", detail: "SIMPEG AWARD dikembalikan untuk perbaikan kontrol akses", icon: "refresh" },
    { action: "Aplikasi disetujui", detail: "e-Katalog Lokal disetujui dan menunggu penerbitan sertifikat", icon: "check-circle" },
    { action: "Watermark diunduh", detail: "e-Office Ciamis mengunduh watermark sertifikat", icon: "download" },
    { action: "Pengajuan ditolak", detail: "SIMPERLAP ditolak karena tidak memenuhi standar keamanan", icon: "x-circle" },
    { action: "Pengguna baru", detail: "Operator Dinas Pendidikan ditambahkan", icon: "user-plus" },
    { action: "Laporan dibuat", detail: "Laporan ringkasan keamanan triwulan III diunduh", icon: "file-text" },
  ];
  for (let i = 0; i < activities.length; i++) {
    await prisma.activityLog.create({
      data: { ...activities[i], userId: i % 3 === 0 ? auditor.id : admin.id, createdAt: daysAgo(i), entity: "system" },
    });
  }

  const notifications = [
    { title: "3 kerentanan kritis terbuka", message: "Terdapat 3 temuan kritis yang melewati SLA dan memerlukan tindak lanjut.", type: "critical", link: "/vulnerabilities?severity=CRITICAL" },
    { title: "Pengajuan menunggu review", message: "2 pengajuan aplikasi baru menunggu verifikasi Anda.", type: "info", link: "/submissions" },
    { title: "Sertifikat akan kedaluwarsa", message: "Sertifikat Portal Ciamis akan kedaluwarsa dalam 30 hari.", type: "warning", link: "/certificates" },
    { title: "Asesmen selesai", message: "Asesmen SPMB Online telah selesai. Tinjau hasilnya.", type: "success", link: "/assessments" },
  ];
  for (let i = 0; i < notifications.length; i++) {
    await prisma.notification.create({ data: { ...notifications[i], userId: admin.id, isRead: i === 3, createdAt: daysAgo(i) } });
  }

  const count = await prisma.vulnerability.count();
  console.log(`Selesai. ${opds.length} OPD, ${apps.length} aplikasi, ${count} kerentanan.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });